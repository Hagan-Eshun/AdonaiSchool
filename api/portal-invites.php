<?php

declare(strict_types=1);

require __DIR__ . '/common.php';
requireMethod('POST');
requireAdmin(true);

$data = requestData();
$studentId = trim((string) ($data['student_id'] ?? ''));
$role = (string) ($data['role'] ?? '');
if ($studentId === '' || strlen($studentId) > 40 || !in_array($role, ['parent', 'student'], true)) {
    jsonResponse(['error' => 'Choose a student record and parent or student access.'], 422);
}

$pdo = database();
$statement = $pdo->prepare(
    'SELECT student_email, guardian_email, status FROM school_students WHERE student_id = ? LIMIT 1'
);
$statement->execute([$studentId]);
$student = $statement->fetch();
if (!$student || $student['status'] !== 'Active') {
    jsonResponse(['error' => 'Save this active student record to the shared database before issuing portal access.'], 404);
}

$email = strtolower((string) ($role === 'parent' ? $student['guardian_email'] : $student['student_email']));
if (!validEmail($email)) {
    jsonResponse([
        'error' => $role === 'parent'
            ? 'Add a valid parent / guardian email to the student record first.'
            : 'Add a valid student email to the student record first.',
    ], 422);
}

if ($role === 'parent') {
    $account = $pdo->prepare('SELECT 1 FROM portal_parents WHERE email = ? LIMIT 1');
    $account->execute([$email]);
    if ($account->fetchColumn()) {
        jsonResponse(['error' => 'This parent already has an account. Their children link through the registered parent email.'], 409);
    }
} else {
    $account = $pdo->prepare('SELECT 1 FROM portal_students WHERE student_id = ? OR email = ? LIMIT 1');
    $account->execute([$studentId, $email]);
    if ($account->fetchColumn()) {
        jsonResponse(['error' => 'This student already has an account or the email is used by another student.'], 409);
    }
}

$token = bin2hex(random_bytes(32));
$pdo->beginTransaction();
try {
    $expireOld = $pdo->prepare(
        'UPDATE portal_invites SET consumed_at = NOW()
         WHERE email = ? AND role = ? AND consumed_at IS NULL AND expires_at > NOW()'
    );
    $expireOld->execute([$email, $role]);
    $insert = $pdo->prepare(
        'INSERT INTO portal_invites (email, role, student_id, token_hash, expires_at)
         VALUES (?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL 48 HOUR))'
    );
    $insert->execute([$email, $role, $role === 'student' ? $studentId : null, hash('sha256', $token)]);
    $pdo->commit();
} catch (Throwable $error) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('Could not create portal invitation: ' . $error->getMessage());
    jsonResponse(['error' => 'The portal invitation could not be created.'], 500);
}

jsonResponse([
    'ok' => true,
    'email' => $email,
    'role' => $role,
    'invite_code' => $token,
    'expires_in_hours' => 48,
    'portal_url' => $role === 'parent' ? 'parent-portal.html' : 'student-portal.html',
]);

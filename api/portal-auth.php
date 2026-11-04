<?php

declare(strict_types=1);

require __DIR__ . '/portal-common.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if ($method === 'GET') {
    requireMethod('GET');
    jsonResponse([
        'authenticated' => in_array($_SESSION['portal_role'] ?? '', ['parent', 'student', 'teacher'], true),
        'role' => $_SESSION['portal_role'] ?? null,
        'csrf' => portalCsrfToken(),
    ]);
}
requireMethod('POST');
$data = requestData();
$action = $data['action'] ?? '';

if ($action === 'logout') {
    if (!in_array($_SESSION['portal_role'] ?? '', ['parent', 'student', 'teacher'], true)) {
        jsonResponse(['error' => 'You are not signed in.'], 401);
    }
    if (!hash_equals(portalCsrfToken(), (string) ($_SERVER['HTTP_X_CSRF_TOKEN'] ?? ''))) {
        jsonResponse(['error' => 'The security token expired. Refresh and try again.'], 403);
    }
    unset($_SESSION['portal_role'], $_SESSION['portal_parent_id'], $_SESSION['portal_student_id'], $_SESSION['portal_teacher_id'], $_SESSION['portal_csrf']);
    session_regenerate_id(true);
    jsonResponse(['ok' => true]);
}

if (!in_array($action, ['activate', 'login'], true)) {
    jsonResponse(['error' => 'Unsupported portal action.'], 400);
}
if (!hash_equals(portalCsrfToken(), (string) ($_SERVER['HTTP_X_CSRF_TOKEN'] ?? ''))) {
    jsonResponse(['error' => 'The security token expired. Refresh and try again.'], 403);
}

$role = $data['role'] ?? '';
if (!in_array($role, ['parent', 'student', 'teacher'], true)) {
    jsonResponse(['error' => 'Choose a valid school portal.'], 422);
}
if ($role === 'teacher' && !in_array($action, ['login', 'activate'], true)) {
    jsonResponse(['error' => 'Unsupported teacher portal action.'], 422);
}
$email = strtolower(trim((string) ($data['email'] ?? '')));
$password = (string) ($data['password'] ?? '');
if (!validEmail($email) || strlen($password) < 12 || strlen($password) > 200) {
    jsonResponse(['error' => 'Enter a valid email address and a password of 12 to 200 characters.'], 422);
}

$pdo = database();
if ($action === 'login') {
    checkPortalLoginRateLimit($pdo);
    if ($role === 'teacher') {
        $statement = $pdo->prepare(
            'SELECT id, password_hash FROM portal_teachers WHERE email = ? AND status = \'Active\' LIMIT 1'
        );
        $statement->execute([$email]);
        $account = $statement->fetch();
        $accountId = $account ? (int) $account['id'] : null;
    } elseif ($role === 'parent') {
        $statement = $pdo->prepare('SELECT id, password_hash FROM portal_parents WHERE email = ? LIMIT 1');
        $statement->execute([$email]);
        $account = $statement->fetch();
        $accountId = $account ? (int) $account['id'] : null;
    } else {
        $statement = $pdo->prepare('SELECT student_id, password_hash FROM portal_students WHERE email = ? LIMIT 1');
        $statement->execute([$email]);
        $account = $statement->fetch();
        $accountId = $account ? (string) $account['student_id'] : null;
    }
    if (!$account || !password_verify($password, $account['password_hash'])) {
        usleep(300000);
        jsonResponse(['error' => 'Email or password is incorrect.'], 401);
    }
    unset($_SESSION['mail_admin_id'], $_SESSION['portal_parent_id'], $_SESSION['portal_student_id'], $_SESSION['portal_teacher_id']);
    $_SESSION['portal_role'] = $role;
    if ($role === 'teacher') {
        $_SESSION['portal_teacher_id'] = $accountId;
    } elseif ($role === 'parent') {
        $_SESSION['portal_parent_id'] = $accountId;
    } else {
        $_SESSION['portal_student_id'] = $accountId;
    }
    session_regenerate_id(true);
    unset($_SESSION['portal_csrf']);
    jsonResponse(['ok' => true, 'role' => $role, 'csrf' => portalCsrfToken()]);
}

$inviteCode = strtolower(trim((string) ($data['invite_code'] ?? '')));
if (!preg_match('/^[a-f0-9]{64}$/', $inviteCode)) {
    jsonResponse(['error' => 'Enter the one-time access code supplied by the school.'], 422);
}
$studentId = trim((string) ($data['student_id'] ?? ''));
if ($role === 'student' && ($studentId === '' || strlen($studentId) > 40)) {
    jsonResponse(['error' => 'Enter the student ID supplied by the school.'], 422);
}

try {
    $pdo->beginTransaction();
    if ($role === 'teacher') {
        $statement = $pdo->prepare(
            'SELECT i.id, i.email, t.id AS teacher_id
             FROM teacher_portal_invites i
             JOIN portal_teachers t ON t.id = i.teacher_id
             WHERE i.token_hash = ? AND i.consumed_at IS NULL AND i.expires_at > NOW()
             FOR UPDATE'
        );
    } else {
        $statement = $pdo->prepare(
            'SELECT id, email, role, student_id FROM portal_invites
             WHERE token_hash = ? AND consumed_at IS NULL AND expires_at > NOW()
             FOR UPDATE'
        );
    }
    $statement->execute([hash('sha256', $inviteCode)]);
    $invite = $statement->fetch();
    if (!$invite || $invite['email'] !== $email ||
        $role !== 'teacher' && $invite['role'] !== $role ||
        $role === 'student' && $invite['student_id'] !== $studentId) {
        $pdo->rollBack();
        jsonResponse(['error' => 'The access code, email, or student ID is incorrect or expired. Contact the school office.'], 400);
    }

    if ($role === 'teacher') {
        $accountId = (int) $invite['teacher_id'];
        $activateTeacher = $pdo->prepare(
            'UPDATE portal_teachers SET password_hash = ?, status = \'Active\' WHERE id = ? AND email = ?'
        );
        $activateTeacher->execute([password_hash($password, PASSWORD_DEFAULT), $accountId, $email]);
        if ($activateTeacher->rowCount() !== 1) {
            $pdo->rollBack();
            jsonResponse(['error' => 'The teacher account could not be activated. Contact the school office.'], 409);
        }
    } elseif ($role === 'parent') {
        $existing = $pdo->prepare('SELECT id FROM portal_parents WHERE email = ? LIMIT 1');
        $existing->execute([$email]);
        if ($existing->fetchColumn()) {
            $pdo->rollBack();
            jsonResponse(['error' => 'A parent account already exists for this email. Sign in; the school links enrolled children by this registered email.'], 409);
        }
        $parentName = $pdo->prepare(
            'SELECT guardian_name FROM school_students WHERE guardian_email = ? ORDER BY student_id LIMIT 1'
        );
        $parentName->execute([$email]);
        $name = $parentName->fetchColumn();
        if (!is_string($name) || $name === '') {
            $pdo->rollBack();
            jsonResponse(['error' => 'No enrolled students are linked to this email. Contact the school office.'], 404);
        }
        $insertParent = $pdo->prepare('INSERT INTO portal_parents (email, name, password_hash) VALUES (?, ?, ?)');
        $insertParent->execute([$email, $name, password_hash($password, PASSWORD_DEFAULT)]);
        $parentId = (int) $pdo->lastInsertId();
        $linkChildren = $pdo->prepare(
            'INSERT IGNORE INTO parent_student_links (parent_id, student_id)
             SELECT ?, student_id FROM school_students WHERE guardian_email = ?'
        );
        $linkChildren->execute([$parentId, $email]);
        $accountId = $parentId;
    } else {
        $student = $pdo->prepare(
            'SELECT student_email FROM school_students WHERE student_id = ? AND status = \'Active\' LIMIT 1'
        );
        $student->execute([$studentId]);
        $registeredEmail = $student->fetchColumn();
        if (!is_string($registeredEmail) || strtolower($registeredEmail) !== $email) {
            $pdo->rollBack();
            jsonResponse(['error' => 'This student email is no longer registered. Contact the school office.'], 409);
        }
        $existing = $pdo->prepare('SELECT 1 FROM portal_students WHERE student_id = ? OR email = ? LIMIT 1');
        $existing->execute([$studentId, $email]);
        if ($existing->fetchColumn()) {
            $pdo->rollBack();
            jsonResponse(['error' => 'A student account already exists for this record or email. Contact the school office.'], 409);
        }
        $insertStudent = $pdo->prepare(
            'INSERT INTO portal_students (student_id, email, password_hash) VALUES (?, ?, ?)'
        );
        $insertStudent->execute([$studentId, $email, password_hash($password, PASSWORD_DEFAULT)]);
        $accountId = $studentId;
    }

    $consume = $pdo->prepare(
        $role === 'teacher'
            ? 'UPDATE teacher_portal_invites SET consumed_at = NOW() WHERE id = ?'
            : 'UPDATE portal_invites SET consumed_at = NOW() WHERE id = ?'
    );
    $consume->execute([$invite['id']]);
    $pdo->commit();
} catch (PDOException $error) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('Could not activate school portal account: ' . $error->getMessage());
    jsonResponse(['error' => 'The portal account could not be activated. Contact the school office.'], 500);
}

unset($_SESSION['mail_admin_id'], $_SESSION['portal_parent_id'], $_SESSION['portal_student_id'], $_SESSION['portal_teacher_id']);
$_SESSION['portal_role'] = $role;
if ($role === 'parent') {
    $_SESSION['portal_parent_id'] = $accountId;
} elseif ($role === 'teacher') {
    $_SESSION['portal_teacher_id'] = $accountId;
} else {
    $_SESSION['portal_student_id'] = $accountId;
}
session_regenerate_id(true);
unset($_SESSION['portal_csrf']);
jsonResponse(['ok' => true, 'role' => $role, 'csrf' => portalCsrfToken()]);

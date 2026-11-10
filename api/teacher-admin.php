<?php

declare(strict_types=1);

require __DIR__ . '/common.php';

$levels = [
    'Early Years' => ['Nursery 1', 'Nursery 2', 'Kindergarten 1', 'Kindergarten 2'],
    'Primary School' => ['Primary 1', 'Primary 2', 'Primary 3', 'Primary 4', 'Primary 5', 'Primary 6'],
    'Junior High School' => ['JHS 1', 'JHS 2', 'JHS 3'],
    'Senior High School' => ['SHS 1', 'SHS 2', 'SHS 3'],
];
$method = $_SERVER['REQUEST_METHOD'] ?? '';
if ($method === 'GET') {
    requireMethod('GET');
    requireAcademicAdmin();
    $statement = database()->query(
        'SELECT t.id, t.name, t.email, t.status, a.level, a.class_name
         FROM portal_teachers t
         LEFT JOIN teacher_class_assignments a ON a.teacher_id = t.id
         ORDER BY t.name, a.level, a.class_name'
    );
    $teachers = [];
    foreach ($statement->fetchAll() as $row) {
        $id = (int) $row['id'];
        if (!isset($teachers[$id])) {
            $teachers[$id] = [
                'id' => $id,
                'name' => $row['name'],
                'email' => $row['email'],
                'status' => $row['status'],
                'assignments' => [],
            ];
        }
        if ($row['level'] !== null) {
            $teachers[$id]['assignments'][] = ['level' => $row['level'], 'class_name' => $row['class_name']];
        }
    }
    jsonResponse(['teachers' => array_values($teachers), 'levels' => $levels]);
}

requireMethod('POST');
requireAcademicAdmin(true);
$data = requestData();
if (($data['action'] ?? '') !== 'save_teacher') {
    jsonResponse(['error' => 'Unsupported teacher management action.'], 400);
}

if (!is_string($data['name'] ?? null) || !is_string($data['email'] ?? null) ||
    !is_string($data['password'] ?? null) || !is_array($data['assignments'] ?? null)) {
    jsonResponse(['error' => 'Enter valid teacher details and class assignments.'], 422);
}
$name = trim($data['name']);
$email = strtolower(trim($data['email']));
$password = $data['password'];
$status = ($data['status'] ?? '') === 'Inactive' ? 'Inactive' : 'Active';
$assignments = $data['assignments'];
$teacherId = array_key_exists('id', $data)
    ? filter_var($data['id'], FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]])
    : null;
if (strlen($name) < 2 || strlen($name) > 120 || !validEmail($email) ||
    !is_array($assignments) || count($assignments) > 50 ||
    $teacherId === false || $teacherId === null && strlen($password) < 12 ||
    strlen($password) > 200) {
    jsonResponse(['error' => 'Enter a valid name, email, password (at least 12 characters for new accounts), and class assignments.'], 422);
}

$normalizedAssignments = [];
foreach ($assignments as $assignment) {
    if (!is_array($assignment) || !is_string($assignment['level'] ?? null) ||
        !is_string($assignment['class_name'] ?? null)) {
        jsonResponse(['error' => 'A teacher class assignment is invalid.'], 422);
    }
    $level = $assignment['level'];
    $className = $assignment['class_name'];
    if (!isset($levels[$level]) || !in_array($className, $levels[$level], true)) {
        jsonResponse(['error' => 'Choose classes from the school class list.'], 422);
    }
    $normalizedAssignments[$level . "\0" . $className] = [$level, $className];
}

$pdo = database();
try {
    $pdo->beginTransaction();
    if ($teacherId === null) {
        $insert = $pdo->prepare(
            'INSERT INTO portal_teachers (name, email, password_hash, status)
             VALUES (?, ?, ?, ?)'
        );
        $insert->execute([$name, $email, password_hash($password, PASSWORD_DEFAULT), $status]);
        $teacherId = (int) $pdo->lastInsertId();
    } else {
        $exists = $pdo->prepare('SELECT 1 FROM portal_teachers WHERE id = ? FOR UPDATE');
        $exists->execute([$teacherId]);
        if (!$exists->fetchColumn()) {
            $pdo->rollBack();
            jsonResponse(['error' => 'This teacher account no longer exists. Refresh and try again.'], 404);
        }
        if ($password !== '') {
            $update = $pdo->prepare(
                'UPDATE portal_teachers SET name = ?, email = ?, password_hash = ?, status = ? WHERE id = ?'
            );
            $update->execute([$name, $email, password_hash($password, PASSWORD_DEFAULT), $status, $teacherId]);
        } else {
            $update = $pdo->prepare(
                'UPDATE portal_teachers SET name = ?, email = ?, status = ? WHERE id = ?'
            );
            $update->execute([$name, $email, $status, $teacherId]);
        }
        $removeAssignments = $pdo->prepare('DELETE FROM teacher_class_assignments WHERE teacher_id = ?');
        $removeAssignments->execute([$teacherId]);
    }
    $insertAssignment = $pdo->prepare(
        'INSERT INTO teacher_class_assignments (teacher_id, level, class_name) VALUES (?, ?, ?)'
    );
    foreach ($normalizedAssignments as [$level, $className]) {
        $insertAssignment->execute([$teacherId, $level, $className]);
    }
    $pdo->commit();
} catch (PDOException $error) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    if (str_starts_with((string) $error->getCode(), '23')) {
        jsonResponse(['error' => 'That email address already belongs to a teacher account.'], 409);
    }
    error_log('Could not save teacher account and class assignments: ' . $error->getMessage());
    jsonResponse(['error' => 'The teacher account could not be saved. Try again or contact the school administrator.'], 500);
} catch (Throwable $error) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('Could not save teacher account and class assignments: ' . $error->getMessage());
    jsonResponse(['error' => 'The teacher account could not be saved. Try again or contact the school administrator.'], 500);
}

jsonResponse(['ok' => true, 'id' => $teacherId]);

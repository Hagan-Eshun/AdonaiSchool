<?php

declare(strict_types=1);

require __DIR__ . '/common.php';
$method = $_SERVER['REQUEST_METHOD'] ?? '';

if ($method === 'GET') {
    requireAdminRole(['super_admin']);
    try {
        $admins = database()->query(
            'SELECT id, email, role, created_at FROM mailing_admins ORDER BY created_at, id'
        )->fetchAll();
    } catch (PDOException $error) {
        error_log('Could not load administrator accounts: ' . $error->getMessage());
        jsonResponse(['error' => 'Administrator accounts could not be loaded. Check the database schema and try again.'], 503);
    }
    jsonResponse(['admins' => $admins]);
}
if ($method !== 'POST') {
    header('Allow: GET, POST');
    jsonResponse(['error' => 'Method not allowed.'], 405);
}
requireAdminRole(['super_admin'], true);

$data = requestData();
$email = $data['email'] ?? '';
$password = $data['password'] ?? '';
$role = $data['role'] ?? '';
$roles = ['academic_admin', 'finance_admin', 'super_admin'];
if (!is_string($email) || !is_string($password) || !is_string($role)) {
    jsonResponse(['error' => 'Enter valid administrator details.'], 422);
}
$email = strtolower(trim($email));
if (!validEmail($email) || strlen($password) < 12 || strlen($password) > 200 ||
    !in_array($role, $roles, true)) {
    jsonResponse(['error' => 'Enter a valid email, a password of 12 to 200 characters, and an administrator role.'], 422);
}

try {
    $insert = database()->prepare('INSERT INTO mailing_admins (email, password_hash, role) VALUES (?, ?, ?)');
    $insert->execute([$email, password_hash($password, PASSWORD_DEFAULT), $role]);
    jsonResponse(['ok' => true, 'id' => (int) database()->lastInsertId()], 201);
} catch (PDOException $error) {
    if ((string) $error->getCode() === '23000') {
        jsonResponse(['error' => 'An administrator account already exists for this email and role. Use another role or choose a different email.'], 409);
    }
    error_log('Could not create administrator account: ' . $error->getMessage());
    jsonResponse(['error' => 'The administrator account could not be created.'], 500);
}

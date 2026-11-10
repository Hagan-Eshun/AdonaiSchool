<?php

declare(strict_types=1);

require __DIR__ . '/common.php';
requireMethod('POST');

$data = requestData();
$action = $data['action'] ?? '';
if (!is_string($action)) {
    jsonResponse(['error' => 'Unsupported administrator action.'], 400);
}

if ($action === 'logout') {
    requireAdmin(true);
    $_SESSION = [];
    session_regenerate_id(true);
    jsonResponse(['ok' => true]);
}

if (!in_array($action, ['setup', 'login'], true)) {
    jsonResponse(['error' => 'Unsupported administrator action.'], 400);
}
if (!hash_equals(csrfToken(), (string) ($_SERVER['HTTP_X_CSRF_TOKEN'] ?? ''))) {
    jsonResponse(['error' => 'The security token expired. Refresh and try again.'], 403);
}
$email = $data['email'] ?? '';
$password = $data['password'] ?? '';
if (!is_string($email) || !is_string($password)) {
    jsonResponse(['error' => 'Enter a valid email address and password.'], 422);
}
$email = strtolower(trim($email));
if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 254 || strlen($password) < 12 || strlen($password) > 200) {
    jsonResponse(['error' => 'Enter a valid email address and a password of 12 to 200 characters.'], 422);
}

$pdo = database();
if ($action === 'setup') {
    global $config;
    $setupToken = (string) ($config['setup_token'] ?? '');
    $providedSetupToken = $data['setup_token'] ?? '';
    if (!is_string($providedSetupToken)) {
        jsonResponse(['error' => 'The one-time setup token is invalid.'], 403);
    }
    if (strlen($setupToken) < 32 || str_starts_with($setupToken, 'REPLACE_') ||
        !hash_equals($setupToken, $providedSetupToken)) {
        jsonResponse(['error' => 'The one-time setup token is invalid.'], 403);
    }
    if ((int) $pdo->query('SELECT COUNT(*) FROM mailing_admins')->fetchColumn() !== 0) {
        jsonResponse(['error' => 'An administrator already exists. Use the sign-in form.'], 409);
    }
    $statement = $pdo->prepare('INSERT INTO mailing_admins (email, password_hash, role) VALUES (?, ?, \'super_admin\')');
    $statement->execute([$email, password_hash($password, PASSWORD_DEFAULT)]);
} else {
    $requestedRole = $data['role'] ?? '';
    if (!is_string($requestedRole) ||
        !in_array($requestedRole, ['academic_admin', 'finance_admin', 'super_admin'], true)) {
        jsonResponse(['error' => 'Choose an administrator sign-in option.'], 422);
    }
    $statement = $pdo->prepare('SELECT id, password_hash, role FROM mailing_admins WHERE email = ? LIMIT 1');
    $statement->execute([$email]);
    $admin = $statement->fetch();
    if (!$admin || !password_verify($password, $admin['password_hash']) || $admin['role'] !== $requestedRole) {
        usleep(300000);
        jsonResponse(['error' => 'Email or password is incorrect for the selected administrator role.'], 401);
    }
    $_SESSION['mail_admin_id'] = (int) $admin['id'];
    $_SESSION['mail_admin_role'] = $admin['role'];
}

if ($action === 'setup') {
    $_SESSION['mail_admin_id'] = (int) $pdo->lastInsertId();
    $_SESSION['mail_admin_role'] = 'super_admin';
}
unset($_SESSION['portal_role'], $_SESSION['portal_parent_id'], $_SESSION['portal_student_id'], $_SESSION['portal_teacher_id']);
session_regenerate_id(true);
unset($_SESSION['mail_csrf']);
jsonResponse([
    'ok' => true,
    'csrf' => csrfToken(),
    'role' => $_SESSION['mail_admin_role'],
]);

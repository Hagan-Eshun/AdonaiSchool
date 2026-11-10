<?php

declare(strict_types=1);

require __DIR__ . '/common.php';
requireMethod('GET');

try {
    $pdo = database();
    $adminExists = (int) $pdo->query('SELECT COUNT(*) FROM mailing_admins')->fetchColumn() > 0;
    $admin = null;
    if (isset($_SESSION['mail_admin_id'])) {
        $statement = $pdo->prepare('SELECT email, role FROM mailing_admins WHERE id = ? LIMIT 1');
        $statement->execute([(int) $_SESSION['mail_admin_id']]);
        $admin = $statement->fetch() ?: null;
        if ($admin === null) {
            unset($_SESSION['mail_admin_id'], $_SESSION['mail_admin_role'], $_SESSION['mail_csrf']);
        } else {
            $_SESSION['mail_admin_role'] = $admin['role'];
        }
    }
    jsonResponse([
        'authenticated' => $admin !== null,
        'needs_setup' => !$adminExists,
        'role' => $admin['role'] ?? null,
        'email' => $admin['email'] ?? null,
        'csrf' => csrfToken(),
    ]);
} catch (Throwable $error) {
    error_log('Could not read mailing setup status: ' . $error->getMessage());
    jsonResponse(['error' => 'The mailing service could not be initialized. Check the database schema and server configuration.'], 503);
}

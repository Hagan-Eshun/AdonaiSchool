<?php

declare(strict_types=1);

require __DIR__ . '/common.php';
requireMethod('GET');

try {
    $adminExists = (int) database()->query('SELECT COUNT(*) FROM mailing_admins')->fetchColumn() > 0;
    jsonResponse([
        'authenticated' => isset($_SESSION['mail_admin_id']),
        'needs_setup' => !$adminExists,
        'csrf' => csrfToken(),
    ]);
} catch (Throwable $error) {
    error_log('Could not read mailing setup status: ' . $error->getMessage());
    jsonResponse(['error' => 'The mailing service could not be initialized. Check the database schema and server configuration.'], 503);
}

<?php

declare(strict_types=1);

require_once __DIR__ . '/common.php';

function portalCsrfToken(): string
{
    if (!isset($_SESSION['portal_csrf'])) {
        $_SESSION['portal_csrf'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['portal_csrf'];
}

function requirePortalRole(string $role, bool $checkCsrf = false): void
{
    if (($_SESSION['portal_role'] ?? '') !== $role) {
        jsonResponse(['error' => 'Sign in to the correct school portal first.'], 401);
    }
    if ($checkCsrf && !hash_equals(portalCsrfToken(), (string) ($_SERVER['HTTP_X_CSRF_TOKEN'] ?? ''))) {
        jsonResponse(['error' => 'The security token expired. Refresh and try again.'], 403);
    }
}

function checkPortalLoginRateLimit(PDO $pdo): void
{
    $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? 'unknown');
    $ipHash = hash('sha256', $ip);
    $cleanup = $pdo->prepare('DELETE FROM portal_login_attempts WHERE attempted_at < DATE_SUB(NOW(), INTERVAL 1 DAY)');
    $cleanup->execute();
    $count = $pdo->prepare(
        'SELECT COUNT(*) FROM portal_login_attempts WHERE ip_hash = ? AND attempted_at >= DATE_SUB(NOW(), INTERVAL 15 MINUTE)'
    );
    $count->execute([$ipHash]);
    if ((int) $count->fetchColumn() >= 10) {
        jsonResponse(['error' => 'Too many sign-in attempts. Wait 15 minutes and try again.'], 429);
    }
    $insert = $pdo->prepare('INSERT INTO portal_login_attempts (ip_hash) VALUES (?)');
    $insert->execute([$ipHash]);
}

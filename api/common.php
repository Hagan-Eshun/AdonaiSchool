<?php

declare(strict_types=1);

$configPath = __DIR__ . '/../private/config.php';
if (!is_file($configPath)) {
    jsonResponse(['error' => 'The mailing backend is not configured on this server.'], 503);
}

$config = require $configPath;
if (!is_array($config)) {
    jsonResponse(['error' => 'The mailing backend configuration is invalid.'], 503);
}

session_name('adonai_mailing_admin');
session_set_cookie_params([
    'lifetime' => 0,
    'path' => '/',
    'secure' => true,
    'httponly' => true,
    'samesite' => 'Strict',
]);
session_start();

function jsonResponse(array $data, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function requireMethod(string $method): void
{
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== $method) {
        header('Allow: ' . $method);
        jsonResponse(['error' => 'Method not allowed.'], 405);
    }
}

function requestData(): array
{
    $data = json_decode((string) file_get_contents('php://input'), true);
    if (!is_array($data)) {
        jsonResponse(['error' => 'The request body must be valid JSON.'], 400);
    }
    return $data;
}

function database(): PDO
{
    global $config;
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $database = $config['database'] ?? [];
    foreach (['host', 'name', 'username', 'password'] as $key) {
        if (!isset($database[$key]) || $database[$key] === '' || str_starts_with((string) $database[$key], 'YOUR_')) {
            jsonResponse(['error' => 'The MySQL connection is not configured.'], 503);
        }
    }

    $charset = $database['charset'] ?? 'utf8mb4';
    $dsn = sprintf('mysql:host=%s;dbname=%s;charset=%s', $database['host'], $database['name'], $charset);
    try {
        $pdo = new PDO($dsn, $database['username'], $database['password'], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
    } catch (PDOException $error) {
        error_log('Mailing database connection failed: ' . $error->getMessage());
        jsonResponse(['error' => 'The mailing database is unavailable.'], 503);
    }
    return $pdo;
}

function csrfToken(): string
{
    if (!isset($_SESSION['mail_csrf'])) {
        $_SESSION['mail_csrf'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['mail_csrf'];
}

function requireAdmin(bool $checkCsrf = false): void
{
    if (!isset($_SESSION['mail_admin_id'])) {
        jsonResponse(['error' => 'Administrator sign-in is required.'], 401);
    }
    if ($checkCsrf && !hash_equals(csrfToken(), (string) ($_SERVER['HTTP_X_CSRF_TOKEN'] ?? ''))) {
        jsonResponse(['error' => 'The security token expired. Refresh and try again.'], 403);
    }
}

function requireAdminRole(array $roles, bool $checkCsrf = false): void
{
    requireAdmin($checkCsrf);
    $statement = database()->prepare('SELECT role FROM mailing_admins WHERE id = ? LIMIT 1');
    $statement->execute([(int) $_SESSION['mail_admin_id']]);
    $role = $statement->fetchColumn();
    if (!is_string($role)) {
        unset($_SESSION['mail_admin_id'], $_SESSION['mail_admin_role']);
        jsonResponse(['error' => 'Administrator sign-in is required.'], 401);
    }
    $_SESSION['mail_admin_role'] = $role;
    if (!in_array($role, $roles, true)) {
        jsonResponse(['error' => 'Your administrator account does not have access to this section.'], 403);
    }
}

function requireAcademicAdmin(bool $checkCsrf = false): void
{
    requireAdminRole(['academic_admin', 'super_admin'], $checkCsrf);
}

function validEmail(mixed $email): bool
{
    return is_string($email) && strlen($email) <= 254 && filter_var($email, FILTER_VALIDATE_EMAIL) !== false;
}

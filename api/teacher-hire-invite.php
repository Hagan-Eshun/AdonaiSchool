<?php

declare(strict_types=1);

require __DIR__ . '/common.php';
requireMethod('POST');
requireAcademicAdmin(true);

$data = requestData();
$applicationId = is_string($data['application_id'] ?? null) ? $data['application_id'] : '';
if (!preg_match('/^JOB-([0-9]{1,20})$/', $applicationId, $matches)) {
    jsonResponse(['error' => 'Choose a valid teacher application.'], 422);
}
$application = database()->prepare('SELECT name, email FROM teacher_applications WHERE id = ? LIMIT 1');
$application->execute([(int) $matches[1]]);
$applicant = $application->fetch();
if (!$applicant) {
    jsonResponse(['error' => 'This teacher application no longer exists. Refresh and try again.'], 404);
}
$name = (string) $applicant['name'];
$email = (string) $applicant['email'];

global $config;
$apiKey = (string) ($config['resend_api_key'] ?? '');
$senderEmail = (string) ($config['sender_email'] ?? '');
$senderName = (string) ($config['sender_name'] ?? 'Adonai International School');
$siteUrl = rtrim((string) ($config['site_url'] ?? ''), '/');
if ($apiKey === '' || str_starts_with($apiKey, 're_REPLACE_') ||
    !validEmail($senderEmail) || str_contains($senderName, "\r") || str_contains($senderName, "\n") ||
    filter_var($siteUrl, FILTER_VALIDATE_URL) === false ||
    parse_url($siteUrl, PHP_URL_SCHEME) !== 'https') {
    jsonResponse(['error' => 'Configure a Resend API key, verified sender email, and HTTPS site URL before enabling hired-worker emails.'], 503);
}
if (!function_exists('curl_init')) {
    jsonResponse(['error' => 'PHP cURL is required to send hired-worker emails.'], 503);
}

$pdo = database();
$token = bin2hex(random_bytes(32));
$accountExists = false;
try {
    $pdo->beginTransaction();
    $findTeacher = $pdo->prepare('SELECT id, status FROM portal_teachers WHERE email = ? FOR UPDATE');
    $findTeacher->execute([$email]);
    $teacher = $findTeacher->fetch();
    if ($teacher && $teacher['status'] === 'Active') {
        $accountExists = true;
        $pdo->commit();
    } else {
        if ($teacher) {
            $teacherId = (int) $teacher['id'];
            $updateTeacher = $pdo->prepare('UPDATE portal_teachers SET name = ? WHERE id = ?');
            $updateTeacher->execute([$name, $teacherId]);
        } else {
            $placeholderHash = password_hash(bin2hex(random_bytes(32)), PASSWORD_DEFAULT);
            $createTeacher = $pdo->prepare(
                'INSERT INTO portal_teachers (name, email, password_hash, status) VALUES (?, ?, ?, \'Inactive\')'
            );
            $createTeacher->execute([$name, $email, $placeholderHash]);
            $teacherId = (int) $pdo->lastInsertId();
        }

        $expirePrevious = $pdo->prepare(
            'UPDATE teacher_portal_invites SET consumed_at = NOW()
             WHERE teacher_id = ? AND consumed_at IS NULL AND expires_at > NOW()'
        );
        $expirePrevious->execute([$teacherId]);
        $createInvite = $pdo->prepare(
            'INSERT INTO teacher_portal_invites (teacher_id, email, token_hash, expires_at)
             VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL 48 HOUR))'
        );
        $createInvite->execute([$teacherId, $email, hash('sha256', $token)]);
        $pdo->commit();
    }
} catch (Throwable $error) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('Could not provision hired teacher access: ' . $error->getMessage());
    jsonResponse(['error' => 'Teacher portal access could not be provisioned. Try again or contact the school administrator.'], 500);
}

if ($accountExists) {
    $portalUrl = $siteUrl . '/teacher-portal.html';
    $subject = 'Teacher portal sign-in';
    $message = "Hello {$name},\n\n"
        . "You have been hired by Adonai International School. Your teacher portal account is already active. "
        . "Sign in with your school email address and the password you previously set:\n\n{$portalUrl}\n\n"
        . "For your security, the school will never send your password by email.\n\n"
        . "Adonai International School";
} else {
    $portalUrl = $siteUrl . '/teacher-portal.html#setup=' . rawurlencode($token);
    $subject = 'Set up your Adonai teacher portal password';
    $message = "Hello {$name},\n\n"
        . "You have been hired by Adonai International School. Set a password for your teacher portal account using this one-time link:\n\n"
        . "{$portalUrl}\n\n"
        . "The link expires in 48 hours and can only be used once. After setting your password, you will be signed in automatically. "
        . "Your password is never sent or stored in plain text.\n\n"
        . "Adonai International School";
}

$curl = curl_init('https://api.resend.com/emails');
curl_setopt_array($curl, [
    CURLOPT_POST => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_CONNECTTIMEOUT => 10,
    CURLOPT_TIMEOUT => 30,
    CURLOPT_HTTPHEADER => [
        'Authorization: Bearer ' . $apiKey,
        'Content-Type: application/json',
    ],
    CURLOPT_POSTFIELDS => json_encode([
        'from' => sprintf('%s <%s>', $senderName, $senderEmail),
        'to' => [$email],
        'subject' => $subject,
        'text' => $message,
    ], JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE),
]);
$responseBody = curl_exec($curl);
$curlError = curl_error($curl);
$httpStatus = (int) curl_getinfo($curl, CURLINFO_HTTP_CODE);
if ($curlError !== '' || $httpStatus < 200 || $httpStatus >= 300) {
    error_log(sprintf(
        'Could not send hired teacher email: HTTP %d %s %s',
        $httpStatus,
        $curlError,
        is_string($responseBody) ? substr($responseBody, 0, 1000) : ''
    ));
    jsonResponse([
        'error' => 'The teacher account was prepared, but the email could not be sent. Check the Resend configuration and try again to send a fresh access email.',
    ], 502);
}

jsonResponse([
    'ok' => true,
    'email_sent' => true,
    'email' => $email,
    'account_exists' => $accountExists,
]);

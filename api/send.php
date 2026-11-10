<?php

declare(strict_types=1);

require __DIR__ . '/common.php';
requireMethod('POST');
requireAcademicAdmin(true);

global $config;
$apiKey = (string) ($config['resend_api_key'] ?? '');
$senderEmail = (string) ($config['sender_email'] ?? '');
$senderName = (string) ($config['sender_name'] ?? 'Adonai International School');
if ($apiKey === '' || str_starts_with($apiKey, 're_REPLACE_') || !validEmail($senderEmail)) {
    jsonResponse(['error' => 'Configure the Resend API key and a verified sender email on the server before sending.'], 503);
}
if (!function_exists('curl_init')) {
    jsonResponse(['error' => 'PHP cURL is required for secure Resend API delivery.'], 503);
}

$data = requestData();
$subject = trim((string) ($data['subject'] ?? ''));
$message = trim((string) ($data['message'] ?? ''));
$audiences = $data['audiences'] ?? null;
$allowedAudiences = ['student', 'teacher', 'non_teaching', 'parent'];
if ($subject === '' || strlen($subject) > 180 || $message === '' || strlen($message) > 10000 ||
    !is_array($audiences) || !$audiences) {
    jsonResponse(['error' => 'Enter a subject, message, and at least one recipient group.'], 422);
}
$audiences = array_values(array_unique(array_filter(
    $audiences,
    static fn ($audience) => is_string($audience) && in_array($audience, $allowedAudiences, true)
)));
if (!$audiences) {
    jsonResponse(['error' => 'Select at least one valid recipient group.'], 422);
}

$placeholders = implode(',', array_fill(0, count($audiences), '?'));
$query = database()->prepare(
    "SELECT DISTINCT email FROM mailing_contacts WHERE consent = 1 AND category IN ($placeholders) ORDER BY email"
);
$query->execute($audiences);
$recipients = $query->fetchAll(PDO::FETCH_COLUMN);
if (!$recipients) {
    jsonResponse(['error' => 'No opted-in email addresses are registered for those groups.'], 422);
}

$pdo = database();
$campaign = $pdo->prepare(
    'INSERT INTO mailing_campaigns (admin_id, subject, audiences_json, recipient_count)
     VALUES (?, ?, ?, ?)'
);
$campaign->execute([
    (int) $_SESSION['mail_admin_id'],
    $subject,
    json_encode($audiences),
    count($recipients),
]);
$campaignId = (int) $pdo->lastInsertId();

$sent = 0;
$failed = 0;
$batches = array_chunk($recipients, 100);
set_time_limit(120);
foreach ($batches as $batchIndex => $batch) {
    $emails = array_map(static fn ($email) => [
        'from' => sprintf('%s <%s>', $senderName, $senderEmail),
        'to' => [$email],
        'subject' => $subject,
        'text' => $message,
    ], $batch);

    $curl = curl_init('https://api.resend.com/emails/batch');
    curl_setopt_array($curl, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 10,
        CURLOPT_TIMEOUT => 30,
        CURLOPT_HTTPHEADER => [
            'Authorization: Bearer ' . $apiKey,
            'Content-Type: application/json',
        ],
        CURLOPT_POSTFIELDS => json_encode($emails, JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE),
    ]);
    $responseBody = curl_exec($curl);
    $curlError = curl_error($curl);
    $httpStatus = (int) curl_getinfo($curl, CURLINFO_HTTP_CODE);
    $response = is_string($responseBody) ? json_decode($responseBody, true) : null;
    if ($curlError === '' && $httpStatus >= 200 && $httpStatus < 300 &&
        is_array($response) && isset($response['data']) && is_array($response['data'])) {
        $batchSent = min(count($batch), count($response['data']));
        $sent += $batchSent;
        $failed += count($batch) - $batchSent;
    } else {
        error_log(sprintf(
            'Resend batch %d failed with HTTP %d: %s %s',
            $batchIndex + 1,
            $httpStatus,
            $curlError,
            is_string($responseBody) ? substr($responseBody, 0, 1000) : ''
        ));
        $failed += count($batch);
    }
    if ($batchIndex < count($batches) - 1) {
        usleep(550000);
    }
}
$updateCampaign = $pdo->prepare(
    "UPDATE mailing_campaigns SET sent_count = ?, failed_count = ?, delivery_status = ? WHERE id = ?"
);
try {
    $updateCampaign->execute([$sent, $failed, $failed === 0 ? 'complete' : 'partial', $campaignId]);
} catch (PDOException $error) {
    error_log(sprintf('Email delivery completed for campaign %d, but its final status could not be saved: %s', $campaignId, $error->getMessage()));
    jsonResponse([
        'ok' => false,
        'total' => count($recipients),
        'sent' => $sent,
        'failed' => $failed,
        'message' => sprintf(
            'Delivery attempt completed (%d sent, %d failed), but the campaign status could not be recorded. Verify Resend delivery before retrying.',
            $sent,
            $failed
        ),
    ], 500);
}

jsonResponse([
    'ok' => $failed === 0,
    'total' => count($recipients),
    'sent' => $sent,
    'failed' => $failed,
    'message' => $failed === 0
        ? sprintf('Email sent to %d recipient(s).', $sent)
        : sprintf('Delivery completed with %d sent and %d failed. Review server logs before retrying.', $sent, $failed),
], $failed === 0 ? 200 : 502);

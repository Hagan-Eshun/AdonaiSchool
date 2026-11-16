<?php

declare(strict_types=1);

require __DIR__ . '/common.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if ($method === 'GET') {
    requireMethod('GET');
    requireAcademicAdmin();
    $statement = database()->query(
        'SELECT id, guardian_name, guardian_email, guardian_phone, learner_name, learner_email,
                level, message, status, submitted_at
         FROM admission_enquiries ORDER BY submitted_at DESC, id DESC'
    );
    $enquiries = array_map(static function (array $enquiry): array {
        $enquiry['id'] = 'ENQ-' . str_pad((string) $enquiry['id'], 6, '0', STR_PAD_LEFT);
        $enquiry['submittedAt'] = date(DATE_ATOM, strtotime($enquiry['submitted_at']));
        unset($enquiry['submitted_at']);
        return $enquiry;
    }, $statement->fetchAll());
    jsonResponse(['enquiries' => $enquiries]);
}

if ($method === 'PATCH') {
    requireMethod('PATCH');
    requireAcademicAdmin(true);
    $data = requestData();
    $enquiryId = is_string($data['id'] ?? null) ? $data['id'] : '';
    $status = $data['status'] ?? '';
    $validStatuses = ['New', 'Contacted', 'Application in progress', 'Follow-up complete', 'Closed'];
    if (!preg_match('/^ENQ-([0-9]{1,20})$/', $enquiryId, $matches) ||
        !is_string($status) || !in_array($status, $validStatuses, true)) {
        jsonResponse(['error' => 'Choose a valid enquiry and review status.'], 422);
    }

    $statement = database()->prepare('UPDATE admission_enquiries SET status = ? WHERE id = ?');
    $statement->execute([$status, (int) $matches[1]]);
    if ($statement->rowCount() === 0) {
        $exists = database()->prepare('SELECT 1 FROM admission_enquiries WHERE id = ? LIMIT 1');
        $exists->execute([(int) $matches[1]]);
        if (!$exists->fetchColumn()) {
            jsonResponse(['error' => 'This enquiry no longer exists. Refresh and try again.'], 404);
        }
    }
    jsonResponse(['ok' => true]);
}

if ($method !== 'POST') {
    header('Allow: GET, POST, PATCH');
    jsonResponse(['error' => 'Method not allowed.'], 405);
}

$data = requestData();
$guardianName = trim((string) ($data['guardian_name'] ?? ''));
$guardianEmail = strtolower(trim((string) ($data['guardian_email'] ?? '')));
$guardianPhone = trim((string) ($data['guardian_phone'] ?? ''));
$learnerName = trim((string) ($data['learner_name'] ?? ''));
$learnerEmail = strtolower(trim((string) ($data['learner_email'] ?? '')));
$level = trim((string) ($data['level'] ?? ''));
$message = trim((string) ($data['message'] ?? ''));
$consent = ($data['consent'] ?? false) === true;
$guardianEmailConsent = ($data['guardian_email_consent'] ?? false) === true;
$learnerEmailConsent = ($data['learner_email_consent'] ?? false) === true;

$validLevels = ['Early Years', 'Primary School', 'Junior High School', 'Senior High School', 'Other / not sure'];
if ($guardianName === '' || strlen($guardianName) > 120 || !validEmail($guardianEmail) ||
    strlen($guardianPhone) < 7 || strlen($guardianPhone) > 25 ||
    $learnerName === '' || strlen($learnerName) > 120 ||
    $learnerEmail !== '' && !validEmail($learnerEmail) ||
    !in_array($level, $validLevels, true) || strlen($message) > 5000 || !$consent) {
    jsonResponse(['error' => 'Check the parent and learner names, contact details, school level, and permission to respond.'], 422);
}
if ($guardianEmailConsent && !$consent) {
    jsonResponse(['error' => 'Permission to respond is required before selecting school announcements.'], 422);
}
if ($learnerEmailConsent && ($learnerEmail === '' || !$consent)) {
    jsonResponse(['error' => 'Enter a learner email and confirm the parent / guardian permission first.'], 422);
}

try {
    $statement = database()->prepare(
        'INSERT INTO admission_enquiries
         (guardian_name, guardian_email, guardian_phone, learner_name, learner_email, level, message,
          consent, guardian_email_consent, learner_email_consent)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)'
    );
    $statement->execute([
        $guardianName,
        $guardianEmail,
        $guardianPhone,
        $learnerName,
        $learnerEmail !== '' ? $learnerEmail : null,
        $level,
        $message !== '' ? $message : null,
        $guardianEmailConsent ? 1 : 0,
        $learnerEmailConsent ? 1 : 0,
    ]);
} catch (Throwable $error) {
    error_log('Could not save an admissions enquiry: ' . $error->getMessage());
    jsonResponse(['error' => 'Your enquiry could not be saved. Please try again or contact the school office.'], 500);
}

jsonResponse([
    'ok' => true,
    'reference' => 'ENQ-' . str_pad((string) database()->lastInsertId(), 6, '0', STR_PAD_LEFT),
    'message' => 'Your enquiry was received. The admissions team can contact the parent / guardian using the details provided.',
], 201);

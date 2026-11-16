<?php

declare(strict_types=1);

require __DIR__ . '/common.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';

if ($method === 'GET') {
    requireMethod('GET');
    requireAcademicAdmin();
    $statement = database()->query(
        'SELECT id, name, email, phone, role, experience, qualification, message, status, submitted_at
         FROM worker_applications ORDER BY submitted_at DESC, id DESC'
    );
    $applications = array_map(static function (array $application): array {
        $application['id'] = 'WRK-' . str_pad((string) $application['id'], 6, '0', STR_PAD_LEFT);
        $application['submittedAt'] = date(DATE_ATOM, strtotime($application['submitted_at']));
        unset($application['submitted_at']);
        return $application;
    }, $statement->fetchAll());
    jsonResponse(['applications' => $applications]);
}

if ($method === 'POST') {
    requireMethod('POST');
    $data = requestData();
    $name = trim((string) ($data['name'] ?? ''));
    $email = strtolower(trim((string) ($data['email'] ?? '')));
    $phone = trim((string) ($data['phone'] ?? ''));
    $role = trim((string) ($data['role'] ?? ''));
    $experience = trim((string) ($data['experience'] ?? ''));
    $qualification = trim((string) ($data['qualification'] ?? ''));
    $message = trim((string) ($data['message'] ?? ''));

    if (strlen($name) < 2 || strlen($name) > 100 || !validEmail($email) ||
        strlen($phone) < 7 || strlen($phone) > 25 ||
        strlen($role) < 2 || strlen($role) > 100 ||
        strlen($experience) < 10 || strlen($experience) > 2000 ||
        strlen($qualification) < 2 || strlen($qualification) > 1000 ||
        strlen($message) > 1500 || ($data['consent'] ?? false) !== true) {
        jsonResponse(['error' => 'Check the required applicant details and confirm permission to review the application.'], 422);
    }

    try {
        $statement = database()->prepare(
            'INSERT INTO worker_applications
             (name, email, phone, role, experience, qualification, message, consent)
             VALUES (?, ?, ?, ?, ?, ?, ?, 1)'
        );
        $statement->execute([
            $name,
            $email,
            $phone,
            $role,
            $experience,
            $qualification,
            $message !== '' ? $message : null,
        ]);
        $id = (int) database()->lastInsertId();
    } catch (Throwable $error) {
        error_log('Could not save non-teaching application: ' . $error->getMessage());
        jsonResponse(['error' => 'Your application could not be saved. Please try again or contact the school office.'], 500);
    }

    jsonResponse([
        'ok' => true,
        'reference' => 'WRK-' . str_pad((string) $id, 6, '0', STR_PAD_LEFT),
        'message' => 'Your application was received and is available to the school administrator for review.',
    ], 201);
}

if ($method === 'PATCH') {
    requireMethod('PATCH');
    requireAcademicAdmin(true);
    $data = requestData();
    $applicationId = is_string($data['id'] ?? null) ? $data['id'] : '';
    $status = $data['status'] ?? '';
    $validStatuses = ['Pending review', 'Under review', 'Shortlisted', 'Interview', 'Offer', 'Hired', 'Rejected', 'Declined'];
    if (!preg_match('/^WRK-([0-9]{1,20})$/', $applicationId, $matches) ||
        !is_string($status) || !in_array($status, $validStatuses, true)) {
        jsonResponse(['error' => 'Choose a valid application and review status.'], 422);
    }

    $statement = database()->prepare('UPDATE worker_applications SET status = ? WHERE id = ?');
    $statement->execute([$status, (int) $matches[1]]);
    if ($statement->rowCount() === 0) {
        $exists = database()->prepare('SELECT 1 FROM worker_applications WHERE id = ? LIMIT 1');
        $exists->execute([(int) $matches[1]]);
        if (!$exists->fetchColumn()) {
            jsonResponse(['error' => 'This application no longer exists. Refresh and try again.'], 404);
        }
    }
    jsonResponse(['ok' => true]);
}

header('Allow: GET, POST, PATCH');
jsonResponse(['error' => 'Method not allowed.'], 405);

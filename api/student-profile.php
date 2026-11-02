<?php

declare(strict_types=1);

require __DIR__ . '/portal-common.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if ($method === 'GET') {
    requireMethod('GET');
    requirePortalRole('student');
    $statement = database()->prepare(
        'SELECT student_id, first_name, last_name, student_email, student_phone,
                home_address, level, class_name, status
         FROM school_students WHERE student_id = ? AND status = \'Active\' LIMIT 1'
    );
    $statement->execute([$_SESSION['portal_student_id']]);
    $profile = $statement->fetch();
    if (!$profile) {
        jsonResponse(['error' => 'This student record is unavailable. Contact the school office.'], 404);
    }
    jsonResponse(['profile' => $profile]);
}

requireMethod('PUT');
requirePortalRole('student', true);
$data = requestData();
$email = strtolower(trim((string) ($data['email'] ?? '')));
$phone = trim((string) ($data['phone'] ?? ''));
$address = trim((string) ($data['home_address'] ?? ''));
if (!validEmail($email) || strlen($phone) > 25 || strlen($address) > 500) {
    jsonResponse(['error' => 'Enter a valid email and keep phone and address within their length limits.'], 422);
}

$pdo = database();
try {
    $pdo->beginTransaction();
    $statement = $pdo->prepare(
        'UPDATE school_students SET student_email = ?, student_phone = ?, home_address = ?
         WHERE student_id = ? AND status = \'Active\''
    );
    $statement->execute([$email, $phone, $address, $_SESSION['portal_student_id']]);
    if ($statement->rowCount() === 0) {
        $exists = $pdo->prepare('SELECT 1 FROM school_students WHERE student_id = ? AND status = \'Active\'');
        $exists->execute([$_SESSION['portal_student_id']]);
        if (!$exists->fetchColumn()) {
            $pdo->rollBack();
            jsonResponse(['error' => 'This student record is unavailable. Contact the school office.'], 404);
        }
    }
    $updateAccount = $pdo->prepare('UPDATE portal_students SET email = ? WHERE student_id = ?');
    $updateAccount->execute([$email, $_SESSION['portal_student_id']]);
    $contact = $pdo->prepare(
        'UPDATE mailing_contacts SET email = ? WHERE category = \'student\' AND source_student_id = ?'
    );
    $contact->execute([$email, $_SESSION['portal_student_id']]);
    $pdo->commit();
} catch (PDOException $error) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    if (str_starts_with((string) $error->getCode(), '23')) {
        jsonResponse(['error' => 'That email is already used by another student portal account. Contact the school office.'], 409);
    }
    error_log('Could not update student profile: ' . $error->getMessage());
    jsonResponse(['error' => 'Your profile could not be saved. Try again or contact the school office.'], 500);
}

jsonResponse(['ok' => true, 'message' => 'Your contact details were updated.']);

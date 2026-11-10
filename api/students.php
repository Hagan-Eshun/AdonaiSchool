<?php

declare(strict_types=1);

require __DIR__ . '/common.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if ($method === 'GET') {
    requireMethod('GET');
    requireAcademicAdmin();
    $statement = database()->query(
        'SELECT student_id AS id, first_name AS firstName, last_name AS lastName,
                dob, gender, level, class_name AS className, status,
                guardian_name AS guardian, guardian_email AS email,
                guardian_phone AS phone, student_email AS studentEmail,
                student_phone AS studentPhone, home_address AS homeAddress,
                student_email_consent AS studentEmailConsent,
                guardian_email_consent AS parentEmailConsent,
                created_at AS createdAt, updated_at AS updatedAt
         FROM school_students ORDER BY last_name, first_name, student_id'
    );
    $students = $statement->fetchAll();
    foreach ($students as &$record) {
        $record['studentEmailConsent'] = (bool) $record['studentEmailConsent'];
        $record['parentEmailConsent'] = (bool) $record['parentEmailConsent'];
    }
    unset($record);
    jsonResponse(['students' => $students]);
}

requireMethod('POST');
requireAcademicAdmin(true);

$data = requestData();
$student = $data['student'] ?? null;
$deletedIds = $data['deleted_ids'] ?? [];
if ($student !== null && !is_array($student) || !is_array($deletedIds) || count($deletedIds) > 100) {
    jsonResponse(['error' => 'The student contact update is invalid.'], 422);
}

$deleteIds = [];
foreach ($deletedIds as $id) {
    if (!is_string($id) || trim($id) === '' || strlen($id) > 40) {
        jsonResponse(['error' => 'A student ID to remove is invalid.'], 422);
    }
    $deleteIds[] = trim($id);
}

$studentId = null;
$contactRows = [];
if (is_array($student)) {
    if (!is_string($student['id'] ?? null) ||
        !is_string($student['firstName'] ?? null) || !is_string($student['lastName'] ?? null)) {
        jsonResponse(['error' => 'The student record is missing required fields.'], 422);
    }
    $studentId = trim($student['id']);
    $name = trim($student['firstName'] . ' ' . $student['lastName']);
    if ($studentId === '' || strlen($studentId) > 40 || strlen($name) > 120 ||
        !in_array($student['level'] ?? '', ['Early Years', 'Primary School', 'Junior High School', 'Senior High School'], true)) {
        jsonResponse(['error' => 'The student ID or name is invalid.'], 422);
    }
    $className = trim((string) ($student['className'] ?? ''));
    $classes = [
        'Early Years' => ['Nursery 1', 'Nursery 2', 'Kindergarten 1', 'Kindergarten 2'],
        'Primary School' => ['Primary 1', 'Primary 2', 'Primary 3', 'Primary 4', 'Primary 5', 'Primary 6'],
        'Junior High School' => ['JHS 1', 'JHS 2', 'JHS 3'],
        'Senior High School' => ['SHS 1', 'SHS 2', 'SHS 3'],
    ];
    if (!in_array($className, $classes[$student['level']], true)) {
        jsonResponse(['error' => 'Choose a class that belongs to the selected school level.'], 422);
    }
    $dob = trim((string) ($student['dob'] ?? ''));
    if ($dob !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $dob)) {
        jsonResponse(['error' => 'The student date of birth is invalid.'], 422);
    }
    $guardianEmail = strtolower(trim((string) ($student['email'] ?? '')));
    $studentEmail = strtolower(trim((string) ($student['studentEmail'] ?? '')));
    if ($guardianEmail !== '' && !validEmail($guardianEmail) ||
        $studentEmail !== '' && !validEmail($studentEmail) ||
        strlen((string) ($student['homeAddress'] ?? '')) > 500 ||
        strlen((string) ($student['gender'] ?? '')) > 30 ||
        strlen((string) ($student['studentPhone'] ?? '')) > 25 ||
        strlen((string) ($student['phone'] ?? '')) > 25 ||
        strlen((string) ($student['guardian'] ?? '')) > 120) {
        jsonResponse(['error' => 'A student or parent email or home address is invalid.'], 422);
    }
    if (!in_array($student['status'] ?? '', ['Active', 'Inactive'], true)) {
        jsonResponse(['error' => 'Choose a valid student status.'], 422);
    }
    if (($student['status'] ?? '') === 'Active') {
        if (($student['studentEmailConsent'] ?? false) === true &&
            validEmail($student['studentEmail'] ?? null)) {
            $contactRows[] = [$name, strtolower(trim($student['studentEmail'])), 'student', $studentId];
        }
        if (($student['parentEmailConsent'] ?? false) === true &&
            validEmail($student['email'] ?? null)) {
            $parentName = trim((string) ($student['guardian'] ?? ''));
            if ($parentName !== '') {
                $contactRows[] = [$parentName, strtolower(trim($student['email'])), 'parent', $studentId];
            }
        }
    }
}

$pdo = database();
try {
    $pdo->beginTransaction();
    $deleteStudent = $pdo->prepare('DELETE FROM school_students WHERE student_id = ?');
    foreach (array_unique($deleteIds) as $deletedId) {
        $deleteStudent->execute([$deletedId]);
    }
    $deleteContact = $pdo->prepare('DELETE FROM mailing_contacts WHERE source_student_id = ?');
    foreach (array_unique($deleteIds) as $deletedId) {
        $deleteContact->execute([$deletedId]);
    }
    if ($studentId !== null) {
        $studentAccount = $pdo->prepare('SELECT email FROM portal_students WHERE student_id = ? LIMIT 1');
        $studentAccount->execute([$studentId]);
        $portalEmail = $studentAccount->fetchColumn();
        if (is_string($portalEmail) && $portalEmail !== '') {
            $studentEmail = $portalEmail;
            $student['studentEmail'] = $portalEmail;
            $editableProfile = $pdo->prepare(
                'SELECT student_phone, home_address, student_email_consent
                 FROM school_students WHERE student_id = ? LIMIT 1'
            );
            $editableProfile->execute([$studentId]);
            $savedProfile = $editableProfile->fetch();
            if ($savedProfile) {
                $student['studentPhone'] = $savedProfile['student_phone'];
                $student['homeAddress'] = $savedProfile['home_address'];
                $student['studentEmailConsent'] = (bool) $savedProfile['student_email_consent'];
            }
            $contactRows = [];
            if (($student['status'] ?? '') === 'Active' && ($student['studentEmailConsent'] ?? false) === true) {
                $contactRows[] = [$name, strtolower(trim($studentEmail)), 'student', $studentId];
            }
        }
        $saveStudent = $pdo->prepare(
            'INSERT INTO school_students
             (student_id, first_name, last_name, student_email, student_phone, home_address, dob, gender,
              level, class_name, status, guardian_name, guardian_email, guardian_phone,
              student_email_consent, guardian_email_consent)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
              first_name = VALUES(first_name), last_name = VALUES(last_name),
              student_email = VALUES(student_email), student_phone = VALUES(student_phone),
              home_address = VALUES(home_address), dob = VALUES(dob), gender = VALUES(gender), level = VALUES(level),
              class_name = VALUES(class_name), status = VALUES(status), guardian_name = VALUES(guardian_name),
              guardian_email = VALUES(guardian_email), guardian_phone = VALUES(guardian_phone),
              student_email_consent = VALUES(student_email_consent),
              guardian_email_consent = VALUES(guardian_email_consent)'
        );
        $saveStudent->execute([
            $studentId,
            trim($student['firstName']),
            trim($student['lastName']),
            $studentEmail !== '' ? $studentEmail : null,
            trim((string) ($student['studentPhone'] ?? '')) ?: null,
            trim((string) ($student['homeAddress'] ?? '')) ?: null,
            $dob !== '' ? $dob : null,
            trim((string) ($student['gender'] ?? '')) ?: null,
            trim((string) ($student['level'] ?? '')),
            $className,
            $student['status'],
            trim((string) ($student['guardian'] ?? '')),
            $guardianEmail !== '' ? $guardianEmail : null,
            trim((string) ($student['phone'] ?? '')) ?: null,
            ($student['studentEmailConsent'] ?? false) === true ? 1 : 0,
            ($student['parentEmailConsent'] ?? false) === true ? 1 : 0,
        ]);
        $removeLinks = $pdo->prepare('DELETE FROM parent_student_links WHERE student_id = ?');
        $removeLinks->execute([$studentId]);
        if ($guardianEmail !== '') {
            $linkParent = $pdo->prepare(
                'INSERT IGNORE INTO parent_student_links (parent_id, student_id)
                 SELECT id, ? FROM portal_parents WHERE email = ?'
            );
            $linkParent->execute([$studentId, $guardianEmail]);
        }
        $deleteContact->execute([$studentId]);
    }
    $insert = $pdo->prepare(
        'INSERT INTO mailing_contacts (name, email, category, consent, source_student_id)
         VALUES (?, ?, ?, 1, ?)
         ON DUPLICATE KEY UPDATE name = VALUES(name), email = VALUES(email), consent = 1'
    );
    foreach ($contactRows as [$name, $email, $category, $sourceId]) {
        $insert->execute([$name, $email, $category, $sourceId]);
    }
    $pdo->commit();
} catch (Throwable $error) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('Could not synchronize student mailing contacts: ' . $error->getMessage());
    jsonResponse(['error' => 'Student and parent mailing contacts could not be synchronized.'], 500);
}

jsonResponse(['ok' => true, 'synced' => count($contactRows), 'student_id' => $studentId]);

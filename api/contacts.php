<?php

declare(strict_types=1);

require __DIR__ . '/common.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if ($method === 'GET') {
    requireAcademicAdmin();
    $contacts = database()->query(
        'SELECT id, name, email, category, consent, source_student_id, created_at FROM mailing_contacts ORDER BY category, name, id'
    )->fetchAll();
    jsonResponse(['contacts' => $contacts]);
}

if (!in_array($method, ['POST', 'PUT', 'DELETE'], true)) {
    header('Allow: GET, POST, PUT, DELETE');
    jsonResponse(['error' => 'Method not allowed.'], 405);
}
requireAcademicAdmin(true);
$pdo = database();

if ($method === 'DELETE') {
    $id = filter_var($_GET['id'] ?? null, FILTER_VALIDATE_INT);
    if (!$id) {
        jsonResponse(['error' => 'A valid contact ID is required.'], 422);
    }
    $managed = $pdo->prepare('SELECT source_student_id FROM mailing_contacts WHERE id = ?');
    $managed->execute([$id]);
    $sourceStudentId = $managed->fetchColumn();
    if ($sourceStudentId === false) {
        jsonResponse(['error' => 'The contact was not found.'], 404);
    }
    if ($sourceStudentId !== null) {
        jsonResponse(['error' => 'Update student or parent email details from the student record.'], 409);
    }
    $statement = $pdo->prepare('DELETE FROM mailing_contacts WHERE id = ?');
    $statement->execute([$id]);
    jsonResponse(['ok' => true]);
}

$data = requestData();
$name = trim((string) ($data['name'] ?? ''));
$email = strtolower(trim((string) ($data['email'] ?? '')));
$category = (string) ($data['category'] ?? '');
$consent = ($data['consent'] ?? false) === true;
$categories = ['student', 'teacher', 'non_teaching', 'parent'];
if ($name === '' || strlen($name) > 120 || !validEmail($email) ||
    !in_array($category, $categories, true) || !$consent) {
    jsonResponse(['error' => 'Enter a name, valid email, audience, and confirm permission to receive school messages.'], 422);
}

try {
    if ($method === 'POST') {
        $duplicate = $pdo->prepare('SELECT 1 FROM mailing_contacts WHERE category = ? AND email = ? AND source_student_id IS NULL LIMIT 1');
        $duplicate->execute([$category, $email]);
        if ($duplicate->fetchColumn()) {
            jsonResponse(['error' => 'That email is already registered for this audience.'], 409);
        }
        $statement = $pdo->prepare(
            'INSERT INTO mailing_contacts (name, email, category, consent) VALUES (?, ?, ?, 1)'
        );
        $statement->execute([$name, $email, $category]);
        jsonResponse(['ok' => true, 'id' => (int) $pdo->lastInsertId()], 201);
    }

    $id = filter_var($data['id'] ?? null, FILTER_VALIDATE_INT);
    if (!$id) {
        jsonResponse(['error' => 'A valid contact ID is required.'], 422);
    }
    $managed = $pdo->prepare('SELECT source_student_id FROM mailing_contacts WHERE id = ?');
    $managed->execute([$id]);
    $sourceStudentId = $managed->fetchColumn();
    if ($sourceStudentId === false) {
        jsonResponse(['error' => 'The contact was not found.'], 404);
    }
    if ($sourceStudentId !== null) {
        jsonResponse(['error' => 'Update student or parent email details from the student record.'], 409);
    }
    $duplicate = $pdo->prepare('SELECT 1 FROM mailing_contacts WHERE category = ? AND email = ? AND source_student_id IS NULL AND id <> ? LIMIT 1');
    $duplicate->execute([$category, $email, $id]);
    if ($duplicate->fetchColumn()) {
        jsonResponse(['error' => 'That email is already registered for this audience.'], 409);
    }
    $statement = $pdo->prepare(
        'UPDATE mailing_contacts SET name = ?, email = ?, category = ?, consent = 1 WHERE id = ?'
    );
    $statement->execute([$name, $email, $category, $id]);
    if ($statement->rowCount() === 0) {
        $exists = $pdo->prepare('SELECT 1 FROM mailing_contacts WHERE id = ?');
        $exists->execute([$id]);
        if (!$exists->fetchColumn()) {
            jsonResponse(['error' => 'The contact was not found.'], 404);
        }
    }
    jsonResponse(['ok' => true]);
} catch (PDOException $error) {
    error_log('Could not save mailing contact: ' . $error->getMessage());
    jsonResponse(['error' => 'The contact could not be saved.'], 500);
}

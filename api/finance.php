<?php

declare(strict_types=1);

require __DIR__ . '/common.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if ($method === 'GET') {
    requireAdminRole(['finance_admin', 'super_admin']);
    try {
        $pdo = database();
        $totals = $pdo->query(
            'SELECT
               COALESCE(SUM(CASE WHEN record_type = \'fee\' THEN amount ELSE 0 END), 0) AS fees,
               COALESCE(SUM(CASE WHEN record_type = \'payment\' THEN amount ELSE 0 END), 0) AS payments,
               COALESCE(SUM(CASE WHEN record_type = \'income\' THEN amount ELSE 0 END), 0) AS income,
               COALESCE(SUM(CASE WHEN record_type = \'expense\' THEN amount ELSE 0 END), 0) AS expenses,
               CAST(COALESCE(SUM(CASE WHEN record_type = \'fee\' THEN amount WHEN record_type = \'payment\' THEN -amount ELSE 0 END), 0) AS DECIMAL(20,2)) AS balance
             FROM school_finance_records'
        )->fetch();
        $records = $pdo->query(
            'SELECT f.id, f.record_type, f.student_id, f.description, f.amount, f.record_date,
                    s.first_name, s.last_name, a.email AS entered_by
             FROM school_finance_records f
             LEFT JOIN school_students s ON s.student_id = f.student_id
             JOIN mailing_admins a ON a.id = f.admin_id
             ORDER BY f.record_date DESC, f.id DESC LIMIT 500'
        )->fetchAll();
        $students = $pdo->query(
            'SELECT student_id, first_name, last_name FROM school_students
             WHERE status = \'Active\' ORDER BY first_name, last_name, student_id'
        )->fetchAll();
    } catch (PDOException $error) {
        error_log('Could not load school finance dashboard: ' . $error->getMessage());
        jsonResponse(['error' => 'The finance dashboard could not be loaded. Check the database schema and try again.'], 503);
    }
    jsonResponse([
        'totals' => [
            'fees' => (string) $totals['fees'],
            'payments' => (string) $totals['payments'],
            'balance' => (string) $totals['balance'],
            'income' => (string) $totals['income'],
            'expenses' => (string) $totals['expenses'],
        ],
        'records' => $records,
        'students' => $students,
    ]);
}

if ($method !== 'POST') {
    header('Allow: GET, POST');
    jsonResponse(['error' => 'Method not allowed.'], 405);
}
requireAdminRole(['finance_admin', 'super_admin'], true);

$data = requestData();
$type = $data['record_type'] ?? '';
$studentId = $data['student_id'] ?? '';
$description = $data['description'] ?? '';
$amount = $data['amount'] ?? '';
$recordDate = $data['record_date'] ?? '';
$types = ['fee', 'payment', 'income', 'expense'];
if (!is_string($type) || !in_array($type, $types, true) ||
    !is_string($studentId) || !is_string($description) ||
    !is_string($recordDate) || (!is_string($amount) && !is_int($amount) && !is_float($amount))) {
    jsonResponse(['error' => 'Enter valid financial record details.'], 422);
}
$studentId = trim($studentId);
$description = trim($description);
$amount = trim((string) $amount);
$recordDate = trim($recordDate);
if (
    $description === '' || strlen($description) > 500 ||
    !preg_match('/^\d{1,10}(?:\.\d{1,2})?$/', $amount) || (float) $amount <= 0 ||
    !preg_match('/^\d{4}-\d{2}-\d{2}$/', $recordDate) ||
    !checkdate((int) substr($recordDate, 5, 2), (int) substr($recordDate, 8, 2), (int) substr($recordDate, 0, 4))) {
    jsonResponse(['error' => 'Enter a valid record type, description, positive amount, and date.'], 422);
}
if (in_array($type, ['fee', 'payment'], true) && ($studentId === '' || strlen($studentId) > 40)) {
    jsonResponse(['error' => 'Select the student for this fee or payment.'], 422);
}
if (!in_array($type, ['fee', 'payment'], true)) {
    $studentId = '';
}

$pdo = database();
if ($studentId !== '') {
    $student = $pdo->prepare('SELECT 1 FROM school_students WHERE student_id = ? LIMIT 1');
    $student->execute([$studentId]);
    if (!$student->fetchColumn()) {
        jsonResponse(['error' => 'The selected student record was not found.'], 404);
    }
}

try {
    $insert = $pdo->prepare(
        'INSERT INTO school_finance_records
         (record_type, student_id, description, amount, record_date, admin_id)
         VALUES (?, ?, ?, ?, ?, ?)'
    );
    $insert->execute([
        $type,
        $studentId !== '' ? $studentId : null,
        $description,
        $amount,
        $recordDate,
        (int) $_SESSION['mail_admin_id'],
    ]);
    jsonResponse(['ok' => true, 'id' => (int) $pdo->lastInsertId()], 201);
} catch (PDOException $error) {
    error_log('Could not save school finance record: ' . $error->getMessage());
    jsonResponse(['error' => 'The financial record could not be saved.'], 500);
}

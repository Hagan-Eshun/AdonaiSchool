<?php

declare(strict_types=1);

require __DIR__ . '/portal-common.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if (!in_array($method, ['GET', 'POST'], true)) {
    header('Allow: GET, POST');
    jsonResponse(['error' => 'Method not allowed.'], 405);
}
requirePortalRole('teacher', $method === 'POST');

$pdo = database();
$teacherId = (int) $_SESSION['portal_teacher_id'];
$teacherStatement = $pdo->prepare('SELECT name FROM portal_teachers WHERE id = ?');
$teacherStatement->execute([$teacherId]);
$teacherName = $teacherStatement->fetchColumn();

$classes = $pdo->prepare(
    'SELECT level, class_name FROM teacher_class_assignments
     WHERE teacher_id = ? ORDER BY level, class_name'
);
$classes->execute([$teacherId]);
$assignedClasses = $classes->fetchAll();

function teacherHasClass(PDO $pdo, int $teacherId, string $level, string $className): bool
{
    $statement = $pdo->prepare(
        'SELECT 1 FROM teacher_class_assignments
         WHERE teacher_id = ? AND level = ? AND class_name = ? LIMIT 1'
    );
    $statement->execute([$teacherId, $level, $className]);
    return (bool) $statement->fetchColumn();
}

if ($method === 'GET') {
    $level = trim((string) ($_GET['level'] ?? ''));
    $className = trim((string) ($_GET['class_name'] ?? ''));
    if ($level === '' || $className === '') {
        jsonResponse(['classes' => $assignedClasses, 'teacher' => ['name' => $teacherName]]);
    }
    if (!teacherHasClass($pdo, $teacherId, $level, $className)) {
        jsonResponse(['error' => 'You are not assigned to this class.'], 403);
    }

    $students = $pdo->prepare(
        'SELECT student_id, first_name, last_name, status
         FROM school_students WHERE level = ? AND class_name = ?
         ORDER BY first_name, last_name, student_id'
    );
    $students->execute([$level, $className]);
    $subjects = $pdo->prepare(
        'SELECT id, subject_name FROM grade_subjects
         WHERE level = ? AND class_name = ? ORDER BY subject_name'
    );
    $subjects->execute([$level, $className]);
    $terms = $pdo->prepare(
        'SELECT id, academic_year, term_name FROM grade_terms
         WHERE level = ? AND class_name = ?
         ORDER BY academic_year DESC, created_at DESC, term_name'
    );
    $terms->execute([$level, $className]);

    $termId = filter_var($_GET['term_id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    $results = [];
    if ($termId !== false && $termId !== null) {
        $term = $pdo->prepare(
            'SELECT 1 FROM grade_terms
             WHERE id = ? AND level = ? AND class_name = ? LIMIT 1'
        );
        $term->execute([$termId, $level, $className]);
        if (!$term->fetchColumn()) {
            jsonResponse(['error' => 'Choose a term created for this class.'], 422);
        }
        $savedResults = $pdo->prepare(
            'SELECT r.student_id, r.subject_id, r.score
             FROM grade_results r
             JOIN school_students s ON s.student_id = r.student_id
               AND s.level = ? AND s.class_name = ?
             JOIN grade_subjects sub ON sub.id = r.subject_id
               AND sub.level = ? AND sub.class_name = ?
             WHERE r.term_id = ? ORDER BY r.student_id, r.subject_id'
        );
        $savedResults->execute([$level, $className, $level, $className, $termId]);
        foreach ($savedResults->fetchAll() as $result) {
            $results[] = [
                'student_id' => $result['student_id'],
                'subject_id' => (int) $result['subject_id'],
                'score' => (float) $result['score'],
            ];
        }
    }
    jsonResponse([
        'classes' => $assignedClasses,
        'teacher' => ['name' => $teacherName],
        'students' => $students->fetchAll(),
        'subjects' => array_map(
            static fn (array $subject): array => ['id' => (int) $subject['id'], 'subject_name' => $subject['subject_name']],
            $subjects->fetchAll()
        ),
        'terms' => array_map(
            static fn (array $term): array => [
                'id' => (int) $term['id'],
                'academic_year' => $term['academic_year'],
                'term_name' => $term['term_name'],
            ],
            $terms->fetchAll()
        ),
        'results' => $results,
    ]);
}

$data = requestData();
$action = $data['action'] ?? '';
$levelValue = $data['level'] ?? null;
$classNameValue = $data['class_name'] ?? null;
if (!is_string($action) || !is_string($levelValue) || !is_string($classNameValue)) {
    jsonResponse(['error' => 'Choose a class assigned to your teacher account.'], 422);
}
$level = trim($levelValue);
$className = trim($classNameValue);
if ($level === '' || $className === '' ||
    !teacherHasClass($pdo, $teacherId, $level, $className)) {
    jsonResponse(['error' => 'Choose a class assigned to your teacher account.'], 403);
}

if ($action === 'add_subject') {
    if (!is_string($data['subject_name'] ?? null)) {
        jsonResponse(['error' => 'Enter a subject name.'], 422);
    }
    $subjectName = trim($data['subject_name']);
    if ($subjectName === '' || strlen($subjectName) > 100) {
        jsonResponse(['error' => 'Enter a subject name of up to 100 characters.'], 422);
    }
    try {
        $insert = $pdo->prepare(
            'INSERT INTO grade_subjects (level, class_name, subject_name, created_by) VALUES (?, ?, ?, ?)'
        );
        $insert->execute([$level, $className, $subjectName, $teacherId]);
    } catch (PDOException $error) {
        if (str_starts_with((string) $error->getCode(), '23')) {
            jsonResponse(['error' => 'This subject already exists for the selected class.'], 409);
        }
        error_log('Could not add teacher class subject: ' . $error->getMessage());
        jsonResponse(['error' => 'The subject could not be added. Try again or contact the school administrator.'], 500);
    }
    jsonResponse(['ok' => true]);
}

if ($action === 'add_term') {
    if (!is_string($data['academic_year'] ?? null) || !is_string($data['term_name'] ?? null)) {
        jsonResponse(['error' => 'Enter an academic year and term or semester name.'], 422);
    }
    $academicYear = trim($data['academic_year']);
    $termName = trim($data['term_name']);
    if ($academicYear === '' || strlen($academicYear) > 20 || $termName === '' || strlen($termName) > 40) {
        jsonResponse(['error' => 'Enter an academic year of up to 20 characters and a term or semester name of up to 40 characters.'], 422);
    }
    try {
        $insert = $pdo->prepare(
            'INSERT INTO grade_terms (level, class_name, academic_year, term_name, created_by)
             VALUES (?, ?, ?, ?, ?)'
        );
        $insert->execute([$level, $className, $academicYear, $termName, $teacherId]);
    } catch (PDOException $error) {
        if (str_starts_with((string) $error->getCode(), '23')) {
            jsonResponse(['error' => 'This term already exists for that class and academic year.'], 409);
        }
        error_log('Could not add teacher class term: ' . $error->getMessage());
        jsonResponse(['error' => 'The term could not be added. Try again or contact the school administrator.'], 500);
    }
    jsonResponse(['ok' => true]);
}

if ($action === 'save_results') {
    $termId = filter_var($data['term_id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    $records = $data['records'] ?? null;
    if ($termId === false || $termId === null || !is_array($records) || count($records) > 1000) {
        jsonResponse(['error' => 'Choose a term and provide no more than 1,000 student results at a time.'], 422);
    }
    $term = $pdo->prepare('SELECT 1 FROM grade_terms WHERE id = ? AND level = ? AND class_name = ?');
    $term->execute([$termId, $level, $className]);
    if (!$term->fetchColumn()) {
        jsonResponse(['error' => 'Choose a term created for this class.'], 422);
    }
    $studentIds = $pdo->prepare('SELECT student_id FROM school_students WHERE level = ? AND class_name = ?');
    $studentIds->execute([$level, $className]);
    $validStudents = array_fill_keys($studentIds->fetchAll(PDO::FETCH_COLUMN), true);
    $subjectIds = $pdo->prepare('SELECT id FROM grade_subjects WHERE level = ? AND class_name = ?');
    $subjectIds->execute([$level, $className]);
    $validSubjects = array_fill_keys(array_map('intval', $subjectIds->fetchAll(PDO::FETCH_COLUMN)), true);

    $validated = [];
    foreach ($records as $record) {
        if (!is_array($record) || !is_string($record['student_id'] ?? null)) {
            jsonResponse(['error' => 'A student result row is invalid. Refresh and try again.'], 422);
        }
        $recordStudentId = $record['student_id'];
        $subjectId = filter_var($record['subject_id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        $score = $record['score'] ?? null;
        if (!isset($validStudents[$recordStudentId]) || $subjectId === false || $subjectId === null ||
            !isset($validSubjects[$subjectId]) ||
            $score !== null && (!is_numeric($score) || !is_finite((float) $score) || (float) $score < 0 || (float) $score > 100)) {
            jsonResponse(['error' => 'A result must belong to a student, subject, and term in your assigned class. Scores must be between 0 and 100.'], 422);
        }
        $validated[] = [$recordStudentId, $subjectId, $score === null ? null : round((float) $score, 2)];
    }

    try {
        $pdo->beginTransaction();
        $save = $pdo->prepare(
            'INSERT INTO grade_results (term_id, subject_id, student_id, score, updated_by)
             VALUES (?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE score = VALUES(score), updated_by = VALUES(updated_by), updated_at = CURRENT_TIMESTAMP'
        );
        $remove = $pdo->prepare(
            'DELETE FROM grade_results WHERE term_id = ? AND subject_id = ? AND student_id = ?'
        );
        foreach ($validated as [$recordStudentId, $subjectId, $score]) {
            if ($score === null) {
                $remove->execute([$termId, $subjectId, $recordStudentId]);
            } else {
                $save->execute([$termId, $subjectId, $recordStudentId, $score, $teacherId]);
            }
        }
        $pdo->commit();
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log('Could not save teacher class results: ' . $error->getMessage());
        jsonResponse(['error' => 'The class results could not be saved. Try again or contact the school administrator.'], 500);
    }
    $savedCount = count(array_filter($validated, static fn (array $record): bool => $record[2] !== null));
    $removedCount = count($validated) - $savedCount;
    jsonResponse(['ok' => true, 'saved' => $savedCount, 'removed' => $removedCount]);
}

jsonResponse(['error' => 'Unsupported teacher workspace action.'], 400);

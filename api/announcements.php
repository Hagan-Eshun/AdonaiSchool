<?php

declare(strict_types=1);

require __DIR__ . '/common.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';
$categories = ['School update', 'Admissions', 'Events', 'Important notice'];

function announcementRows(PDO $pdo): array
{
    $rows = $pdo->query(
        'SELECT id, title, category, body, created_at, updated_at
         FROM public_announcements
         ORDER BY updated_at DESC, id DESC'
    )->fetchAll();

    return array_map(static function (array $row): array {
        return [
            'id' => (string) $row['id'],
            'title' => $row['title'],
            'category' => $row['category'],
            'body' => $row['body'],
            'createdAt' => str_replace(' ', 'T', (string) $row['created_at']) . 'Z',
            'updatedAt' => str_replace(' ', 'T', (string) $row['updated_at']) . 'Z',
        ];
    }, $rows);
}

if ($method === 'GET') {
    try {
        jsonResponse(['announcements' => announcementRows(database())]);
    } catch (Throwable $error) {
        error_log('Could not load public announcements: ' . $error->getMessage());
        jsonResponse(['error' => 'News and notices could not be loaded.'], 503);
    }
}

if (!in_array($method, ['POST', 'PUT', 'DELETE'], true)) {
    header('Allow: GET, POST, PUT, DELETE');
    jsonResponse(['error' => 'Method not allowed.'], 405);
}
requireAdmin(true);
$pdo = database();

if ($method === 'DELETE') {
    $id = filter_var($_GET['id'] ?? null, FILTER_VALIDATE_INT);
    if (!$id) {
        jsonResponse(['error' => 'A valid announcement ID is required.'], 422);
    }
    try {
        $statement = $pdo->prepare('DELETE FROM public_announcements WHERE id = ?');
        $statement->execute([$id]);
        if ($statement->rowCount() === 0) {
            jsonResponse(['error' => 'The announcement was not found.'], 404);
        }
    } catch (PDOException $error) {
        error_log('Could not delete public announcement: ' . $error->getMessage());
        jsonResponse(['error' => 'The announcement could not be deleted.'], 500);
    }
    jsonResponse(['ok' => true]);
}

$data = requestData();
$title = trim((string) ($data['title'] ?? ''));
$category = (string) ($data['category'] ?? '');
$body = trim((string) ($data['body'] ?? ''));
if ($title === '' || strlen($title) > 90 || !in_array($category, $categories, true) ||
    $body === '' || strlen($body) > 600) {
    jsonResponse(['error' => 'Enter a title, supported category, and message of up to 600 characters.'], 422);
}

try {
    if ($method === 'POST') {
        $statement = $pdo->prepare(
            'INSERT INTO public_announcements (title, category, body) VALUES (?, ?, ?)'
        );
        $statement->execute([$title, $category, $body]);
        jsonResponse(['ok' => true, 'id' => (int) $pdo->lastInsertId()], 201);
    }

    $id = filter_var($data['id'] ?? null, FILTER_VALIDATE_INT);
    if (!$id) {
        jsonResponse(['error' => 'A valid announcement ID is required.'], 422);
    }
    $statement = $pdo->prepare(
        'UPDATE public_announcements
         SET title = ?, category = ?, body = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?'
    );
    $statement->execute([$title, $category, $body, $id]);
    if ($statement->rowCount() === 0) {
        $exists = $pdo->prepare('SELECT 1 FROM public_announcements WHERE id = ?');
        $exists->execute([$id]);
        if (!$exists->fetchColumn()) {
            jsonResponse(['error' => 'The announcement was not found.'], 404);
        }
    }
    jsonResponse(['ok' => true]);
} catch (PDOException $error) {
    error_log('Could not save public announcement: ' . $error->getMessage());
    jsonResponse(['error' => 'The announcement could not be saved.'], 500);
}

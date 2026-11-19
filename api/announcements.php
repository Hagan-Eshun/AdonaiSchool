<?php

declare(strict_types=1);

require __DIR__ . '/common.php';

$requestMethod = $_SERVER['REQUEST_METHOD'] ?? '';
$contentType = strtolower((string) ($_SERVER['CONTENT_TYPE'] ?? ''));
$isMultipart = str_starts_with($contentType, 'multipart/form-data');
$method = $requestMethod;
if ($requestMethod === 'POST' && $isMultipart && ($_POST['_method'] ?? '') === 'PUT') {
    $method = 'PUT';
}
$categories = ['School update', 'Admissions', 'Events', 'Important notice'];
$allowedMedia = [
    'image/jpeg' => ['extension' => 'jpg', 'kind' => 'image'],
    'image/png' => ['extension' => 'png', 'kind' => 'image'],
    'image/gif' => ['extension' => 'gif', 'kind' => 'image'],
    'image/webp' => ['extension' => 'webp', 'kind' => 'image'],
    'video/mp4' => ['extension' => 'mp4', 'kind' => 'video'],
    'video/webm' => ['extension' => 'webm', 'kind' => 'video'],
    'video/quicktime' => ['extension' => 'mov', 'kind' => 'video'],
];
$maxMediaCount = 4;
$maxMediaFileSize = 25 * 1024 * 1024;
$maxMediaTotalSize = 100 * 1024 * 1024;

function announcementMedia(?string $encoded): array
{
    if ($encoded === null || $encoded === '') {
        return [];
    }

    $media = json_decode($encoded, true);
    if (!is_array($media)) {
        throw new UnexpectedValueException('Stored announcement media is invalid.');
    }

    $items = [];
    foreach ($media as $item) {
        if (!is_array($item) || !isset($item['url'], $item['mimeType']) ||
            !is_string($item['url']) || !is_string($item['mimeType']) ||
            !in_array($item['mimeType'], [
                'image/jpeg', 'image/png', 'image/gif', 'image/webp',
                'video/mp4', 'video/webm', 'video/quicktime',
            ], true) ||
            !preg_match('~^uploads/news/[a-f0-9]{32}\.(?:jpg|png|gif|webp|mp4|webm|mov)$~D', $item['url'])) {
            throw new UnexpectedValueException('Stored announcement media is invalid.');
        }
        $kind = str_starts_with($item['mimeType'], 'image/') ? 'image' : 'video';
        $items[] = ['url' => $item['url'], 'mimeType' => $item['mimeType'], 'kind' => $kind];
    }

    return $items;
}

function announcementRows(PDO $pdo): array
{
    $rows = $pdo->query(
        'SELECT id, title, category, body, media_json, created_at, updated_at
         FROM public_announcements
         ORDER BY updated_at DESC, id DESC'
    )->fetchAll();

    return array_map(static function (array $row): array {
        return [
            'id' => (string) $row['id'],
            'title' => $row['title'],
            'category' => $row['category'],
            'body' => $row['body'],
            'media' => announcementMedia($row['media_json'] === null ? null : (string) $row['media_json']),
            'createdAt' => str_replace(' ', 'T', (string) $row['created_at']) . 'Z',
            'updatedAt' => str_replace(' ', 'T', (string) $row['updated_at']) . 'Z',
        ];
    }, $rows);
}

function announcementMediaPath(string $url): ?string
{
    if (!preg_match('~^uploads/news/[a-f0-9]{32}\.(?:jpg|png|gif|webp|mp4|webm|mov)$~D', $url)) {
        return null;
    }
    return __DIR__ . '/../' . $url;
}

function removeAnnouncementMedia(array $media): void
{
    foreach ($media as $item) {
        $path = announcementMediaPath((string) ($item['url'] ?? ''));
        if ($path !== null && is_file($path) && !unlink($path)) {
            error_log('Could not remove announcement media file: ' . $path);
        }
    }
}

function announcementMediaSize(array $media): int
{
    $totalSize = 0;
    foreach ($media as $item) {
        $path = announcementMediaPath((string) $item['url']);
        $size = $path === null ? false : filesize($path);
        if ($size === false) {
            throw new RuntimeException('An existing photo or video could not be read.');
        }
        $totalSize += $size;
    }
    return $totalSize;
}

function announcementUploads(array $allowedMedia, int $maxMediaCount, int $maxMediaFileSize, int $maxMediaTotalSize): array
{
    if (!isset($_FILES['media'])) {
        return [];
    }

    $files = $_FILES['media'];
    if (!is_array($files['name'] ?? null)) {
        jsonResponse(['error' => 'The uploaded media could not be read.'], 400);
    }

    $selected = [];
    $totalSize = 0;
    foreach ($files['name'] as $index => $name) {
        $error = $files['error'][$index] ?? UPLOAD_ERR_NO_FILE;
        if ($error === UPLOAD_ERR_NO_FILE) {
            continue;
        }
        if ($error !== UPLOAD_ERR_OK) {
            $message = match ($error) {
                UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE => 'A file is larger than the server allows.',
                UPLOAD_ERR_PARTIAL => 'A file upload was interrupted. Try again.',
                UPLOAD_ERR_NO_TMP_DIR, UPLOAD_ERR_CANT_WRITE => 'The server could not store an uploaded file.',
                default => 'A file could not be uploaded.',
            };
            jsonResponse(['error' => $message], $error === UPLOAD_ERR_INI_SIZE || $error === UPLOAD_ERR_FORM_SIZE ? 413 : 400);
        }

        $size = (int) ($files['size'][$index] ?? 0);
        $temporaryPath = (string) ($files['tmp_name'][$index] ?? '');
        if ($size < 1 || $size > $maxMediaFileSize) {
            jsonResponse(['error' => 'Each photo or video must be no larger than 25 MB.'], 422);
        }
        if (!is_uploaded_file($temporaryPath)) {
            jsonResponse(['error' => 'An uploaded file could not be verified.'], 400);
        }
        $totalSize += $size;
        $selected[] = ['tmpName' => $temporaryPath, 'size' => $size];
    }

    if (count($selected) > $maxMediaCount) {
        jsonResponse(['error' => 'A post can include up to four photos or videos.'], 422);
    }
    if ($totalSize > $maxMediaTotalSize) {
        jsonResponse(['error' => 'The combined photo and video size must be no larger than 100 MB.'], 422);
    }
    if ($selected === []) {
        return [];
    }

    $fileInfo = new finfo(FILEINFO_MIME_TYPE);
    $validated = [];
    foreach ($selected as $file) {
        $mimeType = $fileInfo->file($file['tmpName']);
        if (!is_string($mimeType) || !isset($allowedMedia[$mimeType])) {
            jsonResponse(['error' => 'Use JPG, PNG, GIF or WebP photos, or MP4, WebM or MOV videos.'], 422);
        }
        $validated[] = [
            'tmpName' => $file['tmpName'],
            'mimeType' => $mimeType,
            'extension' => $allowedMedia[$mimeType]['extension'],
            'kind' => $allowedMedia[$mimeType]['kind'],
        ];
    }

    $directory = __DIR__ . '/../uploads/news';
    if (!is_dir($directory) && !mkdir($directory, 0755, true) && !is_dir($directory)) {
        throw new RuntimeException('The media upload directory could not be created.');
    }

    $saved = [];
    try {
        foreach ($validated as $file) {
            $filename = bin2hex(random_bytes(16)) . '.' . $file['extension'];
            $path = $directory . '/' . $filename;
            if (!move_uploaded_file($file['tmpName'], $path)) {
                throw new RuntimeException('An uploaded file could not be saved.');
            }
            $saved[] = [
                'url' => 'uploads/news/' . $filename,
                'mimeType' => $file['mimeType'],
                'kind' => $file['kind'],
            ];
        }
    } catch (Throwable $error) {
        removeAnnouncementMedia($saved);
        throw $error;
    }

    return $saved;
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
requireAcademicAdmin(true);
$pdo = database();

if ($method === 'DELETE') {
    $id = filter_var($_GET['id'] ?? null, FILTER_VALIDATE_INT);
    if (!$id) {
        jsonResponse(['error' => 'A valid announcement ID is required.'], 422);
    }
    try {
        $find = $pdo->prepare('SELECT media_json FROM public_announcements WHERE id = ?');
        $find->execute([$id]);
        $encodedMedia = $find->fetchColumn();
        if ($encodedMedia === false) {
            jsonResponse(['error' => 'The announcement was not found.'], 404);
        }
        $media = announcementMedia($encodedMedia === null ? null : (string) $encodedMedia);
        $statement = $pdo->prepare('DELETE FROM public_announcements WHERE id = ?');
        $statement->execute([$id]);
    } catch (PDOException $error) {
        error_log('Could not delete public announcement: ' . $error->getMessage());
        jsonResponse(['error' => 'The announcement could not be deleted.'], 500);
    } catch (UnexpectedValueException $error) {
        error_log('Could not delete announcement with invalid media: ' . $error->getMessage());
        jsonResponse(['error' => 'The announcement has invalid media data and could not be deleted.'], 500);
    }
    removeAnnouncementMedia($media);
    jsonResponse(['ok' => true]);
}

if ($isMultipart) {
    $data = $_POST;
    if (empty($data) && empty($_FILES) && (int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 0) {
        jsonResponse(['error' => 'The upload exceeds the server request-size limit.'], 413);
    }
} else {
    $data = requestData();
}
$title = trim((string) ($data['title'] ?? ''));
$category = (string) ($data['category'] ?? '');
$body = trim((string) ($data['body'] ?? ''));
if ($title === '' || strlen($title) > 90 || !in_array($category, $categories, true) ||
    $body === '' || strlen($body) > 600) {
    jsonResponse(['error' => 'Enter a title, supported category, and caption or message of up to 600 characters.'], 422);
}

$id = null;
$oldMedia = [];
if ($method === 'PUT') {
    $id = filter_var($data['id'] ?? null, FILTER_VALIDATE_INT);
    if (!$id) {
        jsonResponse(['error' => 'A valid announcement ID is required.'], 422);
    }
    try {
        $find = $pdo->prepare('SELECT media_json FROM public_announcements WHERE id = ?');
        $find->execute([$id]);
        $encodedMedia = $find->fetchColumn();
        if ($encodedMedia === false) {
            jsonResponse(['error' => 'The announcement was not found.'], 404);
        }
        $oldMedia = announcementMedia($encodedMedia === null ? null : (string) $encodedMedia);
    } catch (PDOException $error) {
        error_log('Could not load announcement media for editing: ' . $error->getMessage());
        jsonResponse(['error' => 'The announcement could not be updated.'], 500);
    } catch (UnexpectedValueException $error) {
        error_log('Could not edit announcement with invalid media: ' . $error->getMessage());
        jsonResponse(['error' => 'The announcement has invalid media data and could not be updated.'], 500);
    }
}

$keepMedia = $oldMedia;
if ($method === 'PUT' && array_key_exists('keepMedia', $data)) {
    $requestedMedia = json_decode((string) $data['keepMedia'], true);
    if (!is_array($requestedMedia)) {
        jsonResponse(['error' => 'The selected existing media could not be read.'], 422);
    }
    $requestedUrls = [];
    foreach ($requestedMedia as $url) {
        if (!is_string($url)) {
            jsonResponse(['error' => 'The selected existing media could not be read.'], 422);
        }
        $requestedUrls[] = $url;
    }
    $keepMedia = array_values(array_filter(
        $oldMedia,
        static fn (array $item): bool => in_array($item['url'], $requestedUrls, true)
    ));
}

try {
    $newMedia = announcementUploads($allowedMedia, $maxMediaCount, $maxMediaFileSize, $maxMediaTotalSize);
    $media = array_merge($keepMedia, $newMedia);
    if (count($media) > $maxMediaCount) {
        removeAnnouncementMedia($newMedia);
        jsonResponse(['error' => 'A post can include up to four photos or videos. Remove an existing file before adding another.'], 422);
    }
    if (announcementMediaSize($media) > $maxMediaTotalSize) {
        removeAnnouncementMedia($newMedia);
        jsonResponse(['error' => 'The combined photo and video size must be no larger than 100 MB. Remove an existing file before adding another.'], 422);
    }
    $encodedMedia = json_encode($media, JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);

    if ($method === 'POST') {
        $statement = $pdo->prepare(
            'INSERT INTO public_announcements (title, category, body, media_json) VALUES (?, ?, ?, ?)'
        );
        $statement->execute([$title, $category, $body, $encodedMedia]);
        jsonResponse(['ok' => true, 'id' => (int) $pdo->lastInsertId()], 201);
    }

    $statement = $pdo->prepare(
        'UPDATE public_announcements
         SET title = ?, category = ?, body = ?, media_json = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?'
    );
    $statement->execute([$title, $category, $body, $encodedMedia, $id]);
    if ($statement->rowCount() === 0) {
        $exists = $pdo->prepare('SELECT 1 FROM public_announcements WHERE id = ?');
        $exists->execute([$id]);
        if (!$exists->fetchColumn()) {
            removeAnnouncementMedia($newMedia);
            jsonResponse(['error' => 'The announcement was not found.'], 404);
        }
    }
    removeAnnouncementMedia(array_values(array_filter(
        $oldMedia,
        static fn (array $item): bool => !in_array($item['url'], array_column($media, 'url'), true)
    )));
    jsonResponse(['ok' => true]);
} catch (PDOException $error) {
    if (isset($newMedia)) {
        removeAnnouncementMedia($newMedia);
    }
    error_log('Could not save public announcement: ' . $error->getMessage());
    jsonResponse(['error' => 'The announcement could not be saved.'], 500);
} catch (RuntimeException $error) {
    if (isset($newMedia)) {
        removeAnnouncementMedia($newMedia);
    }
    error_log('Could not save public announcement media: ' . $error->getMessage());
    jsonResponse(['error' => $error->getMessage()], 500);
} catch (Throwable $error) {
    if (isset($newMedia)) {
        removeAnnouncementMedia($newMedia);
    }
    error_log('Could not save public announcement: ' . $error->getMessage());
    jsonResponse(['error' => 'The announcement could not be saved.'], 500);
}

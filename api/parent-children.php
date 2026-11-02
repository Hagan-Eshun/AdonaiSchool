<?php

declare(strict_types=1);

require __DIR__ . '/portal-common.php';
requireMethod('GET');
requirePortalRole('parent');

$statement = database()->prepare(
    'SELECT s.student_id, s.first_name, s.last_name, s.student_email, s.student_phone,
            s.home_address, s.level, s.class_name, s.status
     FROM parent_student_links l
     INNER JOIN school_students s ON s.student_id = l.student_id
     WHERE l.parent_id = ?
     ORDER BY s.last_name, s.first_name'
);
$statement->execute([(int) $_SESSION['portal_parent_id']]);
jsonResponse(['children' => $statement->fetchAll()]);

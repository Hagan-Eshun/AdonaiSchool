<?php

declare(strict_types=1);

require __DIR__ . '/portal-common.php';
requireMethod('GET');
requirePortalRole('parent');

if (isset($_SESSION['portal_parent_student_id'])) {
    $statement = database()->prepare(
        'SELECT s.student_id, s.first_name, s.last_name, s.student_email, s.student_phone,
                s.home_address, s.level, s.class_name, s.status
         FROM school_students s
         WHERE s.guardian_email = (
             SELECT ward.guardian_email FROM school_students ward
             WHERE ward.student_id = ? AND ward.status = \'Active\'
               AND ward.guardian_email IS NOT NULL AND ward.guardian_email <> \'\'
             LIMIT 1
         )
         ORDER BY s.last_name, s.first_name'
    );
    $statement->execute([(string) $_SESSION['portal_parent_student_id']]);
} else {
    $statement = database()->prepare(
        'SELECT s.student_id, s.first_name, s.last_name, s.student_email, s.student_phone,
                s.home_address, s.level, s.class_name, s.status
         FROM parent_student_links l
         INNER JOIN school_students s ON s.student_id = l.student_id
         WHERE l.parent_id = ?
         ORDER BY s.last_name, s.first_name'
    );
    $statement->execute([(int) ($_SESSION['portal_parent_id'] ?? 0)]);
}
jsonResponse(['children' => $statement->fetchAll()]);

<?php

declare(strict_types=1);

require __DIR__ . '/common.php';
requireMethod('POST');
requireAcademicAdmin(true);

jsonResponse([
    'error' => 'Parent access codes are no longer used. Parents sign in with an enrolled child\'s student email and password.',
], 410);

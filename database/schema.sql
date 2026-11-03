CREATE TABLE IF NOT EXISTS mailing_admins (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  email VARCHAR(254) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY mailing_admins_email_unique (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS public_announcements (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  title VARCHAR(90) NOT NULL,
  category ENUM('School update', 'Admissions', 'Events', 'Important notice') NOT NULL,
  body VARCHAR(600) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY public_announcements_updated_at (updated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS mailing_contacts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(254) NOT NULL,
  category ENUM('student', 'teacher', 'non_teaching', 'parent') NOT NULL,
  consent TINYINT(1) NOT NULL DEFAULT 0,
  source_student_id VARCHAR(40) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY mailing_contacts_source_student_unique (category, source_student_id),
  KEY mailing_contacts_category_consent (category, consent),
  KEY mailing_contacts_category_email (category, email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS mailing_campaigns (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  admin_id BIGINT UNSIGNED NOT NULL,
  subject VARCHAR(180) NOT NULL,
  audiences_json TEXT NOT NULL,
  recipient_count INT UNSIGNED NOT NULL,
  delivery_status ENUM('sending', 'complete', 'partial') NOT NULL DEFAULT 'sending',
  sent_count INT UNSIGNED NOT NULL DEFAULT 0,
  failed_count INT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY mailing_campaigns_created_at (created_at),
  CONSTRAINT mailing_campaigns_admin_fk
    FOREIGN KEY (admin_id) REFERENCES mailing_admins (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Upgrade the earlier mailing schema when these tables already exist.
SET @adonai_sql = IF(
EXISTS(
  SELECT 1 FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'mailing_contacts'
    AND INDEX_NAME = 'mailing_contacts_category_email_unique'
),
'ALTER TABLE mailing_contacts DROP INDEX mailing_contacts_category_email_unique',
'SELECT 1'
);
PREPARE adonai_statement FROM @adonai_sql;
EXECUTE adonai_statement;
DEALLOCATE PREPARE adonai_statement;

SET @adonai_sql = IF(
NOT EXISTS(
  SELECT 1 FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'mailing_contacts'
    AND COLUMN_NAME = 'source_student_id'
),
'ALTER TABLE mailing_contacts ADD COLUMN source_student_id VARCHAR(40) NULL AFTER consent',
'SELECT 1'
);
PREPARE adonai_statement FROM @adonai_sql;
EXECUTE adonai_statement;
DEALLOCATE PREPARE adonai_statement;

SET @adonai_sql = IF(
NOT EXISTS(
  SELECT 1 FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'mailing_contacts'
    AND INDEX_NAME = 'mailing_contacts_source_student_unique'
),
'ALTER TABLE mailing_contacts ADD UNIQUE KEY mailing_contacts_source_student_unique (category, source_student_id)',
'SELECT 1'
);
PREPARE adonai_statement FROM @adonai_sql;
EXECUTE adonai_statement;
DEALLOCATE PREPARE adonai_statement;

SET @adonai_sql = IF(
NOT EXISTS(
  SELECT 1 FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'mailing_contacts'
    AND INDEX_NAME = 'mailing_contacts_category_email'
),
'ALTER TABLE mailing_contacts ADD KEY mailing_contacts_category_email (category, email)',
'SELECT 1'
);
PREPARE adonai_statement FROM @adonai_sql;
EXECUTE adonai_statement;
DEALLOCATE PREPARE adonai_statement;

SET @adonai_sql = IF(
NOT EXISTS(
  SELECT 1 FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'mailing_campaigns'
    AND COLUMN_NAME = 'delivery_status'
),
'ALTER TABLE mailing_campaigns ADD COLUMN delivery_status ENUM(''sending'', ''complete'', ''partial'') NOT NULL DEFAULT ''sending'' AFTER recipient_count',
'SELECT 1'
);
PREPARE adonai_statement FROM @adonai_sql;
EXECUTE adonai_statement;
DEALLOCATE PREPARE adonai_statement;

CREATE TABLE IF NOT EXISTS school_students (
  student_id VARCHAR(40) NOT NULL,
  first_name VARCHAR(50) NOT NULL,
  last_name VARCHAR(50) NOT NULL,
  student_email VARCHAR(254) NULL,
  student_phone VARCHAR(25) NULL,
  home_address VARCHAR(500) NULL,
  dob DATE NULL,
  level VARCHAR(80) NOT NULL,
  class_name VARCHAR(80) NOT NULL,
  status ENUM('Active', 'Inactive') NOT NULL DEFAULT 'Active',
  guardian_name VARCHAR(120) NOT NULL,
  guardian_email VARCHAR(254) NULL,
  guardian_phone VARCHAR(25) NULL,
  student_email_consent TINYINT(1) NOT NULL DEFAULT 0,
  guardian_email_consent TINYINT(1) NOT NULL DEFAULT 0,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (student_id),
  KEY school_students_guardian_email (guardian_email),
  KEY school_students_student_email (student_email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS portal_parents (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  email VARCHAR(254) NOT NULL,
  name VARCHAR(120) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY portal_parents_email_unique (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS portal_students (
  student_id VARCHAR(40) NOT NULL,
  email VARCHAR(254) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (student_id),
  UNIQUE KEY portal_students_email_unique (email),
  CONSTRAINT portal_students_student_fk
    FOREIGN KEY (student_id) REFERENCES school_students (student_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS parent_student_links (
  parent_id BIGINT UNSIGNED NOT NULL,
  student_id VARCHAR(40) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (parent_id, student_id),
  CONSTRAINT parent_student_links_parent_fk
    FOREIGN KEY (parent_id) REFERENCES portal_parents (id) ON DELETE CASCADE,
  CONSTRAINT parent_student_links_student_fk
    FOREIGN KEY (student_id) REFERENCES school_students (student_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS portal_invites (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  email VARCHAR(254) NOT NULL,
  role ENUM('parent', 'student') NOT NULL,
  student_id VARCHAR(40) NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  consumed_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY portal_invites_token_unique (token_hash),
  KEY portal_invites_email_role (email, role),
  CONSTRAINT portal_invites_student_fk
    FOREIGN KEY (student_id) REFERENCES school_students (student_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS portal_login_attempts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  ip_hash CHAR(64) NOT NULL,
  attempted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY portal_login_attempts_ip_time (ip_hash, attempted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS admission_enquiries (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  guardian_name VARCHAR(120) NOT NULL,
  guardian_email VARCHAR(254) NOT NULL,
  guardian_phone VARCHAR(25) NOT NULL,
  learner_name VARCHAR(120) NOT NULL,
  learner_email VARCHAR(254) NULL,
  level VARCHAR(80) NOT NULL,
  message TEXT NULL,
  consent TINYINT(1) NOT NULL,
  guardian_email_consent TINYINT(1) NOT NULL DEFAULT 0,
  learner_email_consent TINYINT(1) NOT NULL DEFAULT 0,
  submitted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY admission_enquiries_guardian_email (guardian_email),
  KEY admission_enquiries_submitted_at (submitted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

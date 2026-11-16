CREATE TABLE IF NOT EXISTS mailing_admins (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  email VARCHAR(254) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('academic_admin', 'finance_admin', 'super_admin') NOT NULL DEFAULT 'super_admin',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY mailing_admins_email_role_unique (email, role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET @adonai_sql = IF(
NOT EXISTS(
  SELECT 1 FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'mailing_admins'
    AND COLUMN_NAME = 'role'
),
'ALTER TABLE mailing_admins ADD COLUMN role ENUM(''academic_admin'', ''finance_admin'', ''super_admin'') NOT NULL DEFAULT ''super_admin'' AFTER password_hash',
'SELECT 1'
);
PREPARE adonai_statement FROM @adonai_sql;
EXECUTE adonai_statement;
DEALLOCATE PREPARE adonai_statement;

SET @adonai_sql = IF(
EXISTS(
  SELECT 1 FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'mailing_admins'
    AND INDEX_NAME = 'mailing_admins_email_unique'
),
'ALTER TABLE mailing_admins DROP INDEX mailing_admins_email_unique',
'SELECT 1'
);
PREPARE adonai_statement FROM @adonai_sql;
EXECUTE adonai_statement;
DEALLOCATE PREPARE adonai_statement;

SET @adonai_sql = IF(
NOT EXISTS(
  SELECT 1 FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'mailing_admins'
    AND INDEX_NAME = 'mailing_admins_email_role_unique'
),
'ALTER TABLE mailing_admins ADD UNIQUE KEY mailing_admins_email_role_unique (email, role)',
'SELECT 1'
);
PREPARE adonai_statement FROM @adonai_sql;
EXECUTE adonai_statement;
DEALLOCATE PREPARE adonai_statement;

CREATE TABLE IF NOT EXISTS public_announcements (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  title VARCHAR(90) NOT NULL,
  category ENUM('School update', 'Admissions', 'Events', 'Important notice') NOT NULL,
  body VARCHAR(600) NOT NULL,
  media_json TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY public_announcements_updated_at (updated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET @adonai_sql = IF(
NOT EXISTS(
  SELECT 1 FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'public_announcements'
    AND COLUMN_NAME = 'media_json'
),
'ALTER TABLE public_announcements ADD COLUMN media_json TEXT NULL AFTER body',
'SELECT 1'
);
PREPARE adonai_statement FROM @adonai_sql;
EXECUTE adonai_statement;
DEALLOCATE PREPARE adonai_statement;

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
  gender VARCHAR(30) NULL,
  level VARCHAR(80) NOT NULL,
  class_name VARCHAR(80) NOT NULL,
  status ENUM('Active', 'Inactive') NOT NULL DEFAULT 'Active',
  guardian_name VARCHAR(120) NOT NULL DEFAULT '',
  guardian_email VARCHAR(254) NULL,
  guardian_phone VARCHAR(25) NULL,
  student_email_consent TINYINT(1) NOT NULL DEFAULT 0,
  guardian_email_consent TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (student_id),
  KEY school_students_level_class_name (level, class_name, first_name, last_name),
  KEY school_students_guardian_email (guardian_email),
  KEY school_students_student_email (student_email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET @adonai_sql = IF(
NOT EXISTS(
  SELECT 1 FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'school_students'
    AND COLUMN_NAME = 'gender'
),
'ALTER TABLE school_students ADD COLUMN gender VARCHAR(30) NULL AFTER dob',
'SELECT 1'
);
PREPARE adonai_statement FROM @adonai_sql;
EXECUTE adonai_statement;
DEALLOCATE PREPARE adonai_statement;

SET @adonai_sql = IF(
NOT EXISTS(
  SELECT 1 FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'school_students'
    AND COLUMN_NAME = 'created_at'
),
'ALTER TABLE school_students ADD COLUMN created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP AFTER guardian_email_consent',
'SELECT 1'
);
PREPARE adonai_statement FROM @adonai_sql;
EXECUTE adonai_statement;
DEALLOCATE PREPARE adonai_statement;

SET @adonai_sql = IF(
EXISTS(
  SELECT 1 FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'school_students'
    AND COLUMN_NAME = 'guardian_name'
    AND COLUMN_DEFAULT IS NULL
),
'ALTER TABLE school_students MODIFY guardian_name VARCHAR(120) NOT NULL DEFAULT ''''',
'SELECT 1'
);
PREPARE adonai_statement FROM @adonai_sql;
EXECUTE adonai_statement;
DEALLOCATE PREPARE adonai_statement;

SET @adonai_sql = IF(
NOT EXISTS(
  SELECT 1 FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'school_students'
    AND INDEX_NAME = 'school_students_level_class_name'
),
'ALTER TABLE school_students ADD KEY school_students_level_class_name (level, class_name, first_name, last_name)',
'SELECT 1'
);
PREPARE adonai_statement FROM @adonai_sql;
EXECUTE adonai_statement;
DEALLOCATE PREPARE adonai_statement;

CREATE TABLE IF NOT EXISTS school_finance_records (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  record_type ENUM('fee', 'payment', 'income', 'expense') NOT NULL,
  student_id VARCHAR(40) NULL,
  description VARCHAR(500) NOT NULL,
  amount DECIMAL(12,2) UNSIGNED NOT NULL,
  record_date DATE NOT NULL,
  admin_id BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY school_finance_records_type_date (record_type, record_date, id),
  KEY school_finance_records_student (student_id, record_type, record_date),
  CONSTRAINT school_finance_records_student_fk
    FOREIGN KEY (student_id) REFERENCES school_students (student_id) ON DELETE SET NULL,
  CONSTRAINT school_finance_records_admin_fk
    FOREIGN KEY (admin_id) REFERENCES mailing_admins (id)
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

-- Teacher accounts are provisioned by administrators; class access is enforced by assignments.
CREATE TABLE IF NOT EXISTS portal_teachers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(254) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  status ENUM('Active', 'Inactive') NOT NULL DEFAULT 'Active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY portal_teachers_email_unique (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS teacher_portal_invites (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  teacher_id BIGINT UNSIGNED NOT NULL,
  email VARCHAR(254) NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  consumed_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY teacher_portal_invites_token_unique (token_hash),
  KEY teacher_portal_invites_teacher (teacher_id, consumed_at, expires_at),
  CONSTRAINT teacher_portal_invites_teacher_fk
    FOREIGN KEY (teacher_id) REFERENCES portal_teachers (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS teacher_class_assignments (
  teacher_id BIGINT UNSIGNED NOT NULL,
  level VARCHAR(80) NOT NULL,
  class_name VARCHAR(80) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (teacher_id, level, class_name),
  CONSTRAINT teacher_class_assignments_teacher_fk
    FOREIGN KEY (teacher_id) REFERENCES portal_teachers (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS grade_subjects (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  level VARCHAR(80) NOT NULL,
  class_name VARCHAR(80) NOT NULL,
  subject_name VARCHAR(100) NOT NULL,
  created_by BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY grade_subjects_class_name_unique (level, class_name, subject_name),
  CONSTRAINT grade_subjects_teacher_fk
    FOREIGN KEY (created_by) REFERENCES portal_teachers (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS grade_terms (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  level VARCHAR(80) NOT NULL,
  class_name VARCHAR(80) NOT NULL,
  academic_year VARCHAR(20) NOT NULL,
  term_name VARCHAR(40) NOT NULL,
  created_by BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY grade_terms_class_year_name_unique (level, class_name, academic_year, term_name),
  CONSTRAINT grade_terms_teacher_fk
    FOREIGN KEY (created_by) REFERENCES portal_teachers (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS grade_results (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  term_id BIGINT UNSIGNED NOT NULL,
  subject_id BIGINT UNSIGNED NOT NULL,
  student_id VARCHAR(40) NOT NULL,
  score DECIMAL(5,2) NOT NULL,
  updated_by BIGINT UNSIGNED NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY grade_results_term_subject_student_unique (term_id, subject_id, student_id),
  KEY grade_results_term_student (term_id, student_id),
  KEY grade_results_student_id (student_id),
  CONSTRAINT grade_results_term_fk
    FOREIGN KEY (term_id) REFERENCES grade_terms (id) ON DELETE CASCADE,
  CONSTRAINT grade_results_subject_fk
    FOREIGN KEY (subject_id) REFERENCES grade_subjects (id) ON DELETE CASCADE,
  CONSTRAINT grade_results_student_fk
    FOREIGN KEY (student_id) REFERENCES school_students (student_id) ON DELETE CASCADE,
  CONSTRAINT grade_results_teacher_fk
    FOREIGN KEY (updated_by) REFERENCES portal_teachers (id)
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
  status ENUM('New', 'Contacted', 'Application in progress', 'Follow-up complete', 'Closed') NOT NULL DEFAULT 'New',
  submitted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY admission_enquiries_guardian_email (guardian_email),
  KEY admission_enquiries_submitted_at (submitted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET @adonai_sql = IF(
NOT EXISTS(
  SELECT 1 FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'admission_enquiries'
    AND COLUMN_NAME = 'status'
),
'ALTER TABLE admission_enquiries ADD COLUMN status ENUM(''New'', ''Contacted'', ''Application in progress'', ''Follow-up complete'', ''Closed'') NOT NULL DEFAULT ''New'' AFTER learner_email_consent',
'SELECT 1'
);
PREPARE adonai_statement FROM @adonai_sql;
EXECUTE adonai_statement;
DEALLOCATE PREPARE adonai_statement;

CREATE TABLE IF NOT EXISTS teacher_applications (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(254) NOT NULL,
  phone VARCHAR(25) NOT NULL,
  role VARCHAR(100) NOT NULL,
  experience TEXT NOT NULL,
  qualification TEXT NOT NULL,
  message VARCHAR(1500) NULL,
  consent TINYINT(1) NOT NULL,
  status ENUM('Pending review', 'Under review', 'Shortlisted', 'Interview', 'Offer', 'Hired', 'Rejected', 'Declined')
    NOT NULL DEFAULT 'Pending review',
  submitted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY teacher_applications_status_submitted_at (status, submitted_at),
  KEY teacher_applications_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS worker_applications (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(254) NOT NULL,
  phone VARCHAR(25) NOT NULL,
  role VARCHAR(100) NOT NULL,
  experience TEXT NOT NULL,
  qualification TEXT NOT NULL,
  message VARCHAR(1500) NULL,
  consent TINYINT(1) NOT NULL,
  status ENUM('Pending review', 'Under review', 'Shortlisted', 'Interview', 'Offer', 'Hired', 'Rejected', 'Declined')
    NOT NULL DEFAULT 'Pending review',
  submitted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY worker_applications_status_submitted_at (status, submitted_at),
  KEY worker_applications_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


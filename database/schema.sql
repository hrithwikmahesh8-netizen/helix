-- AI-Based Smart Placement & Recruitment Portal : MySQL schema
-- Works on MySQL 8.x and MariaDB 10.5+. Run via `npm run db:init` (creates DB if needed).
-- JSON-like columns are stored as TEXT and parsed in the application (portable across MySQL/MariaDB).

CREATE TABLE IF NOT EXISTS users (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  email         VARCHAR(190) NOT NULL,
  password_hash VARCHAR(100) NOT NULL,
  name          VARCHAR(120) NOT NULL,
  phone         VARCHAR(30) NULL,
  role          ENUM('student','hr','placement','admin') NOT NULL,
  status        ENUM('active','pending','rejected','suspended','inactive') NOT NULL DEFAULT 'active',
  last_login_at DATETIME NULL,
  failed_login_count INT NOT NULL DEFAULT 0,
  locked_until TIMESTAMP NULL DEFAULT NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_email (email),
  KEY idx_users_role_status (role, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS student_profiles (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  user_id         INT NOT NULL,
  roll_no         VARCHAR(40) NULL,
  department      VARCHAR(80) NULL,
  degree          VARCHAR(40) NULL,
  cgpa            DECIMAL(4,2) NULL,
  graduation_year SMALLINT NULL,
  headline        VARCHAR(200) NULL,
  location        VARCHAR(120) NULL,
  linkedin_url    VARCHAR(255) NULL,
  github_url      VARCHAR(255) NULL,
  skills_json         TEXT NULL,
  education_json      TEXT NULL,
  projects_json       TEXT NULL,
  certifications_json TEXT NULL,
  experience_json     TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_student_user (user_id),
  KEY idx_student_dept_year (department, graduation_year),
  CONSTRAINT fk_student_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT chk_cgpa CHECK (cgpa IS NULL OR (cgpa >= 0 AND cgpa <= 10))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS companies (
  id                  INT AUTO_INCREMENT PRIMARY KEY,
  hr_user_id          INT NOT NULL,
  name                VARCHAR(160) NOT NULL,
  industry            VARCHAR(100) NULL,
  website             VARCHAR(255) NULL,
  location            VARCHAR(120) NULL,
  contact_email       VARCHAR(190) NULL,
  description         TEXT NULL,
  verification_status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  verification_note   VARCHAR(255) NULL,
  verified_by         INT NULL,
  verified_at         DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_company_hr (hr_user_id),
  KEY idx_company_status (verification_status),
  KEY idx_company_name (name),
  CONSTRAINT fk_company_hr FOREIGN KEY (hr_user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_company_verifier FOREIGN KEY (verified_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS resumes (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  student_id    INT NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  stored_name   VARCHAR(80) NOT NULL,
  mime_type     VARCHAR(100) NOT NULL,
  size_bytes    INT NOT NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_resume_stored (stored_name),
  KEY idx_resume_student (student_id, created_at),
  CONSTRAINT fk_resume_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS resume_analyses (
  id                 INT AUTO_INCREMENT PRIMARY KEY,
  resume_id          INT NOT NULL,
  status             ENUM('ok','needs_ocr','failed') NOT NULL,
  status_message     VARCHAR(500) NULL,
  extracted_text     MEDIUMTEXT NULL,
  extracted_json     MEDIUMTEXT NULL,   -- parsed details/sections/skills (with confidence flags)
  corrected_json     TEXT NULL,         -- student corrections (skills, contact fields)
  ats_score          DECIMAL(5,2) NULL,
  breakdown_json     TEXT NULL,
  issues_json        TEXT NULL,
  recommendations_json TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_analysis_resume (resume_id),
  CONSTRAINT fk_analysis_resume FOREIGN KEY (resume_id) REFERENCES resumes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS placement_drives (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  title        VARCHAR(200) NOT NULL,
  description  TEXT NULL,
  venue        VARCHAR(200) NULL,
  drive_date   DATETIME NOT NULL,
  min_cgpa     DECIMAL(4,2) NULL,
  eligible_departments TEXT NULL,   -- JSON array, empty = all
  eligible_years       TEXT NULL,   -- JSON array, empty = all
  status       ENUM('upcoming','ongoing','completed','cancelled') NOT NULL DEFAULT 'upcoming',
  created_by   INT NOT NULL,
  created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_drive_date (drive_date, status),
  CONSTRAINT fk_drive_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS drive_companies (
  drive_id   INT NOT NULL,
  company_id INT NOT NULL,
  PRIMARY KEY (drive_id, company_id),
  CONSTRAINT fk_dc_drive FOREIGN KEY (drive_id) REFERENCES placement_drives(id) ON DELETE CASCADE,
  CONSTRAINT fk_dc_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS drive_registrations (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  drive_id   INT NOT NULL,
  student_id INT NOT NULL,
  attended   TINYINT(1) NULL,
  result     ENUM('pending','selected','rejected') NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_drive_student (drive_id, student_id),
  CONSTRAINT fk_dr_drive FOREIGN KEY (drive_id) REFERENCES placement_drives(id) ON DELETE CASCADE,
  CONSTRAINT fk_dr_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS jobs (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  company_id    INT NOT NULL,
  posted_by     INT NOT NULL,
  drive_id      INT NULL,
  title         VARCHAR(200) NOT NULL,
  description   TEXT NOT NULL,
  job_type      ENUM('job','internship') NOT NULL DEFAULT 'job',
  location      VARCHAR(120) NULL,
  salary_min    INT NULL,
  salary_max    INT NULL,
  min_cgpa      DECIMAL(4,2) NULL,
  eligible_degrees TEXT NULL,   -- JSON array, empty = all
  eligible_years   TEXT NULL,   -- JSON array, empty = all
  application_requirements VARCHAR(500) NULL,
  deadline      DATE NOT NULL,
  status        ENUM('open','closed') NOT NULL DEFAULT 'open',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_jobs_status_deadline (status, deadline),
  KEY idx_jobs_company (company_id),
  KEY idx_jobs_type (job_type),
  FULLTEXT KEY ft_jobs_text (title, description),
  CONSTRAINT fk_jobs_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE,
  CONSTRAINT fk_jobs_poster FOREIGN KEY (posted_by) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_jobs_drive FOREIGN KEY (drive_id) REFERENCES placement_drives(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS job_required_skills (
  job_id INT NOT NULL,
  skill  VARCHAR(80) NOT NULL,
  source ENUM('explicit','extracted') NOT NULL DEFAULT 'explicit',
  PRIMARY KEY (job_id, skill),
  KEY idx_jrs_skill (skill),
  CONSTRAINT fk_jrs_job FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS applications (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  job_id      INT NOT NULL,
  student_id  INT NOT NULL,
  resume_id   INT NULL,
  cover_note  VARCHAR(1000) NULL,
  status      ENUM('Applied','Under Review','Shortlisted','Interview Scheduled','Selected','Rejected') NOT NULL DEFAULT 'Applied',
  match_score DECIMAL(5,2) NULL,
  eligible    TINYINT(1) NOT NULL DEFAULT 1,
  match_json  TEXT NULL,
  applied_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_application (job_id, student_id),
  KEY idx_app_student (student_id, status),
  KEY idx_app_job_score (job_id, match_score),
  CONSTRAINT fk_app_job FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE,
  CONSTRAINT fk_app_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_app_resume FOREIGN KEY (resume_id) REFERENCES resumes(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS application_status_history (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  application_id INT NOT NULL,
  old_status     VARCHAR(30) NULL,
  new_status     VARCHAR(30) NOT NULL,
  changed_by     INT NULL,
  note           VARCHAR(500) NULL,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_hist_app (application_id, created_at),
  CONSTRAINT fk_hist_app FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE,
  CONSTRAINT fk_hist_user FOREIGN KEY (changed_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS interviews (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  application_id INT NOT NULL,
  scheduled_at   DATETIME NOT NULL,
  mode           ENUM('online','in-person','phone') NOT NULL DEFAULT 'online',
  location       VARCHAR(255) NULL,
  notes          VARCHAR(500) NULL,
  status         ENUM('scheduled','completed','cancelled') NOT NULL DEFAULT 'scheduled',
  attended       TINYINT(1) NULL,
  created_by     INT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_interview_app (application_id),
  KEY idx_interview_time (scheduled_at),
  CONSTRAINT fk_interview_app FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE,
  CONSTRAINT fk_interview_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS notifications (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  user_id    INT NOT NULL,
  title      VARCHAR(160) NOT NULL,
  message    VARCHAR(500) NOT NULL,
  type       VARCHAR(30) NOT NULL DEFAULT 'info',
  link       VARCHAR(255) NULL,
  is_read    TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_notif_user (user_id, is_read, created_at),
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS job_fairs (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  title       VARCHAR(200) NOT NULL,
  description TEXT NULL,
  venue       VARCHAR(200) NOT NULL,
  fair_date   DATETIME NOT NULL,
  status      ENUM('upcoming','ongoing','completed','cancelled') NOT NULL DEFAULT 'upcoming',
  created_by  INT NOT NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_fair_date (fair_date),
  CONSTRAINT fk_fair_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS job_fair_companies (
  fair_id    INT NOT NULL,
  company_id INT NOT NULL,
  PRIMARY KEY (fair_id, company_id),
  CONSTRAINT fk_jfc_fair FOREIGN KEY (fair_id) REFERENCES job_fairs(id) ON DELETE CASCADE,
  CONSTRAINT fk_jfc_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS job_fair_registrations (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  fair_id    INT NOT NULL,
  student_id INT NOT NULL,
  attended   TINYINT(1) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_fair_student (fair_id, student_id),
  CONSTRAINT fk_jfr_fair FOREIGN KEY (fair_id) REFERENCES job_fairs(id) ON DELETE CASCADE,
  CONSTRAINT fk_jfr_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS placement_results (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  student_id  INT NOT NULL,
  company_id  INT NOT NULL,
  job_id      INT NULL,
  drive_id    INT NULL,
  result      ENUM('selected','offered','joined','declined') NOT NULL DEFAULT 'selected',
  package_lpa DECIMAL(6,2) NULL,
  recorded_by INT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_result_student_company (student_id, company_id),
  KEY idx_result_company (company_id),
  CONSTRAINT fk_pr_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_pr_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE,
  CONSTRAINT fk_pr_job FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE SET NULL,
  CONSTRAINT fk_pr_drive FOREIGN KEY (drive_id) REFERENCES placement_drives(id) ON DELETE SET NULL,
  CONSTRAINT fk_pr_recorder FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS announcements (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  title      VARCHAR(200) NOT NULL,
  body       TEXT NOT NULL,
  audience   ENUM('all','student','hr') NOT NULL DEFAULT 'all',
  created_by INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_ann_created (created_at),
  CONSTRAINT fk_ann_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS audit_logs (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  user_id    INT NULL,
  action     VARCHAR(80) NOT NULL,
  entity     VARCHAR(40) NULL,
  entity_id  INT NULL,
  details    VARCHAR(500) NULL,
  ip_address VARCHAR(64) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_audit_created (created_at),
  KEY idx_audit_user (user_id),
  CONSTRAINT fk_audit_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS idempotency_keys (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  `key`          VARCHAR(128) NOT NULL,
  user_id        INT          NULL,
  path           VARCHAR(255) NOT NULL,
  method         VARCHAR(10)  NOT NULL,
  status_code    INT          NOT NULL,
  response_body  MEDIUMTEXT   NULL,
  created_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at     TIMESTAMP    NOT NULL,
  UNIQUE KEY uq_idempotency (user_id, `key`, method, path),
  KEY idx_idempotency_expires (expires_at),
  CONSTRAINT fk_idempotency_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS feature_flags (
  name       VARCHAR(80) PRIMARY KEY,
  enabled    TINYINT(1) NOT NULL DEFAULT 0,
  description VARCHAR(255) NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS role_permissions (
  role       VARCHAR(20) NOT NULL,
  permission VARCHAR(100) NOT NULL,
  enabled    TINYINT(1) NOT NULL DEFAULT 1,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (role, permission)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS saved_jobs (
  student_id INT NOT NULL,
  job_id     INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (student_id, job_id),
  CONSTRAINT fk_saved_jobs_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_saved_jobs_job FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS aptitude_tests (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  title         VARCHAR(200) NOT NULL,
  company_id    INT NULL,
  job_id        INT NULL,
  duration_min  INT NOT NULL DEFAULT 15,
  questions_json MEDIUMTEXT NOT NULL,
  is_open       TINYINT(1) NOT NULL DEFAULT 1,
  created_by    INT NOT NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_apt_company (company_id),
  KEY idx_apt_open (is_open),
  CONSTRAINT fk_apt_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE SET NULL,
  CONSTRAINT fk_apt_job FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE SET NULL,
  CONSTRAINT fk_apt_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS aptitude_attempts (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  test_id      INT NOT NULL,
  student_id   INT NOT NULL,
  answers_json TEXT NULL,
  correct      INT NOT NULL DEFAULT 0,
  total        INT NOT NULL DEFAULT 0,
  percent      DECIMAL(5,2) NOT NULL DEFAULT 0,
  seconds_used INT NOT NULL DEFAULT 0,
  taken_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_attempt (test_id, student_id),
  CONSTRAINT fk_att_test FOREIGN KEY (test_id) REFERENCES aptitude_tests(id) ON DELETE CASCADE,
  CONSTRAINT fk_att_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  user_id     INT NOT NULL,
  token_hash  CHAR(64) NOT NULL,
  expires_at  TIMESTAMP NOT NULL,
  used_at     TIMESTAMP NULL DEFAULT NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_prt_token (token_hash),
  KEY idx_prt_user (user_id),
  CONSTRAINT fk_prt_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS error_logs (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  source     VARCHAR(20) NOT NULL DEFAULT 'server',
  level      VARCHAR(10) NOT NULL DEFAULT 'error',
  message    VARCHAR(500) NULL,
  stack      MEDIUMTEXT NULL,
  path       VARCHAR(255) NULL,
  method     VARCHAR(10) NULL,
  status     INT NULL,
  request_id VARCHAR(128) NULL,
  user_id    INT NULL,
  user_agent VARCHAR(255) NULL,
  ip_address VARCHAR(64) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_error_created (created_at),
  KEY idx_error_source (source),
  CONSTRAINT fk_error_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

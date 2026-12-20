-- Server-side aptitude tests.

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

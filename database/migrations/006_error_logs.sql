-- Structured error tracking for server and client errors.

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
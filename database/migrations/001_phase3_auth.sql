-- Phase 3 auth foundation: server-side sessions and basic account security fields.

CREATE TABLE IF NOT EXISTS sessions (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id     INT NOT NULL,
  token_hash  CHAR(64) NOT NULL,
  csrf_hash   CHAR(64) NOT NULL,
  user_agent  VARCHAR(255) NULL,
  ip_address  VARCHAR(64) NULL,
  expires_at  DATETIME NOT NULL,
  revoked_at  DATETIME NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_sessions_token (token_hash),
  KEY idx_sessions_user (user_id, revoked_at),
  KEY idx_sessions_expiry (expires_at),
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

ALTER TABLE users
  ADD COLUMN password_algo VARCHAR(20) NOT NULL DEFAULT 'bcrypt' AFTER password_hash,
  ADD COLUMN email_verified_at DATETIME NULL AFTER status,
  ADD COLUMN timezone VARCHAR(64) NULL AFTER role;

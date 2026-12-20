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
  INDEX idx_idempotency_expires (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

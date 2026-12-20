-- Add lockout columns only if they do not already exist (idempotent).
SET @col_exists := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'failed_login_count'
);
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE users ADD COLUMN failed_login_count INT NOT NULL DEFAULT 0, ADD COLUMN locked_until TIMESTAMP NULL DEFAULT NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @idx_exists := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND INDEX_NAME = 'idx_users_locked_until'
);
SET @sql2 := IF(@idx_exists = 0,
  'CREATE INDEX idx_users_locked_until ON users (locked_until)',
  'SELECT 1'
);
PREPARE stmt2 FROM @sql2;
EXECUTE stmt2;
DEALLOCATE PREPARE stmt2;

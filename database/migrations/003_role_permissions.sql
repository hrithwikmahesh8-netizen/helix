-- Role-based permission matrix (admin-managed, persisted).

CREATE TABLE IF NOT EXISTS role_permissions (
  role       VARCHAR(20) NOT NULL,
  permission VARCHAR(100) NOT NULL,
  enabled    TINYINT(1) NOT NULL DEFAULT 1,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (role, permission)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO role_permissions (role, permission, enabled) VALUES
  ('student','Apply to jobs',1),
  ('student','Upload resume',1),
  ('student','View analytics',0),
  ('student','Manage users',0),
  ('hr','Apply to jobs',0),
  ('hr','Post vacancies',1),
  ('hr','View analytics',1),
  ('hr','Manage users',0),
  ('placement','Create drives',1),
  ('placement','Export reports',1),
  ('placement','View analytics',1),
  ('placement','Manage users',0),
  ('admin','Manage users',1),
  ('admin','Approve companies',1),
  ('admin','View analytics',1),
  ('admin','Edit permissions',1);

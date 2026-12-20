# Helix API

Express + MySQL API foundation for the Helix placement portal.

## Setup

```bash
cd apps/api
npm install
cp .env.example .env
# create a dedicated MySQL user (run once, as root):
#   mysql -u root -e "CREATE USER IF NOT EXISTS 'helix_user'@'localhost' IDENTIFIED BY 'your-password'; GRANT ALL PRIVILEGES ON helix_api.* TO 'helix_user'@'localhost'; GRANT ALL PRIVILEGES ON helix_api_test.* TO 'helix_user'@'localhost'; FLUSH PRIVILEGES;"
npm run db:init
npm run db:seed
npm run dev
```

The API starts on `http://127.0.0.1:4000`. Health check: `GET /api/health`.

## Database

- Baseline schema: `../../database/schema.sql`
- Ordered migrations: `../../database/migrations`
- `npm run db:init` creates the database, applies the baseline schema, then applies pending migrations.
- `npm run db:migrate` applies pending migrations to an existing database.
- On startup the API runs any pending migrations automatically before serving traffic, so a deploy does not need a manual `db:migrate`. A migration failure stops startup (fail-fast). In multi-instance deploys, run migrations from a single job instead to avoid concurrent DDL.
- `npm run db:reset` drops and recreates the configured database. Do not run it against production.
- The test suite drops and recreates `DB_NAME_TEST` (default `helix_api_test`). It never uses `DB_NAME`.

## Backups

- Run `mysqldump -u helix_user -p helix_api > backup.sql` for a manual dump.
- Restore with `mysql -u helix_user -p helix_api < backup.sql`.
- Schedule nightly dumps via cron or your host's backup tool. Do not commit dumps to git.

## Build and test

```bash
npm run typecheck   # checks src and tests
npm run build       # compiles src to dist/
npm start           # runs dist/index.js
DB_NAME_TEST=helix_api_test NODE_ENV=test npm test
```

The suite covers auth, sessions, CSRF, RBAC, ownership checks, resumes, jobs, applications, interviews, placement, and admin routes. It includes a check that a multipart upload without a session returns 401 instead of resetting the connection.

## Auth

- `POST /api/auth/login` sets `helix_session` (httpOnly) and `helix_csrf` (readable by the frontend).
- Every authenticated request rechecks the session and user status in MySQL.
- Mutating requests must send the CSRF value in `X-CSRF-Token`.
- `POST /api/auth/logout` revokes the session.
- Password changes revoke all other sessions for that user.
- CORS uses `CLIENT_ORIGIN` and sends credentials.

## Language

The API source and tests are TypeScript. `npm run dev` and the database scripts use `tsx`. Production runs the compiled output in `dist/`.

// Test helpers. Tests run against a SEPARATE database (<DB_NAME>_test) that is dropped and re-seeded for every test file.
process.env.NODE_ENV = "test";
process.env.DB_NAME_TEST ||= "helix_api_test";

const { initDb } = await import("../src/db/init.js");
const { seed } = await import("../src/db/seed.js");
const { createApp } = await import("../src/app.js");
const { pool, query, one } = await import("../src/db/pool.js");
const { config } = await import("../src/config/index.js");
const { default: request } = await import("supertest");
import path from "node:path";
import { fileURLToPath } from "node:url";

export { request, query, one, pool, config };
export const PASSWORD = config.seedPassword;
export const SAMPLES = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../samples/resumes",
);
export const app = createApp();

export async function setup() {
  await initDb({ drop: true });
  await seed({ log: () => {} });
}
export async function teardown() {
  await pool.end();
}

function sessionFrom(response: any) {
  const setCookies: string[] = (response.headers["set-cookie"] as any) || [];
  const session = setCookies.find((value) => value.startsWith(`${config.session.cookieName}=`));
  const csrf = setCookies.find((value) => value.startsWith(`${config.session.csrfCookieName}=`));
  if (!session || !csrf) throw new Error("login did not set the session cookies");
  const cookie = [session.split(";")[0], csrf.split(";")[0]].join("; ");
  const csrfValue = decodeURIComponent(
    csrf.split(";")[0].slice(config.session.csrfCookieName.length + 1),
  );
  return { cookie, csrf: csrfValue };
}

export async function login(email: string, password: string = PASSWORD) {
  const response = await request(app).post("/api/auth/login").send({ email, password });
  if (response.status !== 200) {
    throw new Error(
      `login failed for ${email}: ${response.status} ${JSON.stringify(response.body)}`,
    );
  }
  return sessionFrom(response);
}

export const auth = (session: any) =>
  session ? { Cookie: session.cookie, "X-CSRF-Token": session.csrf } : {};

export const api = {
  get: (url: string, session?: any) =>
    request(app)
      .get(url)
      .set(session ? auth(session) : {}),
  post: (url: string, session?: any, body?: any) =>
    request(app)
      .post(url)
      .set(session ? auth(session) : {})
      .send(body),
  put: (url: string, session?: any, body?: any) =>
    request(app)
      .put(url)
      .set(session ? auth(session) : {})
      .send(body),
  patch: (url: string, session?: any, body?: any) =>
    request(app)
      .patch(url)
      .set(session ? auth(session) : {})
      .send(body),
  del: (url: string, session?: any) =>
    request(app)
      .delete(url)
      .set(session ? auth(session) : {}),
};
export const future = (days: number, hour = 10) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};
export const futureDate = (days: number) => future(days).slice(0, 10);

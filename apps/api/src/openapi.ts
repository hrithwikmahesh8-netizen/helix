export const openapiSpec = {
  openapi: "3.0.3",
  info: { title: "Helix Placement Portal API", version: "1.0.0" },
  paths: {
    "/api/health": { get: { summary: "Health check", responses: { "200": { description: "OK" } } } },
    "/api/auth/login": { post: { summary: "Login", responses: { "200": { description: "Session created" } } } },
    "/api/auth/register": { post: { summary: "Register", responses: { "201": { description: "Created" } } } },
    "/api/auth/me": { get: { summary: "Current user", responses: { "200": { description: "OK" } } } },
  },
};

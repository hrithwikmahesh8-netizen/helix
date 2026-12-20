import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiRequest } from "@/lib/api-client";
import { getApiBaseUrl, getDataMode } from "@/lib/data-mode";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  document.cookie = "helix_csrf=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
});

describe("data mode", () => {
  it("defaults to demo mode", () => {
    vi.stubEnv("VITE_DATA_MODE", "");
    expect(getDataMode()).toBe("demo");
  });

  it("uses API mode when configured", () => {
    vi.stubEnv("VITE_DATA_MODE", "api");
    expect(getDataMode()).toBe("api");
  });

  it("normalizes the API base URL", () => {
    vi.stubEnv("VITE_API_URL", "http://127.0.0.1:4000/api///");
    expect(getApiBaseUrl()).toBe("http://127.0.0.1:4000/api");
  });
});

describe("apiRequest", () => {
  it("sends credentials and the CSRF token on a POST", async () => {
    vi.stubEnv("VITE_API_URL", "http://127.0.0.1:4000/api");
    document.cookie = "helix_csrf=csrf-token; path=/";
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ success: true, data: { message: "ok" } }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await apiRequest<{ message: string }>("/auth/logout", { method: "POST" });

    expect(result.message).toBe("ok");
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://127.0.0.1:4000/api/auth/logout");
    expect(init.credentials).toBe("include");
    expect(init.headers).toMatchObject({ "X-CSRF-Token": "csrf-token" });
  });

  it("throws an ApiError with the server message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 403,
        json: async () => ({
          success: false,
          error: "Invalid or missing CSRF token",
          details: [{ field: "csrf", message: "missing" }],
        }),
      }),
    );

    await expect(apiRequest("/auth/logout", { method: "POST" })).rejects.toMatchObject({
      name: "ApiError",
      status: 403,
      message: "Invalid or missing CSRF token",
    });
    await expect(apiRequest("/auth/logout", { method: "POST" })).rejects.toBeInstanceOf(ApiError);
  });
});

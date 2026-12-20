import { describe, expect, it } from "vitest";
import { mapApplication, mapJob } from "@/lib/api-adapter";

describe("API adapter: applications keep closed job details", () => {
  it("maps jobTitle and companyName from /applications/mine onto the application", () => {
    const a = mapApplication({
      id: 7,
      jobId: 3,
      appliedAt: "2026-12-01T10:00:00.000Z",
      status: "Rejected",
      jobTitle: "Web Developer Intern",
      companyName: "Nova Systems",
    });
    expect(a.jobId).toBe("3");
    expect(a.jobTitle).toBe("Web Developer Intern");
    expect(a.jobCompany).toBe("Nova Systems");
    expect(a.status).toBe("Rejected");
  });

  it("leaves the extra fields out when the API sends no title", () => {
    const a = mapApplication({ id: 8, jobId: 4, appliedAt: "2026-12-01", status: "Applied" });
    expect(a.jobTitle).toBeUndefined();
    expect(a.jobCompany).toBeUndefined();
  });

  it("keeps closed jobs clearly marked as closed when mapped", () => {
    const j = mapJob({
      id: 3,
      title: "Web Developer Intern",
      companyName: "Nova Systems",
      status: "closed",
    });
    expect(j.status).toBe("closed");
    expect(j.title).toBe("Web Developer Intern");
  });
});

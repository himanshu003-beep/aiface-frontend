import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, fetchHealthStatus, submitEmployeeRegistration } from "@/lib/api";

describe("typed API client error normalization", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("normalizes FastAPI { message } error payloads on employee registration", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 409,
        json: async () => ({
          message: "Employee ID already exists.",
        }),
      })
    );

    await expect(
      submitEmployeeRegistration({
        mode: "create",
        empId: "Emp_01",
        name: "Test",
        shots: [{ blob: new Blob(["abc"], { type: "image/jpeg" }) }],
      })
    ).rejects.toThrowError(new ApiError("Employee ID already exists.", 409));
  });

  it("normalizes FastAPI { detail } HTTPException payloads", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
        json: async () => ({
          detail: "Office camera is unreachable.",
        }),
      })
    );

    await expect(fetchHealthStatus()).rejects.toThrow("Office camera is unreachable.");
  });
});

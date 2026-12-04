import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ApiError,
  breakdownTask,
  clearToken,
  deleteMe,
  getRecoveryPlan,
  getToken,
  getWeeklySummary,
  listTasks,
  login,
  setToken,
  updateMe,
} from "@/lib/api";

const task = {
  id: 1,
  user_id: 1,
  title: "Buy milk",
  description: null,
  category: "Household",
  priority: "Normal",
  status: "To do",
  due_at: null,
  estimated_duration_minutes: null,
  scheduled_start: null,
  scheduled_end: null,
  completed_at: null,
  source_text: null,
  created_at: "2026-12-03T00:00:00Z",
  updated_at: null,
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("token storage", () => {
  beforeEach(() => window.localStorage.clear());

  it("stores, reads, and clears the access token", () => {
    expect(getToken()).toBeNull();
    setToken("abc.def.ghi");
    expect(getToken()).toBe("abc.def.ghi");
    expect(window.localStorage.getItem("adhp_access_token")).toBe("abc.def.ghi");
    clearToken();
    expect(getToken()).toBeNull();
  });
});

describe("api client", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends the bearer token and parses JSON", async () => {
    setToken("test-token");
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse([task]));
    vi.stubGlobal("fetch", fetchMock);

    const result = await listTasks({ status: "To do" });

    expect(result).toHaveLength(1);
    expect(result[0].title).toBe("Buy milk");
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/api/v1/tasks?status=To+do");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer test-token");
    expect(init.credentials).toBe("include");
  });

  it("omits the Authorization header when no token is stored", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse([]));
    vi.stubGlobal("fetch", fetchMock);

    await listTasks();

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined();
  });

  it("surfaces backend error details as ApiError", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ detail: "Task not found" }, 404)));

    await expect(listTasks()).rejects.toMatchObject({ status: 404, message: "Task not found" });
    await expect(listTasks()).rejects.toBeInstanceOf(ApiError);
  });

  it("clears the session on a protected 401 and redirects", async () => {
    setToken("expired-token");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ detail: "Not authenticated" }, 401)));
    const originalLocation = window.location;
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { ...originalLocation, href: "http://localhost/dashboard" },
    });

    await expect(listTasks()).rejects.toMatchObject({ status: 401 });

    expect(getToken()).toBeNull();
    expect(window.location.href).toBe("/login");

    Object.defineProperty(window, "location", { configurable: true, value: originalLocation });
  });

  it("does not clear the session for a failed login attempt", async () => {
    setToken("existing-token");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ detail: "Invalid credentials" }, 401)));

    await expect(login({ email: "a@example.com", password: "wrong" })).rejects.toMatchObject({
      status: 401,
      message: "Invalid credentials",
    });
    expect(getToken()).toBe("existing-token");
  });

  it("updates profile and clears token on account deletion", async () => {
    setToken("active-token");
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ id: 1, email: "a@example.com", display_name: "Alex", timezone: "Asia/Kolkata", created_at: "2026-12-03T00:00:00Z", updated_at: null }))
      .mockResolvedValueOnce(jsonResponse({ detail: "Account deleted" }));
    vi.stubGlobal("fetch", fetchMock);

    const updated = await updateMe({ display_name: "Alex", timezone: "Asia/Kolkata" });
    expect(updated.timezone).toBe("Asia/Kolkata");

    await deleteMe();
    expect(getToken()).toBeNull();
  });

  it("fetches recovery plan, weekly summary, and task breakdown", async () => {
    setToken("active-token");
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ date: "2026-12-04", message: "Calm", overdue_tasks: [], fixed_commitments: [], flexible_tasks: [], recommended_next: null, reason: "" }))
      .mockResolvedValueOnce(jsonResponse({ completed_last_7_days: 2, open_count: 1, postponed_count: 0, by_category: { Work: 2 }, encouragement: "Nice" }))
      .mockResolvedValueOnce(jsonResponse({ provider: "mock", model: "rule-based-dev", dev_mode: true, subtasks: [{ title: "Step 1", estimated_duration_minutes: 10 }] }));
    vi.stubGlobal("fetch", fetchMock);

    const rec = await getRecoveryPlan();
    expect(rec.message).toBe("Calm");
    const sum = await getWeeklySummary();
    expect(sum.completed_last_7_days).toBe(2);
    const bd = await breakdownTask({ task_id: 1 });
    expect(bd.subtasks[0].title).toBe("Step 1");
  });
});

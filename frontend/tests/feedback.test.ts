import { afterEach, describe, expect, it, vi } from "vitest";

import {
  FEEDBACK_SHEET_COLUMNS,
  GoogleAppsScriptTransport,
  UnconfiguredTransport,
  buildFeedbackSubmission,
  featureNameForPath,
  resolveFeedbackTransport,
  sendFeedback,
} from "@/lib/feedback";

describe("featureNameForPath", () => {
  it("maps known routes to feature names", () => {
    expect(featureNameForPath("/dashboard")).toBe("Today");
    expect(featureNameForPath("/inbox")).toBe("Inbox");
    expect(featureNameForPath("/tasks")).toBe("Tasks");
    expect(featureNameForPath("/tasks/42")).toBe("Task detail");
    expect(featureNameForPath("/ai")).toBe("AI Assistant");
    expect(featureNameForPath("/focus")).toBe("Focus Mode");
    expect(featureNameForPath("/recovery")).toBe("Recovery Mode");
    expect(featureNameForPath("/settings")).toBe("Settings");
    expect(featureNameForPath("/login")).toBe("Login");
  });

  it("falls back to the raw path", () => {
    expect(featureNameForPath("/somewhere-new")).toBe("/somewhere-new");
  });
});

describe("buildFeedbackSubmission", () => {
  it("auto-logs timestamp, feature, page, feedback, device", () => {
    const now = new Date("2026-12-05T18:00:00.000Z");
    const s = buildFeedbackSubmission("  it's confusing  ", { feature: "Tasks", page: "/tasks", url: "http://x/tasks", now });
    expect(s.timestamp).toBe("2026-12-05T18:00:00.000Z");
    expect(s.feature).toBe("Tasks");
    expect(s.page).toBe("/tasks");
    expect(s.feedback).toBe("it's confusing");
    expect(s.url).toBe("http://x/tasks");
    expect(typeof s.device).toBe("string");
    expect(s.device.length).toBeGreaterThan(0);
    expect(typeof s.userAgent).toBe("string");
    expect(typeof s.language).toBe("string");
    expect(typeof s.timezone).toBe("string");
    expect(typeof s.screen).toBe("string");
  });
});

describe("sheet contract", () => {
  it("columns match the Google Sheet", () => {
    expect([...FEEDBACK_SHEET_COLUMNS]).toEqual(["Timestamp", "Feature/Page", "Feedback", "Device"]);
  });
});

describe("resolveFeedbackTransport", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("uses Google Apps Script when an endpoint is configured", () => {
    const t = resolveFeedbackTransport("https://script.google.com/macros/s/X/exec");
    expect(t).toBeInstanceOf(GoogleAppsScriptTransport);
    expect(t.name).toBe("google-apps-script");
  });

  it("falls back to NEXT_PUBLIC_FEEDBACK_ENDPOINT", () => {
    vi.stubEnv("NEXT_PUBLIC_FEEDBACK_ENDPOINT", "https://example.test/exec");
    expect(resolveFeedbackTransport()).toBeInstanceOf(GoogleAppsScriptTransport);
  });

  it("is unconfigured (fails loudly) when no endpoint", () => {
    vi.stubEnv("NEXT_PUBLIC_FEEDBACK_ENDPOINT", "");
    expect(resolveFeedbackTransport()).toBeInstanceOf(UnconfiguredTransport);
  });
});

describe("GoogleAppsScriptTransport", () => {
  it("POSTs JSON as text/plain to the endpoint", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal("fetch", fetchMock);
    const t = new GoogleAppsScriptTransport("https://script.google.com/macros/s/X/exec");
    const submission = buildFeedbackSubmission("hello", { feature: "Inbox", page: "/inbox", now: new Date(0) });
    await t.send(submission);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://script.google.com/macros/s/X/exec");
    expect(init.method).toBe("POST");
    expect(init.headers["Content-Type"]).toBe("text/plain;charset=utf-8");
    const body = JSON.parse(init.body);
    expect(body.feedback).toBe("hello");
    expect(body.feature).toBe("Inbox");
    expect(body.timestamp).toBe("1970-01-01T00:00:00.000Z");
    vi.unstubAllGlobals();
  });

  it("throws when the endpoint errors", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    const t = new GoogleAppsScriptTransport("https://example.test/exec");
    await expect(t.send(buildFeedbackSubmission("x", {}))).rejects.toThrow();
    vi.unstubAllGlobals();
  });
});

describe("sendFeedback", () => {
  it("rejects empty feedback", async () => {
    await expect(sendFeedback("   ", { transport: { name: "t", send: vi.fn() } })).rejects.toThrow();
  });

  it("is swappable: routes through the provided transport", async () => {
    const send = vi.fn().mockResolvedValue(undefined);
    const submission = await sendFeedback("great app", { feature: "Tasks", transport: { name: "db", send } });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0].feedback).toBe("great app");
    expect(send.mock.calls[0][0].feature).toBe("Tasks");
    expect(submission.feedback).toBe("great app");
  });

  it("UnconfiguredTransport fails loudly", async () => {
    await expect(new UnconfiguredTransport().send()).rejects.toThrow(/isn't connected/);
  });
});

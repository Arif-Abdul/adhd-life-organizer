import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  createReminder,
  getDueReminders,
  getPreferences,
  listReminders,
  reminderAction,
  updatePreferences,
} from "@/lib/api";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("notifications api client", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("gets and updates preferences", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ preferences: { quiet_hours_enabled: false, push_notifications_enabled: false } }))
      .mockResolvedValueOnce(jsonResponse({ preferences: { quiet_hours_enabled: true, push_notifications_enabled: true } }));
    vi.stubGlobal("fetch", fetchMock);

    const prefs = await getPreferences();
    expect(prefs).toEqual({ quiet_hours_enabled: false, push_notifications_enabled: false });

    const updated = await updatePreferences({ quiet_hours_enabled: true });
    expect(updated).toEqual({ quiet_hours_enabled: true, push_notifications_enabled: true });

    const [url1] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url1).toContain("/api/v1/notifications/preferences");

    const [url2, init2] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(url2).toContain("/api/v1/notifications/preferences");
    expect(init2.method).toBe("PATCH");
    expect(JSON.parse(init2.body as string)).toEqual({ quiet_hours_enabled: true });
  });

  it("lists reminders", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ reminders: [] }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await listReminders();
    expect(result).toEqual([]);
    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/api/v1/notifications/reminders");
  });

  it("creates a reminder", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ id: 1, task_id: 5, remind_at: "2026-12-05T14:00:00+00:00", status: "pending" }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const reminder = await createReminder({ task_id: 5, remind_at: "2026-12-05T14:00:00+00:00" });
    expect(reminder.id).toBe(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/api/v1/notifications/reminders");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({
      task_id: 5,
      remind_at: "2026-12-05T14:00:00+00:00",
    });
  });

  it("handles a reminder action", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ reminder: { id: 1, status: "dismissed" }, message: "Dismissed." }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await reminderAction(1, { action: "im_busy" });
    expect(result.reminder.status).toBe("dismissed");
    expect(result.message).toBe("Dismissed.");
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/api/v1/notifications/reminders/1/action");
    expect(JSON.parse(init.body as string)).toEqual({ action: "im_busy" });
  });

  it("gets due reminders", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ due_reminders: [] }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await getDueReminders();
    expect(result).toEqual([]);
    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/api/v1/notifications/reminders/due");
  });
});

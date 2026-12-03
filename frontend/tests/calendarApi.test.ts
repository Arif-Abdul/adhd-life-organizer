import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { API_BASE_URL, getFreePeriods, listCalendarConnections, startGoogleOAuth, suggestTimes } from "@/lib/api";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("calendar api client", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("lists calendar connections", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse([]));
    vi.stubGlobal("fetch", fetchMock);

    const result = await listCalendarConnections();

    expect(result).toEqual([]);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/api/v1/calendar/connections");
    expect(init.credentials).toBe("include");
  });

  it("starts the Google OAuth flow by navigating to the backend login redirect", () => {
    const originalLocation = window.location;
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { ...originalLocation, href: "http://localhost/settings" },
    });

    startGoogleOAuth();

    expect(window.location.href).toBe(`${API_BASE_URL}/api/v1/calendar/google/login`);

    Object.defineProperty(window, "location", { configurable: true, value: originalLocation });
  });

  it("requests scheduling suggestions", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse([
        {
          id: "2026-12-04T10:30:00+00:00",
          event_title: "Finish the report",
          suggested_start_time: "2026-12-04T10:30:00+00:00",
          suggested_end_time: "2026-12-04T11:00:00+00:00",
        },
      ]),
    );
    vi.stubGlobal("fetch", fetchMock);

    const suggestions = await suggestTimes("Finish the report", 30);

    expect(suggestions).toHaveLength(1);
    expect(suggestions[0].event_title).toBe("Finish the report");
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/api/v1/calendar/suggest");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({
      event_title: "Finish the report",
      estimated_duration_minutes: 30,
    });
  });

  it("requests free periods for a date", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse([{ id: "free-2026-12-04-10", start_time: "2026-12-04T10:00:00+00:00", end_time: "2026-12-04T10:30:00+00:00" }]));
    vi.stubGlobal("fetch", fetchMock);

    const periods = await getFreePeriods("2026-12-04", 30);

    expect(periods).toHaveLength(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/api/v1/calendar/free-periods");
    expect(JSON.parse(init.body as string)).toEqual({ date: "2026-12-04", duration_minutes: 30 });
  });
});

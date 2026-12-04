import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import FeedbackButton from "@/components/FeedbackButton";

vi.mock("next/navigation", () => ({
  usePathname: () => "/tasks",
}));

describe("FeedbackButton", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_FEEDBACK_ENDPOINT", "https://script.google.com/macros/s/X/exec");
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("renders a floating feedback button", () => {
    render(<FeedbackButton />);
    expect(screen.getByRole("button", { name: /feedback/i })).toBeInTheDocument();
  });

  it("opens a modal with a 'What do you think?' free-text box and logged-context note", async () => {
    const user = userEvent.setup();
    render(<FeedbackButton />);
    await user.click(screen.getByRole("button", { name: /feedback/i }));

    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeInTheDocument();
    expect(screen.getByLabelText(/what do you think\?/i)).toBeInTheDocument();
    // auto-logged context shown + note that usage context is logged
    expect(screen.getByText(/logged with your feedback/i)).toBeInTheDocument();
    expect(screen.getByText(/usage context is logged/i)).toBeInTheDocument();
    expect(screen.getByText(/not public/i)).toBeInTheDocument();
    // feature/tab is auto-detected from the current route
    expect(screen.getAllByText(/Tasks/).length).toBeGreaterThan(0);
  });

  it("closes on Escape", async () => {
    const user = userEvent.setup();
    render(<FeedbackButton />);
    await user.click(screen.getByRole("button", { name: /feedback/i }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("submits free text via fetch POST with auto-logged context", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<FeedbackButton />);

    await user.click(screen.getByRole("button", { name: /feedback/i }));
    await user.type(screen.getByLabelText(/what do you think\?/i), "The due-date field is confusing.");
    await user.click(screen.getByRole("button", { name: /send feedback/i }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://script.google.com/macros/s/X/exec");
    expect(init.method).toBe("POST");
    const body = JSON.parse(init.body);
    expect(body.feedback).toBe("The due-date field is confusing.");
    expect(body.feature).toBe("Tasks");
    expect(body.page).toBe("/tasks");
    expect(typeof body.timestamp).toBe("string");
    expect(typeof body.device).toBe("string");
    // success confirmation
    await screen.findByText(/your feedback was submitted/i);
  });

  it("shows an error and keeps the modal open when sending fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network down")));
    const user = userEvent.setup();
    render(<FeedbackButton />);

    await user.click(screen.getByRole("button", { name: /feedback/i }));
    await user.type(screen.getByLabelText(/what do you think\?/i), "something");
    await user.click(screen.getByRole("button", { name: /send feedback/i }));

    await screen.findByRole("alert");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("cannot submit empty feedback", async () => {
    const user = userEvent.setup();
    render(<FeedbackButton />);
    await user.click(screen.getByRole("button", { name: /feedback/i }));
    expect(screen.getByRole("button", { name: /send feedback/i })).toBeDisabled();
  });
});

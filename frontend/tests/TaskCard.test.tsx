import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import TaskCard, { formatDue, formatDuration } from "@/components/TaskCard";
import type { Task } from "@/lib/api";

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 7,
    user_id: 1,
    title: "Finish the website",
    description: null,
    category: "Work",
    priority: "High",
    status: "To do",
    due_at: null,
    estimated_duration_minutes: null,
    scheduled_start: null,
    scheduled_end: null,
    completed_at: null,
    source_text: null,
    created_at: "2026-12-03T00:00:00Z",
    updated_at: null,
    ...overrides,
  };
}

describe("formatting helpers", () => {
  it("returns null for missing or invalid dates", () => {
    expect(formatDue(null)).toBeNull();
    expect(formatDue("not-a-date")).toBeNull();
  });

  it("formats durations in minutes and hours", () => {
    expect(formatDuration(null)).toBeNull();
    expect(formatDuration(25)).toBe("25 min");
    expect(formatDuration(60)).toBe("1 hr");
    expect(formatDuration(90)).toBe("1.5 hr");
  });
});

describe("TaskCard", () => {
  it("shows the title, priority, status, category, and due date", () => {
    render(<TaskCard task={makeTask({ due_at: "2026-12-10T12:00:00Z", estimated_duration_minutes: 45 })} />);

    expect(screen.getByText("Finish the website")).toBeInTheDocument();
    expect(screen.getByText("High")).toBeInTheDocument();
    expect(screen.getByText("To do")).toBeInTheDocument();
    expect(screen.getByText("Work")).toBeInTheDocument();
    expect(screen.getByText("45 min")).toBeInTheDocument();
    expect(screen.getByText(/^Due /)).toBeInTheDocument();
    expect(screen.getByRole("link")).toHaveAttribute("href", "/tasks/7");
  });

  it("calls onComplete when the circle is pressed", async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    const task = makeTask();
    render(<TaskCard task={task} onComplete={onComplete} />);

    await user.click(screen.getByRole("button", { name: "Mark complete" }));

    expect(onComplete).toHaveBeenCalledWith(task);
  });

  it("does not offer completion for an already completed task", () => {
    render(<TaskCard task={makeTask({ status: "Completed", completed_at: "2026-12-03T10:00:00Z" })} />);

    expect(screen.getByRole("button", { name: "Completed" })).toBeDisabled();
    expect(screen.getByText("Finish the website")).toHaveClass("line-through");
  });

  it("calls onUncomplete when undo is pressed for a completed task", async () => {
    const user = userEvent.setup();
    const onUncomplete = vi.fn();
    const task = makeTask({ status: "Completed", completed_at: "2026-12-03T10:00:00Z" });
    render(<TaskCard task={task} onComplete={vi.fn()} onUncomplete={onUncomplete} />);

    await user.click(screen.getByRole("button", { name: "Undo" }));

    expect(onUncomplete).toHaveBeenCalledWith(task);
  });

  it("disables completion when no handler is provided", () => {
    render(<TaskCard task={makeTask()} />);
    expect(screen.getByRole("button", { name: "Mark complete" })).toBeDisabled();
  });
});

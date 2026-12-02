"use client";

import { useState } from "react";
import AppNav from "@/components/AppNav";

interface Message {
  role: "user" | "assistant";
  content: string;
}

const suggestedPrompts = [
  "What should I do now?",
  "Help me plan tomorrow.",
  "Break this task into smaller steps.",
  "I have too much work. Help me organize it.",
];

export default function AIAssistantPage() {
  const [messages, setMessages] = useState<Message[]>([
    { role: "assistant", content: "Hi! I'm your personal organizer. Ask me anything about your tasks, priorities, or what to do next." },
  ]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);

  async function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    setMessages((prev) => [...prev, { role: "user", content: trimmed }]);
    setInput("");
    setThinking(true);
    // TODO: wire to POST /api/v1/ai/chat and backend tools in Milestone 6.
    await new Promise((r) => setTimeout(r, 700));
    setMessages((prev) => [...prev, { role: "assistant", content: "This is a UI placeholder. The AI assistant will connect in Milestone 6." }]);
    setThinking(false);
  }

  return (
    <div className="flex h-[calc(100vh-64px)] flex-col md:h-[calc(100vh-64px)]">
      <AppNav />
      <div className="sticky top-0 z-10 border-b border-zinc-200 bg-white/90 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90">
        <div className="mx-auto flex max-w-3xl items-center px-4 py-3">
          <span className="text-base font-semibold tracking-tight">AI Assistant</span>
        </div>
      </div>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4">
        <div className="flex flex-1 flex-col gap-3 overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
          {messages.map((m, i) => (
            <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-2 text-sm ${m.role === "user" ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900" : "bg-zinc-100 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100"}`}
              >
                {m.content}
              </div>
            </div>
          ))}
          {thinking && <p className="text-sm text-zinc-500 dark:text-zinc-400">Thinking</p>}
        </div>

        <div className="flex flex-wrap gap-2">
          {suggestedPrompts.map((p) => (
            <button
              key={p}
              onClick={() => void send(p)}
              className="rounded-full border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:text-zinc-300"
            >
              {p}
            </button>
          ))}
        </div>

        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void send(input);
          }}
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask your organizer…"
            className="h-11 flex-1 rounded-full border border-zinc-300 px-4 text-sm dark:border-zinc-700 dark:bg-zinc-900"
          />
          <button type="submit" className="h-11 rounded-full bg-zinc-900 px-4 font-medium text-white dark:bg-zinc-100 dark:text-zinc-900">
            Send
          </button>
        </form>
      </main>
    </div>
  );
}

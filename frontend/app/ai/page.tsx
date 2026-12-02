"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import AppNav from "@/components/AppNav";
import {
  ApiError,
  applyAssistantActions,
  dismissAssistantActions,
  getAIStatus,
  getConversation,
  listConversations,
  sendChatMessage,
  type AIStatus,
  type AssistantAction,
  type ChatMessage,
  type Conversation,
} from "@/lib/api";

const suggestedPrompts = [
  "What should I do now?",
  "Help me plan tomorrow.",
  "I have too much work. Help me organize it.",
  "What am I forgetting?",
];

export default function AIAssistantPage() {
  const [status, setStatus] = useState<AIStatus | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [busyMessageId, setBusyMessageId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadConversation = useCallback(async (id: number) => {
    setError(null);
    try {
      const data = await getConversation(id);
      setConversationId(id);
      setMessages(data.messages);
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) {
        setError(err instanceof Error ? err.message : "Could not load the conversation");
      }
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const [ai, list] = await Promise.all([getAIStatus(), listConversations()]);
        if (cancelled) return;
        setStatus(ai);
        setConversations(list);
        if (list.length > 0) {
          await loadConversation(list[0].id);
        }
      } catch (err) {
        if (!(err instanceof ApiError && err.status === 401)) {
          setError(err instanceof Error ? err.message : "Could not load the assistant");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, [loadConversation]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  async function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setInput("");
    setError(null);
    setNotice(null);
    setSending(true);
    try {
      const result = await sendChatMessage(trimmed, conversationId ?? undefined);
      setConversationId(result.conversation.id);
      setMessages((prev) => [...prev, result.user_message, result.assistant_message]);
      setConversations((prev) => {
        const rest = prev.filter((c) => c.id !== result.conversation.id);
        return [result.conversation, ...rest];
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "The assistant could not reply");
      setInput(trimmed);
    } finally {
      setSending(false);
    }
  }

  async function onApply(message: ChatMessage) {
    setBusyMessageId(message.id);
    setError(null);
    setNotice(null);
    try {
      const result = await applyAssistantActions(message.id);
      setMessages((prev) => prev.map((m) => (m.id === result.message.id ? result.message : m)));
      const applied = result.results.filter((r) => r.status === "applied").length;
      setNotice(
        applied > 0
          ? `Applied ${applied} change${applied === 1 ? "" : "s"}. Your tasks are up to date.`
          : "No changes were applied.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not apply the changes");
    } finally {
      setBusyMessageId(null);
    }
  }

  async function onDismiss(message: ChatMessage) {
    setBusyMessageId(message.id);
    setError(null);
    setNotice(null);
    try {
      const updated = await dismissAssistantActions(message.id);
      setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      setNotice("Suggestion dismissed. Nothing was changed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not dismiss the suggestion");
    } finally {
      setBusyMessageId(null);
    }
  }

  function startNew() {
    setConversationId(null);
    setMessages([]);
    setError(null);
    setNotice(null);
  }

  const unavailable = status && !status.available;

  return (
    <div className="flex min-h-[calc(100vh-64px)] flex-col pb-24 md:pb-8">
      <AppNav />
      <header className="sticky top-0 z-10 border-b border-zinc-200 bg-white/90 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="text-base font-semibold tracking-tight">AI Assistant</span>
            {status?.dev_mode ? (
              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                dev mode
              </span>
            ) : null}
          </div>
          {status?.available ? (
            <div className="flex items-center gap-2">
              <select
                value={conversationId ?? ""}
                onChange={(e) => {
                  const value = e.target.value;
                  if (!value) startNew();
                  else void loadConversation(Number(value));
                }}
                className="h-8 max-w-40 rounded-lg border border-zinc-300 bg-white px-2 text-xs dark:border-zinc-700 dark:bg-zinc-900"
              >
                <option value="">New conversation</option>
                {conversations.map((conversation) => (
                  <option key={conversation.id} value={conversation.id}>
                    {conversation.title}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={startNew}
                className="rounded-full border border-zinc-300 px-3 py-1.5 text-xs font-medium dark:border-zinc-700"
              >
                New
              </button>
            </div>
          ) : null}
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-3 px-4 py-4">
        {unavailable ? (
          <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
            <h1 className="text-lg font-semibold tracking-tight">The assistant is not configured</h1>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">{status?.message}</p>
            <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-400">
              Task management and the inbox still work. Configure a provider in the backend environment to enable
              conversation.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link href="/tasks" className="rounded-full bg-zinc-900 px-4 py-2 text-sm font-medium text-white dark:bg-zinc-100 dark:text-zinc-900">
                Go to tasks
              </Link>
              <Link href="/settings" className="rounded-full border border-zinc-300 px-4 py-2 text-sm font-medium dark:border-zinc-700">
                AI settings
              </Link>
            </div>
          </section>
        ) : (
          <>
            {status?.dev_mode ? (
              <p className="rounded-xl bg-amber-50 px-4 py-2 text-xs text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                Development mode: replies come from a local rule-based assistant. No data leaves this machine.
              </p>
            ) : null}
            {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
            {notice ? <p className="text-sm text-emerald-600 dark:text-emerald-400">{notice}</p> : null}

            <div className="flex min-h-64 flex-1 flex-col gap-3 overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
              {loading ? (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading conversation…</p>
              ) : messages.length === 0 ? (
                <div className="flex flex-col gap-3">
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">
                    Ask about your tasks, what to do next, or how to make something smaller. Proposed changes always
                    wait for your confirmation.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {suggestedPrompts.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void send(prompt)}
                        className="rounded-full border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:text-zinc-300"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((message) => (
                  <MessageBubble
                    key={message.id}
                    message={message}
                    busy={busyMessageId === message.id}
                    onApply={onApply}
                    onDismiss={onDismiss}
                  />
                ))
              )}

              {sending ? <p className="text-sm text-zinc-500 dark:text-zinc-400">Thinking…</p> : null}
              <div ref={bottomRef} />
            </div>

            {messages.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {suggestedPrompts.slice(0, 3).map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void send(prompt)}
                    disabled={sending}
                    className="rounded-full border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            ) : null}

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
              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="h-11 rounded-full bg-zinc-900 px-4 font-medium text-white disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900"
              >
                Send
              </button>
            </form>
          </>
        )}
      </main>
    </div>
  );
}

function MessageBubble({
  message,
  busy,
  onApply,
  onDismiss,
}: {
  message: ChatMessage;
  busy: boolean;
  onApply: (message: ChatMessage) => Promise<void>;
  onDismiss: (message: ChatMessage) => Promise<void>;
}) {
  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl bg-zinc-900 px-4 py-2 text-sm text-white dark:bg-zinc-100 dark:text-zinc-900">
          <p className="whitespace-pre-wrap">{message.content}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex justify-start">
        <div className="max-w-[85%] rounded-2xl bg-zinc-100 px-4 py-2 text-sm text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100">
          <p className="whitespace-pre-wrap">{message.content}</p>
        </div>
      </div>
      {message.actions && message.actions.length > 0 ? (
        <ActionsCard message={message} busy={busy} onApply={onApply} onDismiss={onDismiss} />
      ) : null}
    </div>
  );
}

function actionLabel(action: AssistantAction): string {
  switch (action.type) {
    case "create_task":
      return `Create task: ${action.title ?? "Untitled"}`;
    case "update_task":
      return `Update task: ${action.task_title ?? `#${action.task_id}`}`;
    case "complete_task":
      return `Complete task: ${action.task_title ?? `#${action.task_id}`}`;
    case "create_subtask":
      return `Add step to ${action.task_title ?? `#${action.task_id}`}: ${action.title ?? ""}`;
    default:
      return action.type;
  }
}

function ActionsCard({
  message,
  busy,
  onApply,
  onDismiss,
}: {
  message: ChatMessage;
  busy: boolean;
  onApply: (message: ChatMessage) => Promise<void>;
  onDismiss: (message: ChatMessage) => Promise<void>;
}) {
  const pending = message.actions_status === "pending";

  return (
    <div className="ml-0 rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 dark:border-indigo-900 dark:bg-indigo-950/30 md:ml-8">
      <p className="text-xs font-medium uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
        {message.actions_status === "applied" ? "Applied changes" : message.actions_status === "dismissed" ? "Dismissed" : "Proposed changes"}
      </p>
      <ul className="mt-2 flex flex-col gap-1 text-sm">
        {(message.actions ?? []).map((action, index) => (
          <li key={`${action.type}-${action.task_id ?? index}-${index}`} className="text-zinc-700 dark:text-zinc-300">
            {actionLabel(action)}
          </li>
        ))}
      </ul>
      {pending ? (
        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => void onApply(message)}
            disabled={busy}
            className="rounded-full bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white disabled:opacity-60"
          >
            {busy ? "Working…" : "Apply"}
          </button>
          <button
            type="button"
            onClick={() => void onDismiss(message)}
            disabled={busy}
            className="rounded-full border border-indigo-300 px-4 py-1.5 text-xs font-medium text-indigo-700 disabled:opacity-60 dark:border-indigo-800 dark:text-indigo-300"
          >
            Dismiss
          </button>
        </div>
      ) : null}
    </div>
  );
}

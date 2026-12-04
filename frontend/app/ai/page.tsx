"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import AppNav from "@/components/AppNav";
import VoiceCaptureButton from "@/components/VoiceCaptureButton";
import {
  ApiError,
  applyAssistantActions,
  deleteConversation,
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

function speakText(text: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  window.speechSynthesis.speak(utterance);
}

function AIAssistantContent() {
  const searchParams = useSearchParams();
  const initialPrompt = searchParams.get("prompt") ?? "";

  const [status, setStatus] = useState<AIStatus | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState(initialPrompt);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [busyMessageId, setBusyMessageId] = useState<number | null>(null);
  const [readAloud, setReadAloud] = useState(false);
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
        if (list.length > 0 && !initialPrompt) {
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
  }, [loadConversation, initialPrompt]);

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
      if (readAloud) {
        speakText(result.assistant_message.content);
      }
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

  async function onDeleteCurrentConversation() {
    if (!conversationId) return;
    try {
      await deleteConversation(conversationId);
      const remaining = conversations.filter((c) => c.id !== conversationId);
      setConversations(remaining);
      if (remaining.length > 0) {
        await loadConversation(remaining[0].id);
      } else {
        startNew();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete conversation");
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

      <main className="app-shell flex flex-1 flex-col gap-3 py-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div>
              <span className="section-kicker text-[var(--accent)]">Assistant</span>
              <h1 className="text-2xl font-bold tracking-tight text-[var(--text)]">AI Organizer</h1>
            </div>
            {status?.dev_mode ? (
              <span className="pill bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                dev mode
              </span>
            ) : null}
          </div>

          {status?.available ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (readAloud && typeof window !== "undefined" && "speechSynthesis" in window) {
                    window.speechSynthesis.cancel();
                  }
                  setReadAloud((v) => !v);
                }}
                aria-pressed={readAloud}
                className={`btn-secondary h-8 px-3 text-xs ${readAloud ? "border-[var(--accent)] text-[var(--accent-ink)]" : ""}`}
              >
                {readAloud ? "Voice on" : "Read aloud"}
              </button>
              <select
                value={conversationId ?? ""}
                onChange={(e) => {
                  const value = e.target.value;
                  if (!value) startNew();
                  else void loadConversation(Number(value));
                }}
                className="input h-8 max-w-44 py-0.5 text-xs"
              >
                <option value="">New conversation</option>
                {conversations.map((conversation) => (
                  <option key={conversation.id} value={conversation.id}>
                    {conversation.title}
                  </option>
                ))}
              </select>
              <button type="button" onClick={startNew} className="btn-secondary h-8 px-3 text-xs">
                New
              </button>
              {conversationId ? (
                <button type="button" onClick={() => void onDeleteCurrentConversation()} className="btn-ghost h-8 px-2.5 text-xs">
                  Delete
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        {unavailable ? (
          <section className="card p-6">
            <h2 className="text-lg font-semibold tracking-tight text-[var(--text)]">The assistant is not configured</h2>
            <p className="mt-2 text-sm text-[var(--text-muted)]">{status?.message}</p>
            <p className="mt-3 text-sm text-[var(--text-muted)]">
              Task management and the inbox still work. Configure a provider in the backend environment to enable
              conversation.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link href="/tasks" className="btn-primary h-10 px-4">
                Go to tasks
              </Link>
              <Link href="/settings" className="btn-secondary h-10 px-4">
                AI settings
              </Link>
            </div>
          </section>
        ) : (
          <>
            {status?.dev_mode ? (
              <p className="rounded-xl bg-amber-50 px-4 py-2 text-xs text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                Development mode: replies come from a local rule-based assistant. No data leaves this machine.
              </p>
            ) : null}
            {error ? <p className="text-sm text-[var(--danger)]">{error}</p> : null}
            {notice ? <p className="text-sm text-[var(--success)]">{notice}</p> : null}

            <div className="card flex min-h-64 flex-1 flex-col gap-3 overflow-y-auto p-4">
              {loading ? (
                <p className="text-sm text-[var(--text-muted)]">Loading conversation…</p>
              ) : messages.length === 0 ? (
                <div className="flex flex-col gap-3">
                  <p className="text-sm text-[var(--text-muted)]">
                    Ask about your tasks, what to do next, or how to make something smaller. Proposed changes always
                    wait for your confirmation.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {suggestedPrompts.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void send(prompt)}
                        className="btn-secondary h-8 px-3 text-xs"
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

              {sending ? <p className="text-sm text-[var(--text-muted)]">Thinking…</p> : null}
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
                    className="btn-secondary h-8 px-3 text-xs"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            ) : null}

            <form
              className="flex flex-wrap items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void send(input);
              }}
            >
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask your organizer…"
                className="input h-11 min-w-48 flex-1 rounded-full px-4"
              />
              <VoiceCaptureButton
                onTranscript={(spoken) => setInput((prev) => (prev.trim() ? `${prev.trim()} ${spoken}` : spoken))}
                disabled={sending}
              />
              <button type="submit" disabled={sending || !input.trim()} className="btn-primary px-5">
                Send
              </button>
            </form>
          </>
        )}
      </main>
    </div>
  );
}

export default function AIAssistantPage() {
  return (
    <Suspense fallback={<div className="p-4 text-sm text-[var(--text-muted)]">Loading…</div>}>
      <AIAssistantContent />
    </Suspense>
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
        <div
          className="max-w-[85%] rounded-2xl px-4 py-2.5 text-sm text-white"
          style={{ background: "linear-gradient(135deg, var(--accent), var(--purple))" }}
        >
          <p className="whitespace-pre-wrap">{message.content}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex justify-start">
        <div className="card-muted max-w-[85%] rounded-2xl px-4 py-2.5 text-sm text-[var(--text)]">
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
    <div className="ml-0 rounded-xl border border-[var(--accent)]/30 bg-[var(--accent-soft)]/50 p-3.5 md:ml-8">
      <p className="section-kicker text-[var(--accent-ink)]">
        {message.actions_status === "applied" ? "Applied changes" : message.actions_status === "dismissed" ? "Dismissed" : "Proposed changes"}
      </p>
      <ul className="mt-2 flex flex-col gap-1 text-sm text-[var(--text)]">
        {(message.actions ?? []).map((action, index) => (
          <li key={`${action.type}-${action.task_id ?? index}-${index}`}>{actionLabel(action)}</li>
        ))}
      </ul>
      {pending ? (
        <div className="mt-3 flex items-center gap-2">
          <button type="button" onClick={() => void onApply(message)} disabled={busy} className="btn-primary h-8 px-4 text-xs">
            {busy ? "Working…" : "Apply"}
          </button>
          <button type="button" onClick={() => void onDismiss(message)} disabled={busy} className="btn-secondary h-8 px-4 text-xs">
            Dismiss
          </button>
        </div>
      ) : null}
    </div>
  );
}

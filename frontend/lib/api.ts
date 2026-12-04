const TOKEN_KEY = "adhp_access_token";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ??
  (typeof window !== "undefined" && window.location.hostname === "127.0.0.1"
    ? "http://127.0.0.1:8000"
    : "http://localhost:8000");

export interface User {
  id: number;
  email: string;
  display_name: string | null;
  timezone: string;
  created_at: string;
  updated_at: string | null;
  /** Admin grants feedback viewing only (GET /api/v1/feedback); no other privilege. */
  is_admin?: boolean;
}

export interface LoginResponse {
  user: User;
  access_token: string;
  token_type: string;
}

export interface Task {
  id: number;
  user_id: number;
  title: string;
  description: string | null;
  category: string;
  priority: string;
  status: string;
  due_at: string | null;
  estimated_duration_minutes: number | null;
  scheduled_start: string | null;
  scheduled_end: string | null;
  completed_at: string | null;
  source_text: string | null;
  created_at: string;
  updated_at: string | null;
}

export interface Subtask {
  id: number;
  user_id: number;
  parent_task_id: number;
  title: string;
  description: string | null;
  position: number;
  status: string;
  estimated_duration_minutes: number | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string | null;
}

export interface TaskInput {
  title: string;
  description?: string | null;
  category?: string;
  priority?: string;
  status?: string;
  due_at?: string | null;
  estimated_duration_minutes?: number | null;
  source_text?: string | null;
  scheduled_start?: string | null;
  scheduled_end?: string | null;
}

export interface AISubtaskSuggestion {
  title: string;
  estimated_duration_minutes: number | null;
}

export interface AITaskSuggestion {
  title: string;
  description: string | null;
  category: string;
  priority: string;
  due_at: string | null;
  estimated_duration_minutes: number | null;
  subtasks: AISubtaskSuggestion[];
  needs_clarification: boolean;
  clarification_question: string | null;
}

export interface AIStatus {
  available: boolean;
  provider: string;
  model: string;
  dev_mode: boolean;
  message: string;
}

export type AIProvider = "openai" | "anthropic" | "gemini" | "groq" | "ollama" | "custom" | "mock";

export interface AIConfig {
  provider: AIProvider | "";
  model: string;
  base_url: string;
  api_key_configured: boolean;
  enabled: boolean;
}

export interface AIConfigInput {
  provider: AIProvider;
  model?: string | null;
  base_url?: string | null;
  api_key?: string | null;
  enabled: boolean;
}

export interface AIParseResponse {
  provider: string;
  model: string;
  dev_mode: boolean;
  tasks: AITaskSuggestion[];
}

export interface Conversation {
  id: number;
  title: string;
  created_at: string;
  updated_at: string | null;
}

export interface ChatMessage {
  id: number;
  conversation_id: number;
  role: "user" | "assistant" | string;
  content: string;
  actions: AssistantAction[] | null;
  actions_status: "pending" | "applied" | "dismissed" | null;
  created_at: string;
}

export interface AssistantAction {
  type: "create_task" | "update_task" | "complete_task" | "create_subtask" | string;
  task_id?: number;
  task_title?: string | null;
  title?: string;
  status?: string;
}

export interface ChatResponse {
  conversation: Conversation;
  user_message: ChatMessage;
  assistant_message: ChatMessage;
}

export interface ApplyResponse {
  message: ChatMessage;
  results: Array<{ type: string; status: string; task_id?: number; title?: string }>;
}

export interface DailyPlan {
  date: string;
  focus_task: Task | null;
  reason: string;
  today_tasks: Task[];
  upcoming_deadlines: Task[];
  note: string;
}

export interface RecoveryPlan {
  date: string;
  message: string;
  overdue_tasks: Task[];
  fixed_commitments: Task[];
  flexible_tasks: Task[];
  recommended_next: Task | null;
  reason: string;
}

export interface WeeklySummary {
  completed_last_7_days: number;
  open_count: number;
  postponed_count: number;
  by_category: Record<string, number>;
  encouragement: string;
}

export interface BreakdownResponse {
  provider: string;
  model: string;
  dev_mode: boolean;
  subtasks: AISubtaskSuggestion[];
}

export interface CalendarConnection {
  id: number;
  provider: string;
  calendar_id: string;
  account_email: string | null;
  connection_status: string;
  created_at: string;
}

export interface CalendarEvent {
  id: string;
  summary: string;
  description: string | null;
  start_time: string;
  end_time: string;
  location: string | null;
  html_link: string | null;
}

export interface QuietHours {
  enabled: boolean;
  start: string | null;
  end: string | null;
}

export interface UserPreferences {
  id: number;
  user_id: number;
  quiet_hours_enabled: boolean;
  quiet_hours_start: string | null;
  quiet_hours_end: string | null;
  preferred_working_hours_start: string | null;
  preferred_working_hours_end: string | null;
  reminder_default_intervals_minutes: number[] | null;
  push_notifications_enabled: boolean;
  email_notifications_enabled: boolean;
  created_at: string;
  updated_at: string | null;
}

export interface Reminder {
  id: number;
  user_id: number;
  task_id: number;
  remind_at: string;
  status: "pending" | "sent" | "dismissed" | "snoozed";
  notification_type: "task_due" | "task_starting_soon";
  snooze_count: number;
  max_snoozes: number;
  created_at: string;
  updated_at: string | null;
}

export interface ReminderCreateInput {
  task_id: number;
  remind_at: string;
  notification_type?: "task_due" | "task_starting_soon";
}

export interface ReminderUpdateInput {
  remind_at?: string;
  notification_type?: "task_due" | "task_starting_soon";
}

export interface ReminderActionInput {
  action: "start_now" | "snooze_later" | "im_busy" | "reschedule" | "mark_complete";
  snooze_minutes?: number;
  new_remind_at?: string;
}

export interface ReminderActionResult {
  reminder: Reminder;
  message: string;
}

export interface UserPreferencesUpdateInput {
  quiet_hours_enabled?: boolean;
  quiet_hours_start?: string | null;
  quiet_hours_end?: string | null;
  preferred_working_hours_start?: string | null;
  preferred_working_hours_end?: string | null;
  push_notifications_enabled?: boolean;
  email_notifications_enabled?: boolean;
}

export async function getPreferences(): Promise<UserPreferences> {
  const data = await request<{ preferences: UserPreferences }>("/notifications/preferences");
  return data.preferences;
}

export async function updatePreferences(input: UserPreferencesUpdateInput): Promise<UserPreferences> {
  const data = await request<{ preferences: UserPreferences }>("/notifications/preferences", {
    method: "PATCH",
    body: JSON.stringify(input),
  });
  return data.preferences;
}

export async function listReminders(): Promise<Reminder[]> {
  const data = await request<{ reminders: Reminder[] }>("/notifications/reminders");
  return data.reminders;
}

export async function createReminder(input: ReminderCreateInput): Promise<Reminder> {
  return request<Reminder>("/notifications/reminders", { method: "POST", body: JSON.stringify(input) });
}

export async function updateReminder(id: number, input: ReminderUpdateInput): Promise<Reminder> {
  return request<Reminder>(`/notifications/reminders/${id}`, { method: "PATCH", body: JSON.stringify(input) });
}

export async function reminderAction(id: number, input: ReminderActionInput): Promise<ReminderActionResult> {
  return request<ReminderActionResult>(`/notifications/reminders/${id}/action`, { method: "POST", body: JSON.stringify(input) });
}

export async function deleteReminder(id: number): Promise<void> {
  await request(`/notifications/reminders/${id}`, { method: "DELETE" });
}

export async function getDueReminders(): Promise<Reminder[]> {
  const data = await request<{ due_reminders: Reminder[] }>("/notifications/reminders/due");
  return data.due_reminders;
}

export interface FreePeriod {
  id: string;
  start_time: string;
  end_time: string;
}

export interface SchedulingSuggestion {
  id: string;
  event_title: string;
  suggested_start_time: string;
  suggested_end_time: string;
}

export async function listCalendarConnections(): Promise<CalendarConnection[]> {
  return request<CalendarConnection[]>("/calendar/connections");
}

export function startGoogleOAuth(): void {
  if (typeof window === "undefined") return;
  // External backend URL — not a relative Next.js destination.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.href = `${API_BASE_URL}/api/v1/calendar/google/login`;
}

export async function disconnectCalendar(connectionId: number): Promise<void> {
  await request(`/calendar/connections/${connectionId}`, { method: "DELETE" });
}

export async function revokeCalendar(connectionId: number): Promise<void> {
  await request(`/calendar/connections/${connectionId}/revoke`, { method: "POST" });
}

export async function getCalendarEvents(startDate: string, endDate?: string): Promise<CalendarEvent[]> {
  const params = new URLSearchParams({ start_date: startDate });
  if (endDate) params.set("end_date", endDate);
  const data = await request<{ events: CalendarEvent[] }>(`/calendar/events?${params.toString()}`);
  return data.events;
}

export async function getFreePeriods(date: string, durationMinutes = 30): Promise<FreePeriod[]> {
  const data = await request<FreePeriod[]>("/calendar/free-periods", { method: "POST", body: JSON.stringify({ date, duration_minutes: durationMinutes }) });
  return data;
}

export async function suggestTimes(eventTitle: string, estimatedDurationMinutes = 30): Promise<SchedulingSuggestion[]> {
  const data = await request<SchedulingSuggestion[]>("/calendar/suggest", { method: "POST", body: JSON.stringify({ event_title: eventTitle, estimated_duration_minutes: estimatedDurationMinutes }) });
  return data;
}

export const CATEGORIES = ["Work", "Personal", "Education", "Health", "Household", "Financial", "Other"] as const;
export const PRIORITIES = ["Low", "Normal", "High", "Urgent"] as const;
export const STATUSES = ["Inbox", "To do", "In progress", "Completed", "Postponed", "Archived"] as const;

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(TOKEN_KEY);
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE_URL}/api/v1${path}`, {
    ...options,
    headers: { ...headers, ...((options.headers as Record<string, string>) || {}) },
    credentials: "include",
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (res.status === 401 && typeof window !== "undefined" && !path.startsWith("/auth/")) {
    clearToken();
    // Hard redirect from a non-React module; this also drops any stale client state.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = "/login";
    throw new ApiError("Session expired", 401);
  }
  if (!res.ok) {
    throw new ApiError(typeof data.detail === "string" ? data.detail : `Request failed with status ${res.status}`, res.status);
  }
  return data as T;
}

export async function register(input: {
  email: string;
  password: string;
  display_name?: string | null;
  timezone?: string;
}): Promise<User> {
  const data = await request<User>("/auth/register", { method: "POST", body: JSON.stringify(input) });
  return data;
}

export async function login(input: { email: string; password: string }): Promise<LoginResponse> {
  const data = await request<LoginResponse>("/auth/login", { method: "POST", body: JSON.stringify(input) });
  setToken(data.access_token);
  return data;
}

export async function logout(): Promise<void> {
  try {
    await request("/auth/logout", { method: "POST" });
  } finally {
    clearToken();
  }
}

export async function me(): Promise<User> {
  return request<User>("/auth/me");
}

/** Admin-only (`is_admin`): list all feedback. 403 for non-admins. */
export interface FeedbackItem {
  id: number;
  created_at: string;
  feature: string | null;
  page: string | null;
  feedback: string;
  device: string | null;
  url: string | null;
  user_agent: string | null;
  language: string | null;
  timezone: string | null;
  screen: string | null;
  client_timestamp: string | null;
  user_id: number | null;
}

export async function listFeedback(): Promise<FeedbackItem[]> {
  return request<FeedbackItem[]>("/feedback");
}

export async function updateMe(input: { display_name?: string | null; timezone?: string }): Promise<User> {
  return request<User>("/auth/me", { method: "PATCH", body: JSON.stringify(input) });
}

export async function deleteMe(): Promise<void> {
  try {
    await request("/auth/me", { method: "DELETE" });
  } finally {
    clearToken();
  }
}

export async function forgotPassword(email: string): Promise<{ detail: string; reset_token?: string }> {
  return request<{ detail: string; reset_token?: string }>("/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export async function resetPassword(token: string, newPassword: string): Promise<{ detail: string }> {
  return request<{ detail: string }>("/auth/reset-password", {
    method: "POST",
    body: JSON.stringify({ token, new_password: newPassword }),
  });
}

export async function listTasks(filters: {
  status?: string;
  category?: string;
  priority?: string;
  search?: string;
} = {}): Promise<Task[]> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key, value);
  }
  const qs = params.toString();
  return request<Task[]>(`/tasks${qs ? `?${qs}` : ""}`);
}

export async function getTask(id: number): Promise<Task> {
  return request<Task>(`/tasks/${id}`);
}

export async function createTask(input: TaskInput): Promise<Task> {
  return request<Task>("/tasks", { method: "POST", body: JSON.stringify(input) });
}

export async function updateTask(id: number, input: Partial<TaskInput>): Promise<Task> {
  return request<Task>(`/tasks/${id}`, { method: "PATCH", body: JSON.stringify(input) });
}

export async function deleteTask(id: number): Promise<void> {
  await request(`/tasks/${id}`, { method: "DELETE" });
}

export async function completeTask(id: number): Promise<Task> {
  return request<Task>(`/tasks/${id}/complete`, { method: "POST" });
}

export async function uncompleteTask(id: number): Promise<Task> {
  return request<Task>(`/tasks/${id}/uncomplete`, { method: "POST" });
}

export async function listSubtasks(taskId: number): Promise<Subtask[]> {
  return request<Subtask[]>(`/tasks/${taskId}/subtasks`);
}

export async function createSubtask(
  taskId: number,
  input: { title: string; description?: string | null; position?: number; estimated_duration_minutes?: number | null },
): Promise<Subtask> {
  return request<Subtask>(`/tasks/${taskId}/subtasks`, { method: "POST", body: JSON.stringify(input) });
}

export async function updateSubtask(
  subtaskId: number,
  input: { title?: string; description?: string | null; position?: number; status?: string; estimated_duration_minutes?: number | null },
): Promise<Subtask> {
  return request<Subtask>(`/subtasks/${subtaskId}`, { method: "PATCH", body: JSON.stringify(input) });
}

export async function deleteSubtask(subtaskId: number): Promise<void> {
  await request(`/subtasks/${subtaskId}`, { method: "DELETE" });
}

export async function getAIStatus(): Promise<AIStatus> {
  return request<AIStatus>("/ai/status");
}

export async function getAIConfig(): Promise<AIConfig> {
  return request<AIConfig>("/ai/config");
}

export async function updateAIConfig(input: AIConfigInput): Promise<AIConfig> {
  return request<AIConfig>("/ai/config", { method: "PUT", body: JSON.stringify(input) });
}

export async function deleteAIConfig(): Promise<void> {
  await request("/ai/config", { method: "DELETE" });
}

export async function parseInbox(text: string): Promise<AIParseResponse> {
  return request<AIParseResponse>("/ai/parse-inbox", { method: "POST", body: JSON.stringify({ text }) });
}

export async function listConversations(): Promise<Conversation[]> {
  return request<Conversation[]>("/ai/conversations");
}

export async function getConversation(id: number): Promise<{ conversation: Conversation; messages: ChatMessage[] }> {
  return request<{ conversation: Conversation; messages: ChatMessage[] }>(`/ai/conversations/${id}`);
}

export async function deleteConversation(id: number): Promise<void> {
  await request(`/ai/conversations/${id}`, { method: "DELETE" });
}

export async function sendChatMessage(message: string, conversationId?: number): Promise<ChatResponse> {
  return request<ChatResponse>("/ai/chat", {
    method: "POST",
    body: JSON.stringify({ message, conversation_id: conversationId ?? null }),
  });
}

export async function applyAssistantActions(messageId: number): Promise<ApplyResponse> {
  return request<ApplyResponse>(`/ai/messages/${messageId}/apply`, { method: "POST" });
}

export async function dismissAssistantActions(messageId: number): Promise<ChatMessage> {
  return request<ChatMessage>(`/ai/messages/${messageId}/dismiss`, { method: "POST" });
}

export async function getRecommendNext(): Promise<{ task: Task | null; reason: string }> {
  return request<{ task: Task | null; reason: string }>("/ai/recommend-next");
}

export async function getDailyPlan(): Promise<DailyPlan> {
  return request<DailyPlan>("/ai/daily-plan");
}

export async function getRecoveryPlan(): Promise<RecoveryPlan> {
  return request<RecoveryPlan>("/ai/recovery-plan");
}

export async function getWeeklySummary(): Promise<WeeklySummary> {
  return request<WeeklySummary>("/ai/summary");
}

export async function breakdownTask(input: {
  task_id?: number;
  title?: string;
  description?: string | null;
}): Promise<BreakdownResponse> {
  return request<BreakdownResponse>("/ai/breakdown", { method: "POST", body: JSON.stringify(input) });
}

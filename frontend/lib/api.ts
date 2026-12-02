const TOKEN_KEY = "adhp_access_token";

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export interface User {
  id: number;
  email: string;
  display_name: string | null;
  timezone: string;
  created_at: string;
  updated_at: string | null;
}

export interface LoginResponse {
  user: User;
  access_token: string;
  token_type: string;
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
  if (!res.ok) {
    throw new Error(typeof data.detail === "string" ? data.detail : `Request failed with status ${res.status}`);
  }
  return data as T;
}

export async function register(input: { email: string; password: string; display_name?: string | null }): Promise<User> {
  const data = await request<User>("/auth/register", { method: "POST", body: JSON.stringify(input) });
  return data;
}

export async function login(input: { email: string; password: string }): Promise<LoginResponse> {
  const data = await request<LoginResponse>("/auth/login", { method: "POST", body: JSON.stringify(input) });
  setToken(data.access_token);
  return data;
}

export async function logout(): Promise<void> {
  await request("/auth/logout", { method: "POST" });
  clearToken();
}

export async function me(): Promise<User> {
  return request<User>("/auth/me");
}

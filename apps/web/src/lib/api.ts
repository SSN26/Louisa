export const CORE_API_URL =
  process.env.NEXT_PUBLIC_CORE_API_URL || "http://localhost:4000";
export const AI_ENGINE_URL =
  process.env.NEXT_PUBLIC_AI_ENGINE_URL || "http://localhost:8000";

const TOKEN_KEY = "louisa_access_token";
const USER_KEY = "louisa_user_profile";

export interface LouisaUser {
  id: string;
  email: string;
  fullName: string;
  role: string;
  preferredLanguage: string;
  mfaEnabled?: boolean;
  tenant?: {
    id: string;
    code: string;
    slug: string;
    name: string;
    primaryDiscipline: string;
    primaryColor?: string;
    currency?: string;
    accreditationRef?: string;
  } | null;
  department?: { id: string; code: string; name: string } | null;
  clientOrg?: { id: string; code: string; name: string } | null;
}

export function saveSession(token: string, user: LouisaUser) {
  if (typeof window === "undefined") return;
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function getStoredUser(): LouisaUser | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as LouisaUser;
  } catch {
    return null;
  }
}

export function clearSession() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export async function apiFetch<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${CORE_API_URL}${path}`, {
    ...options,
    headers,
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody?.message || `API request failed (${res.status})`);
  }
  return res.json();
}

export async function aiFetch<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(`${AI_ENGINE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...((options.headers as Record<string, string>) || {}),
    },
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody?.detail || `AI Engine failed (${res.status})`);
  }
  return res.json();
}

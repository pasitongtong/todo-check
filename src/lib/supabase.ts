import { createClient, type Session } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isBackendConfigured = Boolean(url && anonKey);

export const supabase = createClient(url || "http://localhost", anonKey || "anon", {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: "todo-auth" },
});

/** Domain used to turn a plain login ID into the email address Supabase Auth requires. */
export const ID_EMAIL_DOMAIN = "todo-app.example.com";

/** "hong123" -> "hong123@todo-app.example.com", "a@b.com" stays as it is */
export function loginIdToEmail(id: string): string {
  const trimmed = id.trim().toLowerCase();
  return trimmed.includes("@") ? trimmed : `${trimmed}@${ID_EMAIL_DOMAIN}`;
}

export function emailToLoginId(email?: string | null): string {
  if (!email) return "";
  return email.endsWith(`@${ID_EMAIL_DOMAIN}`) ? email.split("@")[0] : email;
}

export type { Session };

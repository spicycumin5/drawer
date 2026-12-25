import type { SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** Without these settings the app still works, keeping everything in this browser. */
export const hasAccounts = !!url && !!key;

let client: Promise<SupabaseClient> | null = null;
export function accountClient() {
  client ??= import("@supabase/supabase-js").then(({ createClient }) => createClient(url!, key!));
  client.catch(() => { client = null; });
  return client;
}

/** Turns a sign-in error into something a person can act on. */
export function explain(error: { code?: string; status?: number; message: string }) {
  const { code, status, message } = error;
  // Some replies carry only a message, without a code.
  if (code === "otp_disabled" || code === "signup_disabled" || code === "user_not_found" || /signups? not allowed/i.test(message))
    return "That email hasn't been invited yet. Ask the person who shared Drawer with you.";
  if (code === "otp_expired" || /expired or is invalid/i.test(message)) return "That code is wrong or has expired. Check it, or send a new one.";
  if (code === "email_address_not_authorized" || /not authorized/i.test(message)) return "Drawer can't send email to that address yet.";
  if (status === 429) return "Too many tries. Wait a minute, then try again.";
  if (code === "validation_failed" || code === "email_address_invalid") return "Check that the email address is complete.";
  return "Couldn't reach the sign-in service. Check your connection, then try again.";
}

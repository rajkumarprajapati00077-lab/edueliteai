// Google Analytics 4 helpers — measurement ID lives in index.html gtag tag.
// Only the Supabase user UUID (non-PII) is ever sent as user_id. Never email/name.
declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    dataLayer?: unknown[];
  }
}

export function setGaUserId(userId: string | null) {
  if (typeof window === "undefined" || typeof window.gtag !== "function") return;
  window.gtag("config", "G-12NSQY1SMQ", { user_id: userId ?? undefined });
}

export function trackGaEvent(name: string, params: Record<string, unknown> = {}) {
  if (typeof window === "undefined" || typeof window.gtag !== "function") return;
  window.gtag("event", name, params);
}

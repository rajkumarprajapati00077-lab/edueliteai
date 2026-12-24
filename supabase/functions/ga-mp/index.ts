// ga-mp — Google Analytics 4 Measurement Protocol relay (server-side events).
// Caller must send header x-ga-mp-secret matching GA_MP_CALLER_SECRET.
// GA_API_SECRET is created by raj in GA4 (Admin > Data streams > Measurement
// Protocol API secrets) and pasted into Supabase Secrets — never in chat/repo.
// Until GA_API_SECRET exists this returns 503 {ready:false}; no event is faked.
const MEASUREMENT_ID = Deno.env.get("GA_MEASUREMENT_ID") ?? "G-12NSQY1SMQ";
const API_SECRET = Deno.env.get("GA_API_SECRET") ?? "";
const CALLER_SECRET = Deno.env.get("GA_MP_CALLER_SECRET") ?? "";
const ALLOWED = new Set(["pro_activated", "payment_verified", "signup_completed", "copy_check_completed"]);
const PII_KEYS = new Set(["email", "name", "phone", "mobile", "utr", "password"]);

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

Deno.serve(async (req) => {
  if (req.method === "GET") return json({ ready: Boolean(API_SECRET), measurement_id: MEASUREMENT_ID });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!CALLER_SECRET || req.headers.get("x-ga-mp-secret") !== CALLER_SECRET) {
    return json({ error: "unauthorized" }, 401);
  }
  if (!API_SECRET) return json({ ready: false, error: "GA_API_SECRET not set in Supabase Secrets" }, 503);

  let payload: { user_id?: string; client_id?: string; event?: string; params?: Record<string, unknown> };
  try { payload = await req.json(); } catch { return json({ error: "invalid_json" }, 400); }
  const event = String(payload.event ?? "");
  if (!ALLOWED.has(event)) return json({ error: "event_not_allowed", allowed: [...ALLOWED] }, 400);
  const userId = String(payload.user_id ?? "");
  if (userId && !/^[0-9a-f-]{36}$/i.test(userId)) return json({ error: "user_id_must_be_uuid" }, 400);
  const params: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(payload.params ?? {})) {
    if (!PII_KEYS.has(k.toLowerCase())) params[k] = v;
  }
  const body = {
    client_id: String(payload.client_id ?? userId ?? crypto.randomUUID()),
    ...(userId ? { user_id: userId } : {}),
    events: [{ name: event, params }],
  };
  const res = await fetch(
    `https://www.google-analytics.com/mp/collect?measurement_id=${MEASUREMENT_ID}&api_secret=${API_SECRET}`,
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) },
  );
  return json({ sent: res.ok, ga_status: res.status }, res.ok ? 200 : 502);
});

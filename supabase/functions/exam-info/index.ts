// Exam info — free approach (migrated off Lovable gateway + Firecrawl,
// 23 Dec 2026). No Firecrawl key needed: this function fetches the
// institute's own public announcement pages directly (same official URLs
// as before; robots.txt checked 23 Dec 2026 — ICSI/ICMAI allow /, ICAI
// has no robots.txt), strips HTML to text, and distills it with the
// shared free-provider chain. 6h in-memory cache per isolate, so the
// institutes see at most a handful of polite, identified requests.
// If the fetch or every AI slot fails, a clearly-marked static fallback
// (fallback: true, official announcements link) is returned instead of
// an error, and it is NOT server-cached so the next call retries live.
// Frontend contract preserved exactly:
//   GET ?exam=<name> (Authorization: Bearer <user JWT>)
//   -> JSON { source, exam, next_attempt_label, next_attempt_iso,
//             confidence, news: [{title, date?, summary, url?}], cached? }
//   errors -> JSON { error } (401/400)
// Keys only in Supabase Edge Function secrets.
import { createClient } from "npm:@supabase/supabase-js@2";
// ---- INLINED from supabase/functions/_shared/ai.ts (single-file Management API deploy; keep in sync) ----
// EduEliteAI shared AI provider chain (Fix 3, 23 Dec 2026).
//
// Free-tier providers only, keys ONLY from Supabase Edge Function secrets.
// A provider joins the chain only when its secret(s) exist at runtime, so
// adding a key in the Supabase dashboard activates it with no code change.
//
// Tutor chain (Gemini quota is protected for Copy Checker vision, so
// non-Gemini providers go first; Gemini is the safety net and becomes the
// only/first provider automatically when no other key exists):
//   legacy AI_* slot -> NVIDIA NIM -> Z.AI -> Groq -> Cloudflare ->
//   OpenRouter :free -> Vaaya -> CLōD -> Runcrate -> legacy AI_FALLBACK_*
//   slot -> Gemini Flash-Lite -> Kilo free (opt-in, see below) ->
//   Pollinations Classic (no key, LAST RESORT only, see below)
// Vision chain (Copy Checker):
//   Gemini dedicated copy-check key -> Gemini tutor keys (fallback) ->
//   OpenRouter Nemotron VL :free -> NVIDIA NIM VL -> Z.AI GLM-4.6V-Flash ->
//   Cloudflare vision -> Vaaya Gemma vision
//
// New slots from raj's awesome-free-llm-apis repo (verified 23 Dec 2026,
// report FREE-API-HUB-23DEC.md). All dormant until raj adds the key:
//   VAAYA_API_KEY    -> 200K tokens/day + 30 RPM free (reset midnight IST),
//                       DeepSeek V4.1 Flash text / Gemma 4 26B vision.
//                       Terms: 18+ account holder, "free while we can
//                       afford it" — fallback, never sole provider.
//   CLOD_API_KEY     -> 50 req + 200K tokens/day free, hard per-request
//                       caps 8K input / 2K output tokens enforced below so
//                       a free request can never bill. Use a $0 sandbox
//                       key + enable zero-retention in CLōD project
//                       settings. 16+ only with guardian consent.
//   RUNCRATE_API_KEY -> weekly free allowance (size unpublished — check
//                       dashboard), GLM-5.3-Flash. Keep "Extra usage" OFF
//                       and no credit loaded so exhaustion stops, never
//                       bills. 13-17 allowed with guardian permission.
//   Kilo free models -> anonymous (no key) OR KILO_API_KEY for per-account
//                       limit. DEFAULT OFF: set KILO_ENABLED=1 (or add
//                       KILO_API_KEY) to switch on. Why opt-in: Kilo terms
//                       require 18+, and its current free models are
//                       NVIDIA "trial use only" endpoints that log prompts
//                       — tutor chat only, NEVER student copies/personal
//                       data, so it is deliberately absent from the vision
//                       chain. KILO_DISABLED=1 kills it again.
//
// Gemini key slots (raj added 3 keys, 23 Dec 2026; rotation on 429/quota):
//   GEMINI_API_KEY + GEMINI_API_KEY_2  -> tutor/all other features (rotated)
//   GEMINI_API_KEY_3                   -> RESERVED for Copy Checking only;
//      tutor chain never touches it, so copy-check quota stays protected.
//   COPY_CHECKER_GEMINI_KEY (optional) -> if set, it becomes the dedicated
//      copy-check key instead of GEMINI_API_KEY_3.
// Provider ids carry the secret NAME (never the value), e.g.
// "gemini[GEMINI_API_KEY_3]", so function_logs show exactly which key slot
// answered or failed.
// Raw PDF input is Gemini-only; other vision providers take images. The
// live frontend already renders PDF pages to JPEG images before calling
// copy-checker, so fallbacks still work for PDF uploads from the site.
//
// NOTE on deployment: the Supabase Management API deploys one file body per
// function, so every AI function (chat, copy-checker, quiz-generator,
// planner, chapter-summary, linkage, exam-info) contains an inlined copy
// of this module (generated, marked INLINED). This file is the canonical
// source; when editing it, regenerate every inlined copy and redeploy all
// seven functions so they never drift apart.
//
// Model IDs can be overridden per provider via secrets (no code change):
//   GEMINI_MODEL, GEMINI_VISION_MODEL, NVIDIA_MODEL, NVIDIA_VISION_MODEL,
//   ZAI_MODEL, ZAI_VISION_MODEL, GROQ_MODEL, CLOUDFLARE_MODEL,
//   CLOUDFLARE_VISION_MODEL, OPENROUTER_MODEL, OPENROUTER_VISION_MODEL,
//   VAAYA_MODEL, VAAYA_VISION_MODEL, CLOD_MODEL, RUNCRATE_MODEL, KILO_MODEL,
//   AI_MODEL (legacy slot), AI_FALLBACK_MODEL (legacy fallback slot),
//   POLLINATIONS_MODEL (no-key slot). Set POLLINATIONS_DISABLED=1 to switch
//   the no-key slot off without a redeploy.
//
// Pollinations Classic (added 23 Dec 2026, raj's "sab free me" order): the
// official no-signup/no-key tier at text.pollinations.ai (APIDOCS in
// github.com/pollinations/pollinations). Limits per IP: one text request at
// a time, at least 45s apart, max 100 replies/day (reset 00:00 UTC), prompt
// <=16,000 chars, reply <=1,500 tokens; beyond that HTTP 402. Best-effort,
// no uptime guarantee. CRITICAL: the limit is per IP, and every student
// request leaves from this edge function's egress IP, so ALL students share
// ONE 100/day, 1-per-45s bucket. This is an emergency bridge so the tutor
// answers before raj adds Gemini/NVIDIA keys — it sits LAST in the chain,
// after every keyed provider, and must never become the primary. We respect
// the limit as-is: no IP rotation, no retry hammering (ToS bans evading
// rate limits).

export type AIPart =
  | { type: "text"; text: string }
  | { type: "image"; mime: string; dataB64: string }
  | { type: "pdf"; dataB64: string; name?: string };

export type AIMessage = {
  role: "system" | "user" | "assistant";
  content: string | AIPart[];
};

export type Provider = {
  id: string;
  label: string;
  kind: "gemini" | "openai";
  baseUrl: string; // chat-completions URL for kind=openai; API root for gemini
  apiKey: string;
  model: string;
  supportsPdf: boolean;
  // No-key/limited providers (Pollinations Classic):
  noAuth?: boolean; // send no Authorization header at all
  noStream?: boolean; // answer non-streaming, wrap into SSE for the frontend
  promptCharLimit?: number; // trim history to fit this many prompt chars
  replyTokenCap?: number; // never ask for more output tokens than this
  timeoutFloorMs?: number; // minimum per-attempt timeout (slow pacing)
};

export const ERR_LIMIT =
  "Today's free AI limit has been reached. Please try again tomorrow. " +
  "(Today's free AI limit is over — please try again tomorrow.)";
export const ERR_USER_LIMIT =
  "You have reached your free limit for today. Please try again tomorrow. " +
  "(Your free limit for today is over — please try again tomorrow.)";
export const ERR_PDF =
  "PDF checking is not available right now. Please upload a photo (JPG/PNG) of your answer copy, " +
  "or try again after some time. " +
  "(PDF checking is temporarily unavailable — please upload photos instead.)";
export const ERR_NO_KEYS =
  "AI is being set up right now. Please try again after some time. " +
  "(AI is being set up — please try again shortly.)";

const env = (k: string): string | undefined => {
  const v = (globalThis as any).Deno?.env?.get(k);
  return v && String(v).trim() ? String(v).trim() : undefined;
};

// ---------- provider construction ----------

function legacyChatUrl(rawBase: string): string {
  const base = rawBase.replace(/\/+$/, "");
  if (base.endsWith("/chat/completions")) return base;
  if (base.includes("generativelanguage.googleapis.com") && !base.includes("/openai")) {
    return "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";
  }
  if (/\/v\d+(beta)?$/.test(base) || base.endsWith("/openai") || base.endsWith("/paas/v4")) {
    return base + "/chat/completions";
  }
  return base + "/v1/chat/completions";
}

function guessModelFromHost(url: string): string {
  if (url.includes("openrouter")) return "openrouter/free";
  if (url.includes("groq")) return "openai/gpt-oss-120b";
  if (url.includes("generativelanguage")) return "gemini-3.5-flash-lite";
  if (url.includes("z.ai")) return "glm-4.7-flash";
  if (url.includes("nvidia")) return "meta/llama-3.3-70b-instruct";
  if (url.includes("cloudflare")) return "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
  return "gpt-4o-mini";
}

function legacyProvider(
  id: string,
  keyName: string,
  baseName: string,
  modelName: string,
): Provider | null {
  const apiKey = env(keyName);
  const base = env(baseName);
  if (!apiKey || !base) return null;
  const url = legacyChatUrl(base);
  return {
    id,
    label: id,
    kind: "openai",
    baseUrl: url,
    apiKey,
    model: env(modelName) ?? guessModelFromHost(url),
    supportsPdf: false,
  };
}

function openaiProvider(
  id: string,
  keyName: string,
  url: string,
  model: string,
): Provider | null {
  const apiKey = env(keyName);
  if (!apiKey) return null;
  return { id, label: id, kind: "openai", baseUrl: url, apiKey, model, supportsPdf: false };
}

function geminiProvider(model: string, keyName: string): Provider | null {
  const apiKey = env(keyName);
  if (!apiKey) return null;
  return {
    id: `gemini[${keyName}]`,
    label: `gemini[${keyName}]`,
    kind: "gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    apiKey,
    model,
    supportsPdf: true,
  };
}

// Tutor/other features rotate over these two keys only. GEMINI_API_KEY_3 is
// deliberately absent: it is reserved for Copy Checking (see header).
const TUTOR_GEMINI_KEYS = ["GEMINI_API_KEY", "GEMINI_API_KEY_2"];

function tutorGeminiProviders(model: string): Provider[] {
  const slots = present(TUTOR_GEMINI_KEYS.map((k) => geminiProvider(model, k)));
  // Rotate the starting key minute by minute so both keys share the load;
  // a 429/quota failure still fails over to the next key in the chain.
  if (slots.length > 1 && Math.floor(Date.now() / 60000) % 2 === 1) slots.reverse();
  return slots;
}

// Copy Checking: dedicated key first (COPY_CHECKER_GEMINI_KEY if raj sets it,
// else GEMINI_API_KEY_3), then the tutor keys as emergency fallback so a
// copy is never stuck just because the dedicated key hit its daily quota.
function copyCheckerGeminiProviders(model: string): Provider[] {
  const dedicated = env("COPY_CHECKER_GEMINI_KEY")
    ? "COPY_CHECKER_GEMINI_KEY"
    : "GEMINI_API_KEY_3";
  return present(
    [dedicated, ...TUTOR_GEMINI_KEYS].map((k) => geminiProvider(model, k)),
  );
}

function cloudflareProvider(model: string): Provider | null {
  const apiKey = env("CLOUDFLARE_API_TOKEN");
  const account = env("CLOUDFLARE_ACCOUNT_ID");
  if (!apiKey || !account) return null;
  return {
    id: "cloudflare",
    label: "cloudflare",
    kind: "openai",
    baseUrl:
      `https://api.cloudflare.com/client/v4/accounts/${account}/ai/v1/chat/completions`,
    apiKey,
    model,
    supportsPdf: false,
  };
}

// Official no-key tier; joins the tutor chain last unless switched off.
// Model id from GET https://text.pollinations.ai/models (anonymous tier,
// verified 23 Dec 2026); the catalog rotates, so POLLINATIONS_MODEL can
// override without a code change.
function pollinationsProvider(): Provider | null {
  if (env("POLLINATIONS_DISABLED")) return null;
  return {
    id: "pollinations",
    label: "pollinations",
    kind: "openai",
    baseUrl: "https://text.pollinations.ai/openai",
    apiKey: "",
    model: env("POLLINATIONS_MODEL") ?? "openai-fast",
    supportsPdf: false,
    noAuth: true,
    noStream: true,
    promptCharLimit: 15000, // official cap is 16,000 chars; keep headroom
    replyTokenCap: 1500,
    timeoutFloorMs: 90000, // a request may wait ~45s for its free slot
  };
}

// CLōD free tier: 50 req + 200K tokens/day, but a request over the
// 8K-input / 2K-output caps can bill if credit exists — enforce both caps
// here (prompt trim ~24K chars ≈ 8K tokens with headroom) so free stays free.
function clodProvider(): Provider | null {
  const apiKey = env("CLOD_API_KEY");
  if (!apiKey) return null;
  return {
    id: "clod",
    label: "clod",
    kind: "openai",
    baseUrl: "https://api.clod.io/v1/chat/completions",
    apiKey,
    model: env("CLOD_MODEL") ?? "clod/gemma-4-31b-it",
    supportsPdf: false,
    promptCharLimit: 24000,
    replyTokenCap: 2000,
  };
}

// Kilo free models (opt-in only, see header): anonymous when no key, or
// per-account limit when KILO_API_KEY is set. Tutor text only — never in
// the vision chain (NVIDIA trial terms + prompt logging).
function kiloProvider(): Provider | null {
  if (env("KILO_DISABLED")) return null;
  const apiKey = env("KILO_API_KEY");
  if (!apiKey && !env("KILO_ENABLED")) return null;
  return {
    id: "kilo",
    label: "kilo",
    kind: "openai",
    baseUrl: "https://ai-gateway.kilo.ai/api/v1/chat/completions",
    apiKey: apiKey ?? "",
    model: env("KILO_MODEL") ?? "nvidia/nemotron-3-ultra-550b-a55b:free",
    supportsPdf: false,
    noAuth: !apiKey,
  };
}

const present = (list: (Provider | null)[]): Provider[] =>
  list.filter((p): p is Provider => p !== null);

export function buildTutorChain(): Provider[] {
  return present([
    // Already-configured legacy slot first: if raj's existing key works,
    // the tutor is alive immediately, before any new signup.
    legacyProvider("legacy", "AI_API_KEY", "AI_BASE_URL", "AI_MODEL"),
    openaiProvider(
      "nvidia",
      "NVIDIA_API_KEY",
      "https://integrate.api.nvidia.com/v1/chat/completions",
      env("NVIDIA_MODEL") ?? "meta/llama-3.3-70b-instruct",
    ),
    openaiProvider(
      "zai",
      "ZAI_API_KEY",
      "https://api.z.ai/api/paas/v4/chat/completions",
      env("ZAI_MODEL") ?? "glm-4.7-flash",
    ),
    openaiProvider(
      "groq",
      "GROQ_API_KEY",
      "https://api.groq.com/openai/v1/chat/completions",
      env("GROQ_MODEL") ?? "openai/gpt-oss-120b",
    ),
    cloudflareProvider(env("CLOUDFLARE_MODEL") ?? "@cf/meta/llama-3.3-70b-instruct-fp8-fast"),
    openaiProvider(
      "openrouter",
      "OPENROUTER_API_KEY",
      "https://openrouter.ai/api/v1/chat/completions",
      env("OPENROUTER_MODEL") ?? "google/gemma-4-31b-it:free",
    ),
    // New free slots (23 Dec 2026, dormant until raj adds keys; see header).
    openaiProvider(
      "vaaya",
      "VAAYA_API_KEY",
      "https://vaaya.ai/api/llm/v1/chat/completions",
      env("VAAYA_MODEL") ?? "deepseek/deepseek-v4.1-flash:free",
    ),
    clodProvider(),
    openaiProvider(
      "runcrate",
      "RUNCRATE_API_KEY",
      "https://api.runcrate.ai/v1/chat/completions",
      env("RUNCRATE_MODEL") ?? "zai-org/GLM-5.3-Flash",
    ),
    legacyProvider("legacy-fallback", "AI_FALLBACK_API_KEY", "AI_FALLBACK_BASE_URL", "AI_FALLBACK_MODEL"),
    // Gemini near-last for chat (non-Gemini volume first), rotating over
    // GEMINI_API_KEY + GEMINI_API_KEY_2; GEMINI_API_KEY_3 is reserved for
    // Copy Checking and never used here.
    ...tutorGeminiProviders(env("GEMINI_MODEL") ?? "gemini-3.5-flash-lite"),
    // Opt-in no-key slot (KILO_ENABLED=1 or KILO_API_KEY; see header).
    kiloProvider(),
    // LAST RESORT, no key: shared per-IP bucket (see header). Only reached
    // when every keyed provider is missing or has failed.
    pollinationsProvider(),
  ]);
}

export function buildVisionChain(): Provider[] {
  return present([
    // Dedicated copy-check key first, tutor keys as fallback (see header).
    ...copyCheckerGeminiProviders(
      env("GEMINI_VISION_MODEL") ?? env("GEMINI_MODEL") ?? "gemini-3.5-flash-lite",
    ),
    openaiProvider(
      "openrouter",
      "OPENROUTER_API_KEY",
      "https://openrouter.ai/api/v1/chat/completions",
      env("OPENROUTER_VISION_MODEL") ?? "nvidia/nemotron-3.5-super-vl:free",
    ),
    openaiProvider(
      "nvidia",
      "NVIDIA_API_KEY",
      "https://integrate.api.nvidia.com/v1/chat/completions",
      env("NVIDIA_VISION_MODEL") ?? "nvidia/nemotron-3.5-super-vl-120b-a12b",
    ),
    openaiProvider(
      "zai",
      "ZAI_API_KEY",
      "https://api.z.ai/api/paas/v4/chat/completions",
      env("ZAI_VISION_MODEL") ?? "glm-4.6v-flash",
    ),
    cloudflareProvider(env("CLOUDFLARE_VISION_MODEL") ?? "@cf/meta/llama-4-scout-17b-16e-instruct"),
    // Last vision fallback: Vaaya free Gemma vision (dormant until key).
    // Kilo is deliberately NOT here — its free endpoints log prompts
    // (NVIDIA trial terms); student copies never go there.
    openaiProvider(
      "vaaya",
      "VAAYA_API_KEY",
      "https://vaaya.ai/api/llm/v1/chat/completions",
      env("VAAYA_VISION_MODEL") ?? "google/gemma-4-26b-a4b-it:free",
    ),
  ]);
}

// ---------- payload mapping ----------

function toOpenAIMessages(messages: AIMessage[]): unknown[] {
  return messages.map((m) => {
    if (typeof m.content === "string") return { role: m.role, content: m.content };
    return {
      role: m.role,
      content: m.content.map((p) =>
        p.type === "text"
          ? { type: "text", text: p.text }
          : p.type === "image"
            ? { type: "image_url", image_url: { url: `data:${p.mime};base64,${p.dataB64}` } }
            : { type: "text", text: "[PDF attachment omitted: provider cannot read PDF]" }
      ),
    };
  });
}

function toGeminiPayload(
  messages: AIMessage[],
  opts: CallOpts,
): Record<string, unknown> {
  const system = messages.filter((m) => m.role === "system")
    .map((m) => (typeof m.content === "string" ? m.content : ""))
    .join("\n\n");
  const contents = messages.filter((m) => m.role !== "system").map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: typeof m.content === "string"
      ? [{ text: m.content }]
      : m.content.map((p) =>
          p.type === "text"
            ? { text: p.text }
            : {
                inline_data: {
                  mime_type: p.type === "pdf" ? "application/pdf" : p.mime,
                  data: p.dataB64,
                },
              }
        ),
  }));
  const generationConfig: Record<string, unknown> = {
    temperature: opts.temperature ?? 0.4,
    maxOutputTokens: opts.maxTokens ?? 4096,
  };
  if (opts.jsonSchema) {
    generationConfig.responseMimeType = "application/json";
    generationConfig.responseSchema = toGeminiSchema(opts.jsonSchema);
  }
  const payload: Record<string, unknown> = { contents, generationConfig };
  if (system) payload.systemInstruction = { parts: [{ text: system }] };
  return payload;
}

// Gemini REST schema dialect: uppercase types, no additionalProperties.
function toGeminiSchema(s: any): any {
  if (!s || typeof s !== "object") return s;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(s)) {
    if (k === "additionalProperties") continue;
    if (k === "type" && typeof v === "string") out.type = v.toUpperCase();
    else if (k === "properties" && v && typeof v === "object") {
      out.properties = Object.fromEntries(
        Object.entries(v as Record<string, unknown>).map(([pk, pv]) => [pk, toGeminiSchema(pv)]),
      );
    } else if (k === "items") out.items = toGeminiSchema(v);
    else out[k] = v;
  }
  return out;
}

// ---------- calling ----------

export type CallOpts = {
  maxTokens?: number;
  temperature?: number;
  jsonSchema?: Record<string, unknown>;
  jsonSchemaName?: string;
  timeoutMs?: number; // per provider attempt
  deadlineMs?: number; // overall budget across the chain
};

export type AITextResult = { text: string; provider: string; model: string };

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

function providerHeaders(p: Provider): Record<string, string> {
  const h: Record<string, string> = { "Content-Type": "application/json" };
  if (p.kind === "gemini") h["x-goog-api-key"] = p.apiKey;
  else if (!p.noAuth) h["Authorization"] = `Bearer ${p.apiKey}`;
  if (p.id === "openrouter") {
    h["HTTP-Referer"] = "https://edueliteai.site.je";
    h["X-Title"] = "EduEliteAI";
  }
  return h;
}

// Fit messages into a provider's prompt-char budget: keep the system
// prompt, then the most recent turns that fit; the final user message is
// always kept (truncated only if it alone busts the budget).
function fitMessages(messages: AIMessage[], limit: number): AIMessage[] {
  const size = (m: AIMessage) =>
    typeof m.content === "string" ? m.content.length : JSON.stringify(m.content).length;
  const system = messages.filter((m) => m.role === "system");
  const rest = messages.filter((m) => m.role !== "system");
  let budget = limit - system.reduce((n, m) => n + size(m), 0);
  const kept: AIMessage[] = [];
  for (let i = rest.length - 1; i >= 0; i--) {
    const s = size(rest[i]);
    if (s <= budget) {
      kept.unshift(rest[i]);
      budget -= s;
    } else if (kept.length === 0 && typeof rest[i].content === "string" && budget > 200) {
      kept.unshift({ ...rest[i], content: (rest[i].content as string).slice(-(budget - 200)) });
      budget = 0;
    }
  }
  return [...system, ...kept];
}

async function callProviderText(
  p: Provider,
  messages: AIMessage[],
  opts: CallOpts,
): Promise<string> {
  const timeoutMs = Math.max(opts.timeoutMs ?? 60000, p.timeoutFloorMs ?? 0);
  if (p.promptCharLimit) messages = fitMessages(messages, p.promptCharLimit);
  if (p.kind === "gemini") {
    const resp = await fetchWithTimeout(
      `${p.baseUrl}/models/${p.model}:generateContent`,
      {
        method: "POST",
        headers: providerHeaders(p),
        body: JSON.stringify(toGeminiPayload(messages, opts)),
      },
      timeoutMs,
    );
    if (!resp.ok) throw new Error(`${p.id} HTTP ${resp.status}`);
    const data = await resp.json();
    const text = (data?.candidates?.[0]?.content?.parts ?? [])
      .map((part: any) => part?.text ?? "")
      .join("");
    if (!text.trim()) throw new Error(`${p.id} empty response`);
    return text;
  }

  const baseBody: Record<string, unknown> = {
    model: p.model,
    messages: toOpenAIMessages(messages),
    temperature: opts.temperature ?? 0.4,
    max_tokens: Math.min(opts.maxTokens ?? 4096, p.replyTokenCap ?? Infinity),
  };
  const attempts: Record<string, unknown>[] = [];
  if (opts.jsonSchema) {
    attempts.push({
      ...baseBody,
      response_format: {
        type: "json_schema",
        json_schema: { name: opts.jsonSchemaName ?? "result", strict: true, schema: opts.jsonSchema },
      },
    });
    // Some free providers reject response_format; retry plain with the
    // schema described in-prompt (caller already asks for JSON-only).
    attempts.push(baseBody);
  } else {
    attempts.push(baseBody);
  }

  let lastErr: Error = new Error(`${p.id} failed`);
  for (const body of attempts) {
    const resp = await fetchWithTimeout(
      p.baseUrl,
      { method: "POST", headers: providerHeaders(p), body: JSON.stringify(body) },
      timeoutMs,
    );
    if (!resp.ok) {
      lastErr = new Error(`${p.id} HTTP ${resp.status}`);
      if (resp.status === 400 && attempts.length > 1) continue;
      throw lastErr;
    }
    const raw = await resp.text();
    let data: any = null;
    try { data = JSON.parse(raw); } catch { /* plain-text answer */ }
    const content = data?.choices?.[0]?.message?.content;
    const text = typeof content === "string"
      ? content
      : Array.isArray(content)
        ? content.map((c: any) => c?.text ?? "").join("")
        : data === null
          ? raw // no-key endpoint may answer plain text
          : "";
    if (!text.trim()) throw new Error(`${p.id} empty response`);
    return text;
  }
  throw lastErr;
}

// Try each provider in order; fail over on 429/5xx/timeout/empty/bad JSON.
// `validate` (optional) can reject a text result to force the next provider.
export async function callAIText(
  chain: Provider[],
  messages: AIMessage[],
  opts: CallOpts = {},
  validate?: (text: string) => boolean,
): Promise<AITextResult> {
  const deadline = Date.now() + (opts.deadlineMs ?? 180000);
  let lastErr: unknown = null;
  for (const p of chain) {
    if (Date.now() > deadline) break;
    try {
      const text = await callProviderText(p, messages, opts);
      if (validate && !validate(text)) throw new Error(`${p.id} invalid output`);
      console.log("AI provider ok:", p.id, p.model);
      countUsage(p.id);
      return { text, provider: p.id, model: p.model };
    } catch (e) {
      lastErr = e;
      console.error("AI provider failed:", p.id, e instanceof Error ? e.message : e);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("All AI providers failed");
}

// ---------- streaming (normalized to OpenAI-style SSE for the frontend) ----------

export type AIStreamResult = {
  stream: ReadableStream<Uint8Array>;
  provider: string;
  model: string;
};

export async function callAIStream(
  chain: Provider[],
  messages: AIMessage[],
  opts: CallOpts = {},
): Promise<AIStreamResult> {
  const deadline = Date.now() + (opts.deadlineMs ?? 120000);
  let lastErr: unknown = null;
  for (const p of chain) {
    if (Date.now() > deadline) break;
    try {
      if (p.noStream) {
        // e.g. Pollinations Classic: one non-streaming call, re-emitted in
        // the exact SSE shape the Chat page parses.
        const text = await callProviderText(p, messages, opts);
        console.log("AI stream provider ok:", p.id, p.model);
        countUsage(p.id);
        const enc = new TextEncoder();
        const stream = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(
              enc.encode(
                `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\n`,
              ),
            );
            controller.enqueue(enc.encode("data: [DONE]\n\n"));
            controller.close();
          },
        });
        return { stream, provider: p.id, model: p.model };
      }
      const resp = p.kind === "gemini"
        ? await fetchWithTimeout(
            `${p.baseUrl}/models/${p.model}:streamGenerateContent?alt=sse`,
            {
              method: "POST",
              headers: providerHeaders(p),
              body: JSON.stringify(toGeminiPayload(messages, opts)),
            },
            opts.timeoutMs ?? 30000,
          )
        : await fetchWithTimeout(
            p.baseUrl,
            {
              method: "POST",
              headers: providerHeaders(p),
              body: JSON.stringify({
                model: p.model,
                stream: true,
                messages: toOpenAIMessages(
                  p.promptCharLimit ? fitMessages(messages, p.promptCharLimit) : messages,
                ),
                temperature: opts.temperature ?? 0.4,
                max_tokens: Math.min(opts.maxTokens ?? 4096, p.replyTokenCap ?? Infinity),
              }),
            },
            opts.timeoutMs ?? 30000,
          );
      if (!resp.ok || !resp.body) throw new Error(`${p.id} HTTP ${resp.status}`);
      console.log("AI stream provider ok:", p.id, p.model);
      countUsage(p.id);
      return { stream: normalizeSSE(resp.body, p.kind), provider: p.id, model: p.model };
    } catch (e) {
      lastErr = e;
      console.error("AI stream provider failed:", p.id, e instanceof Error ? e.message : e);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("All AI providers failed");
}

// Re-emit any provider's SSE as: data: {"choices":[{"delta":{"content":..}}]}
// lines ending with data: [DONE] — exactly what the live Chat page parses.
function normalizeSSE(
  body: ReadableStream<Uint8Array>,
  kind: "gemini" | "openai",
): ReadableStream<Uint8Array> {
  const reader = body.getReader();
  const dec = new TextDecoder();
  const enc = new TextEncoder();
  let buf = "";
  const emit = (controller: ReadableStreamDefaultController<Uint8Array>, text: string) => {
    if (text) {
      controller.enqueue(
        enc.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\n`),
      );
    }
  };
  const handleLine = (
    controller: ReadableStreamDefaultController<Uint8Array>,
    line: string,
  ) => {
    const t = line.trim();
    if (!t.startsWith("data:")) return;
    const payload = t.slice(5).trim();
    if (!payload || payload === "[DONE]") return;
    try {
      const j = JSON.parse(payload);
      if (kind === "gemini") {
        const text = (j?.candidates?.[0]?.content?.parts ?? [])
          .map((part: any) => part?.text ?? "")
          .join("");
        emit(controller, text);
      } else {
        const delta = j?.choices?.[0]?.delta;
        const text = typeof delta?.content === "string" ? delta.content : "";
        emit(controller, text);
      }
    } catch { /* partial JSON line: frontend tolerates, we just skip */ }
  };
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { done, value } = await reader.read();
        if (done) {
          if (buf) handleLine(controller, buf);
          controller.enqueue(enc.encode("data: [DONE]\n\n"));
          controller.close();
          return;
        }
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) handleLine(controller, line);
      } catch (e) {
        console.error("AI stream read error", e);
        try {
          controller.enqueue(enc.encode("data: [DONE]\n\n"));
          controller.close();
        } catch { /* already closed */ }
      }
    },
    cancel() {
      reader.cancel().catch(() => {});
    },
  });
}

// ---------- usage counters (service-role PostgREST; fail-open) ----------

function restHeaders(): Record<string, string> | null {
  const url = env("SUPABASE_URL");
  const key = env("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return null;
  return { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
}

export function countUsage(providerId: string): void {
  const url = env("SUPABASE_URL");
  const headers = restHeaders();
  if (!url || !headers) return;
  fetch(`${url}/rest/v1/rpc/increment_ai_usage`, {
    method: "POST",
    headers,
    body: JSON.stringify({ p_provider: providerId }),
  }).catch((e) => console.error("ai_usage count failed", e));
}

export async function checkUserDailyCap(
  userId: string,
  feature: string,
  cap: number,
): Promise<boolean> {
  const url = env("SUPABASE_URL");
  const headers = restHeaders();
  if (!url || !headers) return true; // fail open: never block on counter errors
  try {
    const day = new Date().toISOString().slice(0, 10);
    const resp = await fetch(
      `${url}/rest/v1/ai_user_usage?user_id=eq.${userId}&feature=eq.${feature}&day=eq.${day}&select=count`,
      { headers },
    );
    if (!resp.ok) return true;
    const rows = await resp.json();
    return (rows?.[0]?.count ?? 0) < cap;
  } catch {
    return true;
  }
}

export function bumpUserUsage(userId: string, feature: string): void {
  const url = env("SUPABASE_URL");
  const headers = restHeaders();
  if (!url || !headers) return;
  fetch(`${url}/rest/v1/rpc/increment_ai_user_usage`, {
    method: "POST",
    headers,
    body: JSON.stringify({ p_user: userId, p_feature: feature }),
  }).catch((e) => console.error("ai_user_usage bump failed", e));
}

// ---------- loose JSON parsing for vision results ----------

export function parseJsonLoose(text: string): any | null {
  const cleaned = text.replace(/```(?:json)?/gi, "").trim();
  const start = cleaned.indexOf("{");
  if (start < 0) return null;
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(cleaned.slice(start, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}
// ---- END INLINED _shared/ai.ts ----

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

// Per-user daily cap on cache-miss AI calls (fail-open, same as chat).
const EXAM_INFO_DAILY_CAP_PER_USER = 40;

async function requireUser(req: Request): Promise<{ userId: string } | Response> {
  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);
  const token = authHeader.slice("Bearer ".length);
  const supa = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!);
  const { data, error } = await supa.auth.getUser(token);
  if (error || !data?.user) return json({ error: "Unauthorized" }, 401);
  return { userId: data.user.id };
}

const SOURCES: Record<string, { label: string; urls: string[] }> = {
  CA: {
    label: "ICAI",
    urls: [
      "https://www.icai.org/post/announcements",
      "https://www.icai.org/category/students-announcements",
    ],
  },
  CS: {
    label: "ICSI",
    urls: [
      "https://www.icsi.edu/student/announcements/",
      "https://www.icsi.edu/home/",
    ],
  },
  CMA: {
    label: "ICMAI",
    urls: [
      "https://icmai.in/icmai/news/index.php",
      "https://icmai.in/studentswebsite/",
    ],
  },
};

// Simple in-memory cache (per-isolate) — resets on cold start, ~6h TTL
const cache = new Map<string, { at: number; data: unknown }>();
const TTL = 6 * 60 * 60 * 1000;

const trackForExam = (exam: string): "CA" | "CS" | "CMA" => {
  const u = exam.toUpperCase();
  if (u.startsWith("CS")) return "CS";
  if (u.startsWith("CMA")) return "CMA";
  return "CA";
};

function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, n) => {
      const code = Number(n);
      return code > 31 && code < 0x110000 ? String.fromCodePoint(code) : " ";
    });
}

function htmlToText(html: string): string {
  const noBlocks = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ");
  const text = noBlocks
    .replace(/<\/(p|div|li|tr|h[1-6]|section|article)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  return decodeEntities(text)
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter((line) => line.length > 2)
    .join("\n");
}

// Real announcement links from the page, so the AI cites actual URLs
// instead of inventing them. Same-host links with meaningful text only.
function extractLinks(html: string, pageUrl: string): { text: string; url: string }[] {
  const out: { text: string; url: string }[] = [];
  const seen = new Set<string>();
  const re = /<a\s[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null && out.length < 40) {
    try {
      const abs = new URL(decodeEntities(m[1]), pageUrl);
      if (!/^https?:$/.test(abs.protocol)) continue;
      if (abs.hostname !== new URL(pageUrl).hostname) continue;
      const text = decodeEntities(m[2].replace(/<[^>]+>/g, " "))
        .replace(/\s+/g, " ").trim();
      if (text.length < 12 || text.length > 200) continue;
      const key = abs.href;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ text, url: abs.href });
    } catch { /* skip malformed href */ }
  }
  return out;
}

async function fetchPage(url: string): Promise<{ text: string; links: { text: string; url: string }[] }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const r = await fetch(url, {
      headers: {
        "User-Agent": "EduEliteAI/1.0 (+https://edueliteai.site.je) exam-info announcements reader",
        "Accept": "text/html,application/xhtml+xml",
      },
      signal: ctrl.signal,
      redirect: "follow",
    });
    if (!r.ok) {
      console.error("exam-info fetch failed:", url, r.status);
      return { text: "", links: [] };
    }
    const html = (await r.text()).slice(0, 800000);
    return { text: htmlToText(html), links: extractLinks(html, url) };
  } catch (e) {
    console.error("exam-info fetch error:", url, e instanceof Error ? e.message : e);
    return { text: "", links: [] };
  } finally {
    clearTimeout(timer);
  }
}

const schema = {
  type: "object",
  additionalProperties: false,
  properties: {
    next_attempt_label: {
      type: "string",
      description: "Short label for the next attempt the student should target, e.g. 'May 2026' or 'June 2026'.",
    },
    next_attempt_iso: {
      type: "string",
      description: "ISO date (YYYY-MM-DD) of the FIRST exam day of that attempt window. If unknown, return an empty string.",
    },
    confidence: { type: "string", enum: ["high", "medium", "low"] },
    news: {
      type: "array",
      maxItems: 5,
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          title: { type: "string" },
          date: { type: "string" },
          summary: { type: "string" },
          url: { type: "string" },
        },
        required: ["title", "summary"],
      },
    },
  },
  required: ["next_attempt_label", "next_attempt_iso", "confidence", "news"],
};

function sanitize(parsed: any, allowedHosts: Set<string>): any | null {
  if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.news)) return null;
  const news = parsed.news
    .filter((n: any) => n && typeof n.title === "string" && n.title.trim() &&
      typeof n.summary === "string" && n.summary.trim())
    .slice(0, 5)
    .map((n: any) => {
      const item: any = { title: n.title.trim(), summary: n.summary.trim() };
      if (typeof n.date === "string" && n.date.trim()) item.date = n.date.trim();
      // Only keep URLs that really point at the institute — never let a
      // hallucinated link reach a student.
      if (typeof n.url === "string") {
        try {
          const u = new URL(n.url);
          if (allowedHosts.has(u.hostname)) item.url = u.href;
        } catch { /* drop bad url */ }
      }
      return item;
    });
  const iso = typeof parsed.next_attempt_iso === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(parsed.next_attempt_iso)
    ? parsed.next_attempt_iso
    : "";
  return {
    next_attempt_label: typeof parsed.next_attempt_label === "string"
      ? parsed.next_attempt_label.trim()
      : "",
    next_attempt_iso: iso,
    confidence: ["high", "medium", "low"].includes(parsed.confidence)
      ? parsed.confidence
      : "low",
    news,
  };
}

function fallbackResult(src: { label: string; urls: string[] }, exam: string) {
  return {
    source: src.label,
    exam,
    next_attempt_label: "",
    next_attempt_iso: "",
    confidence: "low",
    fallback: true,
    news: [{
      title: `${src.label} announcements — official page par dekho`,
      summary: "The live feed could not be loaded right now. Please check the official institute page for the latest exam dates and announcements.",
      url: src.urls[0],
    }],
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const auth = await requireUser(req);
    if (auth instanceof Response) return auth;

    const url = new URL(req.url);
    const examRaw = url.searchParams.get("exam") ?? "CA Final";
    const exam = examRaw.slice(0, 100).replace(/[^\w\s().-]/g, "");
    if (!exam) return json({ error: "Invalid exam" }, 400);
    const track = trackForExam(exam);
    const src = SOURCES[track];

    const cacheKey = `${track}::${exam}`;
    const hit = cache.get(cacheKey);
    if (hit && Date.now() - hit.at < TTL) {
      return json({ ...(hit.data as object), cached: true });
    }

    if (!(await checkUserDailyCap(auth.userId, "exam-info", EXAM_INFO_DAILY_CAP_PER_USER))) {
      return json(fallbackResult(src, exam));
    }

    const pages = await Promise.all(src.urls.map(fetchPage));
    const rawText = pages.map((p) => p.text).filter(Boolean).join("\n\n---\n\n");
    const links = pages.flatMap((p) => p.links).slice(0, 40);
    const allowedHosts = new Set(src.urls.map((u) => new URL(u).hostname));

    if (rawText.trim().length < 200) {
      console.error("exam-info: institute pages returned no usable text for", track);
      return json(fallbackResult(src, exam));
    }

    // Head-keep the page text: announcements sit at the top, and the
    // no-key slot's prompt budget is ~15k chars.
    const linkBlock = links.length
      ? "\n\nLINKS (use these exact URLs for news items when they match):\n" +
        links.map((l) => `- ${l.text} :: ${l.url}`).join("\n").slice(0, 2500)
      : "";
    const raw = rawText.slice(0, 11000) + linkBlock;

    const sys = `You are an Indian professional-exam analyst. From the institute pages below, identify (a) the NEXT upcoming exam attempt window for "${exam}" (e.g. "May 2026", "Dec 2026", "June 2026") with its first exam date if you can find it, and (b) up to 5 recent student-facing news / announcement headlines (admit cards, results, schedule, syllabus). Be conservative — if a date is not clearly stated, set confidence to "low" and leave next_attempt_iso empty. Only use URLs from the LINKS list; never invent a URL. Today is ${new Date().toISOString().slice(0, 10)}.`;

    const chain = buildTutorChain();
    if (chain.length === 0) {
      console.error("exam-info: no AI providers configured");
      return json(fallbackResult(src, exam));
    }

    try {
      const result = await callAIText(
        chain,
        [
          { role: "system", content: sys },
          { role: "user", content: raw + "\n\nReturn ONLY compact JSON matching the schema — no markdown, no extra text." },
        ],
        { maxTokens: 2048, timeoutMs: 90000, deadlineMs: 180000, jsonSchema: schema, jsonSchemaName: "emit_exam_info" },
        (text) => sanitize(parseJsonLoose(text), allowedHosts) !== null,
      );
      const distilled = sanitize(parseJsonLoose(result.text), allowedHosts);
      if (!distilled) throw new Error("distill returned unusable shape");
      const out = { source: src.label, exam, ...distilled };
      cache.set(cacheKey, { at: Date.now(), data: out });
      bumpUserUsage(auth.userId, "exam-info");
      return json(out);
    } catch (e) {
      console.error("exam-info distill failed (all providers):", e);
      return json(fallbackResult(src, exam));
    }
  } catch (e) {
    console.error("exam-info error", e);
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
});

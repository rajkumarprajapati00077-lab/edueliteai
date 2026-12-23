// Copy Checker — ICAI-strict evaluation + queue (23 Dec 2026, raj's order).
// Contract: POST { paper, questionPaper, answerCopy } ->
//   { result } inline when the queue is empty (old contract, unchanged), or
//   202 { queued, job_id, position } when busy; poll { action:"status",
//   job_id } for position/result. Internal { action:"process" } worker is
//   service-role only. Files: { name, type, data } or { name,
//   type:"image/jpeg", pages:[...] } (frontend PDF shape).
// Gemini keys: GEMINI_API_KEY_3 reserved for copy checking (or
// COPY_CHECKER_GEMINI_KEY if set), tutor keys GEMINI_API_KEY/_2 fallback.
// Keys only in Edge Function secrets; logs show key slot names, never values.
import { createClient } from "npm:@supabase/supabase-js@2";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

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
  "Aaj ki free AI limit khatm ho gayi hai. Kal phir try karo. " +
  "(Today's free AI limit is over — please try again tomorrow.)";
export const ERR_USER_LIMIT =
  "Aaj ke liye aapki free limit khatm ho gayi hai. Kal phir try karo. " +
  "(Your free limit for today is over — please try again tomorrow.)";
export const ERR_PDF =
  "PDF check abhi available nahi hai. Answer copy ki photo (JPG/PNG) upload " +
  "karke try karo, ya thodi der baad phir try karo. " +
  "(PDF checking is temporarily unavailable — please upload photos instead.)";
export const ERR_NO_KEYS =
  "AI abhi setup ho raha hai. Thodi der baad phir try karo. " +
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

// Copy Checker queue (23 Dec 2026, raj's order): quality over speed, ICAI
// marking discipline, and when many requests come they wait in a queue
// instead of failing. Design:
//   submit  -> validate, store files in private bucket, enqueue row.
//              If the queue is empty the job is claimed and checked inline
//              and the old contract { result } returns unchanged. If busy,
//              202 { queued, job_id, position } returns and the frontend
//              polls { action: "status", job_id }.
//   status  -> owner-only job status/position/result; also kicks the worker
//              if pending work is sitting idle (self-healing sweeper).
//   process -> internal worker (service-role bearer only): claims the
//              oldest pending job, checks it, then self-invokes for the
//              next one. Strictly sequential: one copy at a time, which
//              respects the dedicated Gemini key's rate limits.
// pg_cron/pg_net are available but not installed; the self-invocation chain
// plus status-poll kicks cover processing without storing secrets in the DB.
// Stale 'processing' rows are recycled by claim_copy_check_job (8 min).

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

type UploadFile = { name?: string; type: string; data?: string; pages?: string[] };

const MAX_DATA_CHARS = 14_000_000; // unchanged per-file cap
const MAX_PAGES_PER_FILE = 12; // matches frontend pdfToImages default
const MAX_PAGE_CHARS = 4_000_000;
const MAX_TOTAL_CHARS = 28_000_000;
const MAX_QUEUE_PENDING = 50; // abuse guard; beyond this, honest Hinglish 429
const QUEUE_BUCKET = "copy-check-queue";

function okFile(f: any): f is UploadFile {
  if (!f || typeof f.type !== "string") return false;
  if (Array.isArray(f.pages)) {
    return /^image\/(png|jpeg|webp)$/.test(f.type) &&
      f.pages.length >= 1 && f.pages.length <= MAX_PAGES_PER_FILE &&
      f.pages.every((p: any) => typeof p === "string" && p.length > 0 && p.length < MAX_PAGE_CHARS);
  }
  return typeof f.data === "string" && f.data.length > 0 && f.data.length < MAX_DATA_CHARS &&
    (f.type === "application/pdf" || /^image\/(png|jpeg|webp)$/.test(f.type));
}

function fileParts(f: UploadFile): AIPart[] {
  if (Array.isArray(f.pages)) {
    return f.pages.map((dataB64) => ({ type: "image" as const, mime: f.type, dataB64 }));
  }
  if (f.type === "application/pdf") {
    return [{ type: "pdf", dataB64: f.data!, name: f.name || "file.pdf" }];
  }
  return [{ type: "image", mime: f.type, dataB64: f.data! }];
}

function totalChars(f: UploadFile): number {
  return Array.isArray(f.pages)
    ? f.pages.reduce((n, p) => n + p.length, 0)
    : (f.data?.length ?? 0);
}

const schema = {
  type: "object",
  additionalProperties: false,
  required: ["readable", "total_obtained", "total_max", "percentage", "result", "summary", "questions", "presentation", "advice"],
  properties: {
    readable: { type: "boolean" },
    total_obtained: { type: "number" },
    total_max: { type: "number" },
    percentage: { type: "number" },
    result: { type: "string", enum: ["Pass", "Fail", "Unreadable"] },
    summary: { type: "string" },
    questions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["number", "topic", "obtained", "max", "verdict", "points", "examiner_note", "ideal_approach"],
        properties: {
          number: { type: "string" },
          topic: { type: "string" },
          obtained: { type: "number" },
          max: { type: "number" },
          verdict: { type: "string", enum: ["correct", "partial", "wrong", "unanswered"] },
          points: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["text", "status", "marks"],
              properties: {
                text: { type: "string" },
                status: { type: "string", enum: ["right", "wrong", "missing"] },
                marks: { type: "number" },
              },
            },
          },
          examiner_note: { type: "string" },
          ideal_approach: { type: "string" },
        },
      },
    },
    presentation: { type: "string" },
    advice: { type: "array", items: { type: "string" } },
  },
};

function validResult(parsed: any): boolean {
  return !!parsed && typeof parsed === "object" &&
    typeof parsed.readable === "boolean" &&
    typeof parsed.total_obtained === "number" &&
    typeof parsed.total_max === "number" &&
    typeof parsed.percentage === "number" &&
    ["Pass", "Fail", "Unreadable"].includes(parsed.result) &&
    typeof parsed.summary === "string" &&
    Array.isArray(parsed.questions) &&
    typeof parsed.presentation === "string" &&
    Array.isArray(parsed.advice);
}

// ICAI examiner instructions (raj, 23 Dec 2026): follow ICAI checking
// instructions strictly, jo galat hai wo galat hai, jo sahi hai uska proper
// evaluation aur right procedure, time kitna bhi lage quality pehle.
function examinerInstructions(paper: string): string {
  return `You are a senior examiner appointed by ICAI / ICSI / ICMAI for "${paper}", evaluating exactly as the institute's examiners do, following the institute's official Suggested Answers and marking scheme discipline. You are strict, precise and honest — a student's real exam result depends on your marks being true, not kind.

NON-NEGOTIABLE MARKING RULES:
1. Jo galat hai, wo galat hai. A wrong concept, wrong provision, wrong figure or wrong conclusion earns ZERO for that point. Never give sympathy marks, grace marks, or marks for effort, length, handwriting or good intention. Never inflate to encourage the student.
2. Jo sahi hai, uska pura evaluation karo. Every correct step, working note, formula, journal entry, computation, provision citation and conclusion earns its step marks exactly as the ICAI marking scheme splits them (half-mark steps where the scheme does). A correct alternative method earns full marks. A wrong final figure with correct method earns step marks, and a carry-forward error is penalised only once, never repeatedly.
3. Marks only for what is actually written and visible in the copy. Never assume the student "meant" something, never award marks for content you cannot read, never guess a figure. Illegible = not awarded, and say so.
4. Read the whole question paper first: every question number, sub-part (a, b, c, i, ii) and its marks. Respect "attempt any" choices — count only the best qualifying attempts, exactly as ICAI does; extra attempts beyond the choice earn nothing. Map each answer to its question even if written out of order. Unattempted = 0. If the paper has MCQs with negative marking, apply it exactly as printed on the question paper.
5. Theory / law answers: marks only for the correct provision (Section / Rule / Ind AS / AS / SA / GST / Companies Act citation), correct analysis applied to the given facts, and a clear conclusion. A missing or wrong conclusion loses its marks even if the provision is right. CS answers need provisions/case law; CMA answers need cost concepts and correct formats.
6. Presentation as per ICAI norms: proper formats (statements, schedules, ledger, computation tables), numbered working notes with assumptions stated, headings, units (Rs, %, years), underlined keywords, rough work separated. Assess it honestly in "presentation" — what ICAI examiners would reward and what they would penalise.
7. For EVERY question, list the individual marking points: each point the student got right (status "right", with the exact marks awarded for it), each error (status "wrong", 0 marks, and the text must state plainly what is wrong and what the correct position is), and each expected marking-scheme point absent from the answer (status "missing", 0 marks). Points' marks must add up exactly to "obtained" for that question. "obtained" must never exceed "max".
8. In "examiner_note" for every question: state plainly where marks were cut and why, in examiner language — no sugar-coating, no generic praise.
9. In "ideal_approach" for every question: give the right procedure step by step as per the ICAI Suggested Answer — the correct provision/formula, the working-note sequence, the computation flow and the correct final answer/conclusion — so the student can rewrite the answer correctly. For fully correct answers, confirm the procedure was right and note any presentation improvement.
10. Arithmetic discipline: total_obtained = exact sum of per-question obtained; total_max = paper maximum (usually 100); percentage = total_obtained / total_max x 100, rounded to 2 decimals. Recheck your addition before answering. Pass = 40% in this paper. verdict per question: "correct" only if full or near-full marks with no material error, "partial" if some marking points earned, "wrong" if attempted but no material marking point earned, "unanswered" if not attempted.
11. Take all the time needed. Read every page carefully before marking. Accuracy is more important than speed.
12. If either file is unreadable, set readable=false, result "Unreadable", explain exactly what could not be read in summary, empty questions, totals 0. Never guess an evaluation.
13. "advice": specific, paper-wise improvements tied to the actual errors found (concepts to revise, presentation fixes, attempt strategy) — no generic motivational lines.
Write plain sentences, no markdown. Use simple English mixed with the technical terms as written in the paper.
Return ONLY one JSON object matching this schema, no other text: ${JSON.stringify(schema)}`;
}

async function evaluateCopy(
  paper: string,
  questionPaper: UploadFile,
  answerCopy: UploadFile,
): Promise<{ parsed: any; provider: string }> {
  const chainAll = buildVisionChain();
  if (chainAll.length === 0) throw new Error("NO_KEYS");
  const hasPdf = questionPaper.type === "application/pdf" || answerCopy.type === "application/pdf";
  const chain = hasPdf ? chainAll.filter((p) => p.supportsPdf) : chainAll;
  if (chain.length === 0) throw new Error("PDF_UNAVAILABLE");
  console.log(
    "copy-checker chain:",
    chain.map((p) => p.id).join(" -> "),
  );

  const messages: AIMessage[] = [
    { role: "system", content: examinerInstructions(paper) },
    {
      role: "user",
      content: [
        { type: "text", text: `PAPER: ${paper}\nQUESTION PAPER:` },
        ...fileParts(questionPaper),
        { type: "text", text: "STUDENT ANSWER COPY:" },
        ...fileParts(answerCopy),
        {
          type: "text",
          text: "Evaluate this copy now as the official ICAI examiner. Strict marking: wrong is wrong, correct steps get their full step marks, and show the right procedure for every question.",
        },
      ],
    },
  ];

  const result = await callAIText(
    chain,
    messages,
    {
      maxTokens: 16384,
      temperature: 0.1,
      jsonSchema: schema as unknown as Record<string, unknown>,
      jsonSchemaName: "checked_copy",
      timeoutMs: 140000,
      deadlineMs: 280000,
    },
    (text) => validResult(parseJsonLoose(text)),
  );
  const parsed = parseJsonLoose(result.text);
  if (!validResult(parsed)) throw new Error("INVALID_RESULT");
  return { parsed, provider: result.provider };
}

// Process one already-claimed job. Returns the result string on success;
// throws with a student-safe message on failure (job row updated here).
async function processJob(admin: any, job: any): Promise<string> {
  console.log("copy-checker processing job", job.id, "attempt", job.attempts + 1);
  try {
    const { data: blob, error: dlErr } = await admin.storage
      .from(QUEUE_BUCKET)
      .download(job.storage_path);
    if (dlErr || !blob) throw new Error("UPLOAD_LOST");
    const payload = JSON.parse(await blob.text());
    const { parsed, provider } = await evaluateCopy(
      job.paper,
      payload.questionPaper,
      payload.answerCopy,
    );
    if (!parsed.readable) {
      throw new Error(parsed.summary || "Files were not readable. Upload clearer scans.");
    }
    parsed.paper = job.paper;
    parsed.checked_at = new Date().toISOString();
    const result = JSON.stringify(parsed);
    await admin.from("copy_checks").insert({ user_id: job.user_id, paper: job.paper, result });
    await admin.from("copy_check_queue").update({
      status: "done",
      result,
      error: null,
      finished_at: new Date().toISOString(),
    }).eq("id", job.id);
    await admin.storage.from(QUEUE_BUCKET).remove([job.storage_path]);
    bumpUserUsage(job.user_id, "copy-checker");
    console.log("copy-checker job done", job.id, "via", provider);
    return result;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("copy-checker job failed", job.id, msg);
    // Provider/quota failures get one automatic retry via the queue;
    // unreadable/invalid copies fail honestly without burning the free check.
    const retryable = !/not readable|clearer scans|INVALID_RESULT|UPLOAD_LOST/.test(msg);
    if (retryable && job.attempts < 1) {
      await admin.from("copy_check_queue").update({
        status: "pending",
        started_at: null,
        attempts: job.attempts + 1,
      }).eq("id", job.id);
      throw new Error("QUEUED_RETRY");
    }
    const studentMsg = msg === "NO_KEYS" || msg === "PDF_UNAVAILABLE"
      ? ERR_PDF
      : /not readable|clearer scans/.test(msg)
        ? msg
        : msg === "INVALID_RESULT"
          ? "The AI could not evaluate this copy. Try clearer scans."
          : ERR_LIMIT;
    await admin.from("copy_check_queue").update({
      status: "failed",
      error: studentMsg,
      finished_at: new Date().toISOString(),
    }).eq("id", job.id);
    await admin.storage.from(QUEUE_BUCKET).remove([job.storage_path]).catch(() => {});
    throw new Error(studentMsg);
  }
}

// Fire-and-forget self-invocation so the queue keeps moving after this
// request ends. EdgeRuntime.waitUntil keeps the isolate alive for it.
function kickWorker(): void {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return;
  const p = fetch(`${url}/functions/v1/copy-checker`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ action: "process" }),
  }).catch((e) => console.error("copy-checker kick failed", e));
  (globalThis as any).EdgeRuntime?.waitUntil?.(p);
}

async function queuePosition(admin: any, job: any): Promise<number> {
  if (job.status === "processing") return 0;
  if (job.status !== "pending") return 0;
  const { count: ahead } = await admin
    .from("copy_check_queue")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending")
    .lt("created_at", job.created_at);
  const { count: processing } = await admin
    .from("copy_check_queue")
    .select("id", { count: "exact", head: true })
    .eq("status", "processing");
  return (ahead ?? 0) + (processing ?? 0) + 1;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const auth = req.headers.get("Authorization") ?? "";
    if (!auth.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);
    const token = auth.slice(7);
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const body = await req.json().catch(() => ({}));

    // Internal worker: service-role bearer only, never a user JWT.
    if (body?.action === "process") {
      if (token !== Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")) {
        return json({ error: "Unauthorized" }, 401);
      }
      const { data: claimed, error } = await admin.rpc("claim_copy_check_job", { p_job: null });
      if (error) {
        console.error("claim failed", error);
        return json({ error: "claim failed" }, 500);
      }
      const job = claimed?.[0];
      if (!job) return json({ processed: 0 });
      try {
        await processJob(admin, job);
      } catch {
        // Job row already carries status/error; keep the chain moving.
      }
      const { count: pending } = await admin
        .from("copy_check_queue")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending");
      if ((pending ?? 0) > 0) kickWorker();
      return json({ processed: 1 });
    }

    const { data: u } = await admin.auth.getUser(token);
    if (!u?.user) return json({ error: "Unauthorized" }, 401);
    const userId = u.user.id;

    // Queue status polling (owner only).
    if (body?.action === "status") {
      if (typeof body.job_id !== "string") return json({ error: "job_id required" }, 400);
      const { data: job } = await admin
        .from("copy_check_queue")
        .select("*")
        .eq("id", body.job_id)
        .eq("user_id", userId)
        .maybeSingle();
      if (!job) return json({ error: "Job not found" }, 404);
      if (job.status === "pending") kickWorker(); // sweeper: never sit idle
      return json({
        status: job.status,
        position: await queuePosition(admin, job),
        result: job.status === "done" ? job.result : undefined,
        error: job.status === "failed" ? job.error : undefined,
      });
    }

    // ---- submit ----
    // Existing business rule, preserved exactly: 1 free check per user.
    const { count } = await admin.from("copy_checks").select("id", { count: "exact", head: true }).eq("user_id", userId);
    if ((count ?? 0) >= 1) return json({ error: "Your free check is used. Upgrade to Pro to continue.", pro: true }, 403);

    const { paper, questionPaper, answerCopy } = body;
    if (
      typeof paper !== "string" || !paper || paper.length > 200 ||
      !okFile(questionPaper) || !okFile(answerCopy) ||
      totalChars(questionPaper) + totalChars(answerCopy) > MAX_TOTAL_CHARS
    ) {
      return json({ error: "Upload the question paper, your answer copy and select a paper." }, 400);
    }
    if (buildVisionChain().length === 0) return json({ error: ERR_NO_KEYS }, 503);

    // One active job per user: resubmits return the existing job.
    const { data: active } = await admin
      .from("copy_check_queue")
      .select("*")
      .eq("user_id", userId)
      .in("status", ["pending", "processing"])
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (active) {
      return json(
        { queued: true, job_id: active.id, status: active.status, position: await queuePosition(admin, active) },
        202,
      );
    }

    const { count: pendingCount } = await admin
      .from("copy_check_queue")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending");
    if ((pendingCount ?? 0) >= MAX_QUEUE_PENDING) {
      return json(
        { error: "Abhi checking ki line bahut lambi hai. Thodi der baad try karo. (The checking queue is full — please try again shortly.)" },
        429,
      );
    }

    const { data: job, error: insErr } = await admin
      .from("copy_check_queue")
      .insert({ user_id: userId, paper, status: "pending" })
      .select("*")
      .single();
    if (insErr || !job) {
      console.error("enqueue failed", insErr);
      return json({ error: "Something went wrong." }, 500);
    }
    const storagePath = `${job.id}.json`;
    const { error: upErr } = await admin.storage
      .from(QUEUE_BUCKET)
      .upload(storagePath, JSON.stringify({ questionPaper, answerCopy }), {
        contentType: "application/json",
        upsert: true,
      });
    if (upErr) {
      console.error("queue upload failed", upErr);
      await admin.from("copy_check_queue").update({
        status: "failed",
        error: "Upload save nahi hua. Dobara try karo.",
        finished_at: new Date().toISOString(),
      }).eq("id", job.id);
      return json({ error: "Upload save nahi hua. Dobara try karo. (Upload could not be saved — please retry.)" }, 500);
    }
    await admin.from("copy_check_queue").update({ storage_path: storagePath }).eq("id", job.id);
    job.storage_path = storagePath;

    // Fast path: queue empty -> claim own job and check inline, returning
    // the exact old contract { result }. Busy -> 202 + polling.
    const { data: claimed } = await admin.rpc("claim_copy_check_job", { p_job: job.id });
    const mine = claimed?.[0];
    if (mine && mine.id === job.id) {
      try {
        const result = await processJob(admin, mine);
        return json({ result });
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Something went wrong.";
        if (msg === "QUEUED_RETRY") {
          kickWorker();
          const { data: fresh } = await admin.from("copy_check_queue").select("*").eq("id", job.id).single();
          return json(
            { queued: true, job_id: job.id, status: fresh?.status ?? "pending", position: fresh ? await queuePosition(admin, fresh) : 1 },
            202,
          );
        }
        return json({ error: msg }, msg === ERR_LIMIT ? 429 : msg === ERR_PDF ? 503 : 422);
      }
    }

    kickWorker();
    return json(
      { queued: true, job_id: job.id, status: "pending", position: await queuePosition(admin, job) },
      202,
    );
  } catch (e) {
    console.error(e);
    return json({ error: "Something went wrong." }, 500);
  }
});

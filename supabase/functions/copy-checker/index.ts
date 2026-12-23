// Copy Checker — free-provider vision chain (Fix 3, 23 Dec 2026).
// Frontend contract preserved from the Lovable-gateway version:
//   POST { paper, questionPaper, answerCopy }  (via supabase.functions.invoke)
//   file = { name, type, data: base64 }                 (photo or raw PDF)
//        | { name, type: "image/jpeg", pages: [base64] } (live frontend
//          renders PDF pages to JPEGs — the old backend rejected this shape,
//          which broke PDF uploads; it is accepted now, no frontend change)
//   success -> JSON { result: "<JSON string>" } and a copy_checks row insert
//   errors  -> JSON { error } (+ { pro: true } on the free-check limit)
// Chain: Gemini Flash-Lite -> OpenRouter VL :free -> NVIDIA NIM VL ->
// Z.AI GLM-4.6V-Flash -> Cloudflare vision. Raw PDF is Gemini-only; if
// Gemini is unavailable for a raw PDF, a clean retry/photo message returns
// instead of a garbage evaluation. Keys only in Edge Function secrets.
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
//   OpenRouter :free -> legacy AI_FALLBACK_* slot -> Gemini Flash-Lite ->
//   Pollinations Classic (no key, LAST RESORT only, see below)
// Vision chain (Copy Checker):
//   Gemini Flash-Lite -> OpenRouter Nemotron VL :free -> NVIDIA NIM VL ->
//   Z.AI GLM-4.6V-Flash -> Cloudflare vision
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

function geminiProvider(model: string): Provider | null {
  const apiKey = env("GEMINI_API_KEY");
  if (!apiKey) return null;
  return {
    id: "gemini",
    label: "gemini",
    kind: "gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    apiKey,
    model,
    supportsPdf: true,
  };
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
    legacyProvider("legacy-fallback", "AI_FALLBACK_API_KEY", "AI_FALLBACK_BASE_URL", "AI_FALLBACK_MODEL"),
    // Gemini near-last for chat: its free quota is reserved for Copy Checker.
    geminiProvider(env("GEMINI_MODEL") ?? "gemini-3.5-flash-lite"),
    // LAST RESORT, no key: shared per-IP bucket (see header). Only reached
    // when every keyed provider is missing or has failed.
    pollinationsProvider(),
  ]);
}

export function buildVisionChain(): Provider[] {
  return present([
    geminiProvider(env("GEMINI_VISION_MODEL") ?? env("GEMINI_MODEL") ?? "gemini-3.5-flash-lite"),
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
                messages: toOpenAIMessages(messages),
                temperature: opts.temperature ?? 0.4,
                max_tokens: opts.maxTokens ?? 4096,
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

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

type UploadFile = { name?: string; type: string; data?: string; pages?: string[] };

const MAX_DATA_CHARS = 14_000_000; // unchanged per-file cap
const MAX_PAGES_PER_FILE = 12; // matches frontend pdfToImages default
const MAX_PAGE_CHARS = 4_000_000;
const MAX_TOTAL_CHARS = 28_000_000;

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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const auth = req.headers.get("Authorization") ?? "";
    if (!auth.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: u } = await admin.auth.getUser(auth.slice(7));
    if (!u?.user) return json({ error: "Unauthorized" }, 401);

    // Existing business rule, preserved exactly: 1 free check per user.
    const { count } = await admin.from("copy_checks").select("id", { count: "exact", head: true }).eq("user_id", u.user.id);
    if ((count ?? 0) >= 1) return json({ error: "Your free check is used. Upgrade to Pro to continue.", pro: true }, 403);

    const { paper, questionPaper, answerCopy } = await req.json();
    if (
      typeof paper !== "string" || !paper || paper.length > 200 ||
      !okFile(questionPaper) || !okFile(answerCopy) ||
      totalChars(questionPaper) + totalChars(answerCopy) > MAX_TOTAL_CHARS
    ) {
      return json({ error: "Upload the question paper, your answer copy and select a paper." }, 400);
    }

    const chainAll = buildVisionChain();
    if (chainAll.length === 0) return json({ error: ERR_NO_KEYS }, 503);

    const hasPdf = questionPaper.type === "application/pdf" || answerCopy.type === "application/pdf";
    const chain = hasPdf ? chainAll.filter((p) => p.supportsPdf) : chainAll;
    if (chain.length === 0) return json({ error: ERR_PDF }, 503);

    const instructions = `You are a senior examiner appointed by ICAI / ICSI / ICMAI for "${paper}", with 20 years of evaluation experience, and a caring teacher.
Evaluate the student's answer copy strictly against the uploaded question paper, exactly as an official examiner does using the institute's Suggested Answers / marking scheme:
1. Read the whole question paper first. Note every question number, sub-part (a, b, c, i, ii) and its marks. Respect "attempt any" choices — only count the best qualifying attempts.
2. Locate each answer in the copy and map it to its question number even if written out of order. Unattempted = 0.
3. Step marking: award marks per correct step, working note, formula, journal entry, computation, and final answer. A wrong final figure still earns step marks for correct method. Carry-forward errors are penalised only once.
4. Theory / law: marks for correct provision (Section / Rule / Ind AS / AS / SA / SEBI / GST / Companies Act citation), analysis of facts, and a clear conclusion. Missing conclusion loses marks. CS answers need case law / provisions; CMA answers need cost concepts and formats.
5. Presentation: proper formats (ledger, statements, schedules), working notes, underlined keywords, units.
6. Be strict but fair — never inflate. Do not award marks for content you cannot actually see.
For every question list the individual marking points: what the student got right (status "right" with marks awarded), errors (status "wrong", 0 marks) and expected points absent from the answer (status "missing", 0 marks). Points' marks must add up to "obtained".
total_obtained = sum of obtained; total_max = paper maximum (usually 100). Pass needs 40%.
If either file is unreadable, set readable=false, result "Unreadable", explain in summary, and return empty questions. Never guess.
Write plain sentences, no markdown.
Return ONLY one JSON object matching this schema, no other text: ${JSON.stringify(schema)}`;

    const messages: AIMessage[] = [
      { role: "system", content: instructions },
      {
        role: "user",
        content: [
          { type: "text", text: `PAPER: ${paper}\nQUESTION PAPER:` },
          ...fileParts(questionPaper),
          { type: "text", text: "STUDENT ANSWER COPY:" },
          ...fileParts(answerCopy),
          { type: "text", text: "Evaluate this copy now as the official examiner." },
        ],
      },
    ];

    let parsed: any;
    try {
      const result = await callAIText(
        chain,
        messages,
        {
          maxTokens: 8192,
          temperature: 0.2,
          jsonSchema: schema as unknown as Record<string, unknown>,
          jsonSchemaName: "checked_copy",
          timeoutMs: 120000,
          deadlineMs: 300000,
        },
        (text) => validResult(parseJsonLoose(text)),
      );
      parsed = parseJsonLoose(result.text);
    } catch (e) {
      console.error("copy-checker: all providers failed", e);
      return hasPdf ? json({ error: ERR_PDF }, 503) : json({ error: ERR_LIMIT }, 429);
    }

    if (!validResult(parsed)) {
      return json({ error: "The AI could not evaluate this copy. Try clearer scans." }, 502);
    }
    if (!parsed.readable) {
      return json({ error: parsed.summary || "Files were not readable. Upload clearer scans." }, 422);
    }

    parsed.paper = paper;
    parsed.checked_at = new Date().toISOString();
    const result = JSON.stringify(parsed);
    await admin.from("copy_checks").insert({ user_id: u.user.id, paper, result });
    bumpUserUsage(u.user.id, "copy-checker");
    return json({ result });
  } catch (e) {
    console.error(e);
    return json({ error: "Something went wrong." }, 500);
  }
});

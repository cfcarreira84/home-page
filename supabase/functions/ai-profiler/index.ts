/**
 * Supabase Edge Function: `ai-profiler` (v2.0.0 - Caminho A: Prompt Privado)
 * Substitui o webhook legado do Make.com por execução direta Deno/TS -> Prompt Privado -> Gemini API -> Telemetria V2.
 *
 * IMPORTANTE (Repositório Público):
 *   Nenhum system prompt editorial ou dado biográfico privado deve ficar hardcoded neste arquivo.
 *   O system prompt é carregado em runtime do banco privado (`public.ai_profiler_config` via RLS + service_role)
 *   ou, como fallback, do Secret `AI_PROFILER_SYSTEM_PROMPT`.
 *
 * Variáveis/Secrets no Supabase (NUNCA commitar valores):
 * - GEMINI_API_KEY (obrigatório; aceita fallback GEMINI_KEY)
 * - SUPABASE_URL (injetado pelo runtime do Supabase)
 * - SUPABASE_SERVICE_ROLE_KEY (injetado pelo runtime; necessário para ler `ai_profiler_config` e gravar telemetria)
 * - AI_PROFILER_SYSTEM_PROMPT (fallback opcional se `ai_profiler_config` estiver vazia)
 * - AI_PROFILER_CONFIG_TABLE (opcional: default `ai_profiler_config`)
 * - AI_PROFILER_TABLE (opcional: default `ai_profiler_telemetry`)
 * - GEMINI_MODELS (opcional: lista separada por vírgula; default `gemini-2.5-flash,gemini-2.5-flash-lite,gemini-2.0-flash`)
 * - ALLOWED_ORIGINS (opcional: origens CORS adicionais separadas por vírgula)
 */

export type SupportedLang = "pt" | "en" | "zh";

export interface ProfilerRequestPayload {
  prompt: string;
  lang: SupportedLang;
  source: string;
  chipId: number | null;
}

export interface ProfilerResponsePayload {
  analise_fit: string;
  cases_relacionados: string[];
  mensagem_conclusao: string;
}

export const MAX_PROMPT_LENGTH = 8000;
export const MIN_PROMPT_LENGTH = 3;
export const DEFAULT_GEMINI_MODELS = [
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
  "gemini-2.0-flash",
];

const DEFAULT_ORIGINS = [
  "https://cfcarreira.com.br",
  "https://www.cfcarreira.com.br",
  "https://labscarreira.vercel.app",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
];

const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 12;
const rateBucket = new Map<string, { count: number; resetAt: number }>();

const env = (key: string): string => {
  const denoEnv = (globalThis as { Deno?: { env?: { get(k: string): string | undefined } } }).Deno?.env;
  if (denoEnv) return denoEnv.get(key) ?? "";
  const procEnv = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
  return procEnv?.[key] ?? "";
};

export function resolveAllowedOrigin(origin: string | null, extraOriginsRaw = env("ALLOWED_ORIGINS")): string {
  if (!origin) return DEFAULT_ORIGINS[0];
  const extras = extraOriginsRaw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const allowSet = new Set([...DEFAULT_ORIGINS, ...extras]);
  if (allowSet.has(origin)) return origin;

  try {
    const parsed = new URL(origin);
    if (
      parsed.protocol === "https:" &&
      (parsed.hostname.endsWith(".vercel.app") ||
        parsed.hostname === "cfcarreira.com.br" ||
        parsed.hostname.endsWith(".cfcarreira.com.br"))
    ) {
      return origin;
    }
    if (
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    ) {
      return origin;
    }
  } catch {
    // fallback para origem canônica
  }
  return DEFAULT_ORIGINS[0];
}

export function buildCorsHeaders(origin: string | null): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": resolveAllowedOrigin(origin),
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "GET, HEAD, POST, OPTIONS",
    Vary: "Origin",
  };
}

export function validateAndParsePayload(
  raw: unknown
): { ok: true; data: ProfilerRequestPayload } | { ok: false; status: number; error: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, status: 400, error: "invalid_json_object" };
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.prompt !== "string") {
    return { ok: false, status: 400, error: "missing_prompt" };
  }
  const trimmedPrompt = obj.prompt.trim();
  if (trimmedPrompt.length < MIN_PROMPT_LENGTH) {
    return { ok: false, status: 400, error: "prompt_too_short" };
  }
  if (trimmedPrompt.length > MAX_PROMPT_LENGTH) {
    return { ok: false, status: 413, error: "prompt_too_long" };
  }

  const rawLang = typeof obj.lang === "string" ? obj.lang.toLowerCase() : "pt";
  const lang: SupportedLang = rawLang === "en" || rawLang === "zh" ? rawLang : "pt";
  const source =
    typeof obj.source === "string" && obj.source.trim()
      ? obj.source.trim().slice(0, 64)
      : "sandbox";
  const chipId =
    typeof obj.chipId === "number" && Number.isInteger(obj.chipId) ? obj.chipId : null;

  return {
    ok: true,
    data: { prompt: trimmedPrompt, lang, source, chipId },
  };
}

export function checkRateLimit(clientKey: string, now = Date.now()): { allowed: boolean; remaining: number } {
  const entry = rateBucket.get(clientKey);
  if (!entry || now >= entry.resetAt) {
    rateBucket.set(clientKey, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return { allowed: true, remaining: RATE_LIMIT_MAX_REQUESTS - 1 };
  }
  if (entry.count >= RATE_LIMIT_MAX_REQUESTS) {
    return { allowed: false, remaining: 0 };
  }
  entry.count += 1;
  return { allowed: true, remaining: RATE_LIMIT_MAX_REQUESTS - entry.count };
}

export function resetRateLimitForTests(): void {
  rateBucket.clear();
}

export function getGeminiModels(raw = env("GEMINI_MODELS")): string[] {
  const parsed = raw
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);
  return parsed.length > 0 ? parsed : DEFAULT_GEMINI_MODELS;
}

export async function loadPrivateSystemPrompt(
  lang: SupportedLang
): Promise<{ prompt: string; source: "db_table" | "secret_env" } | null> {
  const supabaseUrl = env("SUPABASE_URL").replace(/\/+$/, "");
  const serviceKey = env("SUPABASE_SERVICE_ROLE_KEY");
  const configTable = env("AI_PROFILER_CONFIG_TABLE") || "ai_profiler_config";

  if (supabaseUrl && serviceKey) {
    try {
      const langKey = `system_prompt_${lang}`;
      const query = `select=key,system_prompt&is_active=eq.true&key=in.(${encodeURIComponent(langKey)},default,system_prompt)&limit=5`;
      const res = await fetch(`${supabaseUrl}/rest/v1/${encodeURIComponent(configTable)}?${query}`, {
        method: "GET",
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
        },
        signal: AbortSignal.timeout(4000),
      });

      if (res.ok) {
        const rows = (await res.json()) as Array<{ key?: string; system_prompt?: string }>;
        if (Array.isArray(rows) && rows.length > 0) {
          const picked =
            rows.find((r) => r.key === langKey && r.system_prompt?.trim()) ||
            rows.find((r) => r.key === "system_prompt" && r.system_prompt?.trim()) ||
            rows.find((r) => r.key === "default" && r.system_prompt?.trim()) ||
            rows.find((r) => typeof r.system_prompt === "string" && r.system_prompt.trim().length > 0);
          if (picked?.system_prompt?.trim()) {
            return { prompt: picked.system_prompt.trim(), source: "db_table" };
          }
        }
      } else {
        console.error("config_fetch_status:", res.status);
      }
    } catch (err) {
      console.error("config_fetch_error:", err instanceof Error ? err.message : "unknown");
    }
  }

  const secretPrompt = env("AI_PROFILER_SYSTEM_PROMPT").trim();
  if (secretPrompt) {
    return { prompt: secretPrompt, source: "secret_env" };
  }

  return null;
}

export function getResponseLanguageDirective(lang: SupportedLang): string {
  const langLabel =
    lang === "en"
      ? "English"
      : lang === "zh"
      ? "Simplified Chinese (简体中文)"
      : "Brazilian Portuguese (Português do Brasil)";

  return (
    `Output Language Requirement: Respond strictly in ${langLabel}. ` +
    `Return valid JSON matching the exact keys: "analise_fit" (string), ` +
    `"cases_relacionados" (string array), and "mensagem_conclusao" (string).`
  );
}

export function buildGeminiRequestBody(
  payload: ProfilerRequestPayload,
  privateSystemPrompt: string
): Record<string, unknown> {
  const composedInstruction = `${privateSystemPrompt}\n\n${getResponseLanguageDirective(payload.lang)}`;

  return {
    systemInstruction: {
      parts: [{ text: composedInstruction }],
    },
    contents: [
      {
        role: "user",
        parts: [
          {
            text: `Source: ${payload.source} | Active Language: ${payload.lang}\n\nUser Input:\n${payload.prompt}`,
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.4,
      maxOutputTokens: 1200,
      responseMimeType: "application/json",
      responseSchema: {
        type: "OBJECT",
        required: ["analise_fit", "cases_relacionados", "mensagem_conclusao"],
        properties: {
          analise_fit: { type: "STRING" },
          cases_relacionados: {
            type: "ARRAY",
            items: { type: "STRING" },
          },
          mensagem_conclusao: { type: "STRING" },
        },
      },
    },
  };
}

export function parseAiProfilerResponse(rawText: string): ProfilerResponsePayload | null {
  if (!rawText) return null;
  let cleaned = rawText.trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  }
  try {
    const parsed = JSON.parse(cleaned) as Partial<ProfilerResponsePayload>;
    if (
      typeof parsed.analise_fit !== "string" ||
      !parsed.analise_fit.trim() ||
      !Array.isArray(parsed.cases_relacionados) ||
      parsed.cases_relacionados.length === 0 ||
      typeof parsed.mensagem_conclusao !== "string" ||
      !parsed.mensagem_conclusao.trim()
    ) {
      return null;
    }
    return {
      analise_fit: parsed.analise_fit.trim(),
      cases_relacionados: parsed.cases_relacionados
        .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
        .slice(0, 6),
      mensagem_conclusao: parsed.mensagem_conclusao.trim(),
    };
  } catch {
    return null;
  }
}

async function sha256Short(input: string): Promise<string> {
  try {
    const data = new TextEncoder().encode(input);
    const hashBuffer = await crypto.subtle.digest("SHA-256", data);
    const hex = Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    return hex.slice(0, 16);
  } catch {
    return "anon";
  }
}

async function callGeminiWithFallback(
  payload: ProfilerRequestPayload,
  privateSystemPrompt: string,
  apiKey: string
): Promise<{ response: ProfilerResponsePayload; modelUsed: string }> {
  const models = getGeminiModels();
  const body = JSON.stringify(buildGeminiRequestBody(payload, privateSystemPrompt));
  let lastError = "all_models_failed";

  for (const model of models) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        signal: AbortSignal.timeout(14000),
      });

      if (!res.ok) {
        lastError = `model_${model}_http_${res.status}`;
        continue;
      }

      const json = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = json.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
      const parsed = parseAiProfilerResponse(text);
      if (parsed) {
        return { response: parsed, modelUsed: model };
      }
      lastError = `model_${model}_invalid_json`;
    } catch (err) {
      lastError = err instanceof Error ? err.name : "network_error";
    }
  }

  throw new Error(lastError);
}

async function persistTelemetry(record: {
  prompt: string;
  lang: SupportedLang;
  source: string;
  chip_id: number | null;
  model_used: string | null;
  latency_ms: number;
  status: string;
  error_code: string | null;
  prompt_chars: number;
  client_hash: string;
  analise_fit: string | null;
  cases_relacionados: string[] | null;
  mensagem_conclusao: string | null;
  response_json: ProfilerResponsePayload | null;
}): Promise<void> {
  const supabaseUrl = env("SUPABASE_URL").replace(/\/+$/, "");
  const serviceKey = env("SUPABASE_SERVICE_ROLE_KEY");
  const table = env("AI_PROFILER_TABLE") || "ai_profiler_telemetry";
  if (!supabaseUrl || !serviceKey) return;

  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/${encodeURIComponent(table)}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        Prefer: "return=minimal",
      },
      body: JSON.stringify(record),
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) {
      console.error("telemetry_insert_status:", res.status);
    }
  } catch (err) {
    console.error("telemetry_insert_error:", err instanceof Error ? err.message : "unknown");
  }
}

export async function handleRequest(req: Request): Promise<Response> {
  const cors = buildCorsHeaders(req.headers.get("origin"));

  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors });
  }

  if (req.method === "GET" || req.method === "HEAD") {
    const body =
      req.method === "HEAD"
        ? null
        : JSON.stringify({ ok: true, service: "ai-profiler", version: "2.0.0" });
    return new Response(body, {
      status: 200,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "method_not_allowed" }), {
      status: 405,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  }

  const forwarded = req.headers.get("x-forwarded-for") || req.headers.get("cf-connecting-ip") || "unknown";
  const clientIp = forwarded.split(",")[0].trim() || "unknown";
  const clientHash = await sha256Short(clientIp);
  const rate = checkRateLimit(clientHash);

  if (!rate.allowed) {
    return new Response(JSON.stringify({ error: "rate_limited" }), {
      status: 429,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "invalid_json" }), {
      status: 400,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  }

  const validated = validateAndParsePayload(rawBody);
  if (!validated.ok) {
    return new Response(JSON.stringify({ error: validated.error }), {
      status: validated.status,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  }

  const payload = validated.data;
  const apiKey = env("GEMINI_API_KEY") || env("GEMINI_KEY");
  if (!apiKey) {
    return new Response(JSON.stringify({ error: "service_unconfigured" }), {
      status: 503,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  }

  const promptConfig = await loadPrivateSystemPrompt(payload.lang);
  if (!promptConfig) {
    return new Response(JSON.stringify({ error: "prompt_unconfigured" }), {
      status: 503,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  }

  const startedAt = Date.now();
  try {
    const { response, modelUsed } = await callGeminiWithFallback(payload, promptConfig.prompt, apiKey);
    const latencyMs = Date.now() - startedAt;

    await persistTelemetry({
      prompt: payload.prompt,
      lang: payload.lang,
      source: payload.source,
      chip_id: payload.chipId,
      model_used: modelUsed,
      latency_ms: latencyMs,
      status: "success",
      error_code: null,
      prompt_chars: payload.prompt.length,
      client_hash: clientHash,
      analise_fit: response.analise_fit,
      cases_relacionados: response.cases_relacionados,
      mensagem_conclusao: response.mensagem_conclusao,
      response_json: response,
    });

    return new Response(JSON.stringify(response), {
      status: 200,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    const errorCode = err instanceof Error ? err.message : "upstream_error";

    await persistTelemetry({
      prompt: payload.prompt,
      lang: payload.lang,
      source: payload.source,
      chip_id: payload.chipId,
      model_used: null,
      latency_ms: latencyMs,
      status: "error",
      error_code: errorCode,
      prompt_chars: payload.prompt.length,
      client_hash: clientHash,
      analise_fit: null,
      cases_relacionados: null,
      mensagem_conclusao: null,
      response_json: null,
    });

    return new Response(JSON.stringify({ error: "ai_unavailable" }), {
      status: 502,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  }
}

const denoRuntime = (globalThis as { Deno?: { serve?: (fn: (req: Request) => Promise<Response> | Response) => void } }).Deno;
if (denoRuntime && typeof denoRuntime.serve === "function") {
  denoRuntime.serve(handleRequest);
}

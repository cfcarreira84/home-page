import test from "node:test";
import assert from "node:assert/strict";
import {
  validateAndParsePayload,
  parseAiProfilerResponse,
  resolveAllowedOrigin,
  checkRateLimit,
  resetRateLimitForTests,
  buildGeminiRequestBody,
  loadPrivateSystemPrompt,
  handleRequest,
} from "../supabase/functions/ai-profiler/index.ts";

test("validateAndParsePayload preserva quebras de linha e aspas sem sanitização destrutiva", () => {
  const prompt = 'Linha 1 com "aspas duplas"\nLinha 2 com \\ barra e detalhes.';
  const res = validateAndParsePayload({ prompt, lang: "en", source: "sandbox", chipId: 2 });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.data.prompt, prompt);
    assert.equal(res.data.lang, "en");
    assert.equal(res.data.chipId, 2);
  }
});

test("validateAndParsePayload rejeita payloads inválidos ou acima de 8000 chars", () => {
  assert.equal(validateAndParsePayload(null).ok, false);
  assert.equal(validateAndParsePayload({ prompt: "ab" }).ok, false);
  assert.equal(validateAndParsePayload({ prompt: "x".repeat(8001) }).ok, false);
});

test("parseAiProfilerResponse aceita JSON limpo, fence markdown e cases_relacionados vazio", () => {
  const raw = '```json\n{"analise_fit":"Fit forte","cases_relacionados":["Case 1","Case 2"],"mensagem_conclusao":"Vamos conversar"}\n```';
  const parsed = parseAiProfilerResponse(raw);
  assert.deepEqual(parsed, {
    analise_fit: "Fit forte",
    cases_relacionados: ["Case 1", "Case 2"],
    mensagem_conclusao: "Vamos conversar",
  });

  const emptyCases = parseAiProfilerResponse(
    JSON.stringify({
      analise_fit: "Esse pedido foge do escopo executivo e técnico do portfólio.",
      cases_relacionados: [],
      mensagem_conclusao: "Se houver um desafio real de negócios ou IA aplicada, podemos conversar.",
    })
  );
  assert.deepEqual(emptyCases, {
    analise_fit: "Esse pedido foge do escopo executivo e técnico do portfólio.",
    cases_relacionados: [],
    mensagem_conclusao: "Se houver um desafio real de negócios ou IA aplicada, podemos conversar.",
  });

  assert.equal(parseAiProfilerResponse('{"analise_fit":"sozinho"}'), null);
});

test("resolveAllowedOrigin aceita domínio oficial, previews Vercel e localhost", () => {
  assert.equal(resolveAllowedOrigin("https://cfcarreira.com.br"), "https://cfcarreira.com.br");
  assert.equal(resolveAllowedOrigin("https://home-page-git-rodada.vercel.app"), "https://home-page-git-rodada.vercel.app");
  assert.equal(resolveAllowedOrigin("http://localhost:3000"), "http://localhost:3000");
  assert.equal(resolveAllowedOrigin("https://evil.example.com"), "https://cfcarreira.com.br");
});

test("buildGeminiRequestBody compõe system prompt privado com diretiva de idioma e JSON", () => {
  const body = buildGeminiRequestBody(
    {
      prompt: 'Vaga "Head of RevOps"\nMeta: 3x pipeline',
      lang: "zh",
      source: "sandbox",
      chipId: null,
    },
    "PRIVATE_SYSTEM_PROMPT_FROM_DB"
  );
  assert.equal(body.generationConfig.responseMimeType, "application/json");
  assert.match(body.systemInstruction.parts[0].text, /PRIVATE_SYSTEM_PROMPT_FROM_DB/);
  assert.match(body.systemInstruction.parts[0].text, /Simplified Chinese/);
});

test("checkRateLimit bloqueia após o limite da janela", () => {
  resetRateLimitForTests();
  const now = 1_000_000;
  for (let i = 0; i < 12; i++) {
    assert.equal(checkRateLimit("client-hash-1", now).allowed, true);
  }
  assert.equal(checkRateLimit("client-hash-1", now).allowed, false);
  assert.equal(checkRateLimit("client-hash-1", now + 11 * 60 * 1000).allowed, true);
});

test("loadPrivateSystemPrompt prioriza tabela ai_profiler_config e cai para secret fallback", async () => {
  process.env.SUPABASE_URL = "https://inbzbxgvpmhpogijsiki.supabase.co";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role";
  process.env.AI_PROFILER_SYSTEM_PROMPT = "FALLBACK_SECRET_PROMPT";

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify([
        { key: "default", system_prompt: "DEFAULT_DB_PROMPT" },
        { key: "system_prompt_en", system_prompt: "EN_DB_PROMPT" },
      ]),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );

  try {
    const pickedEn = await loadPrivateSystemPrompt("en");
    assert.deepEqual(pickedEn, { prompt: "EN_DB_PROMPT", source: "db_table" });

    const pickedPt = await loadPrivateSystemPrompt("pt");
    assert.deepEqual(pickedPt, { prompt: "DEFAULT_DB_PROMPT", source: "db_table" });

    globalThis.fetch = async () => new Response("[]", { status: 200, headers: { "Content-Type": "application/json" } });
    const pickedSecret = await loadPrivateSystemPrompt("pt");
    assert.deepEqual(pickedSecret, { prompt: "FALLBACK_SECRET_PROMPT", source: "secret_env" });
  } finally {
    globalThis.fetch = originalFetch;
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.AI_PROFILER_SYSTEM_PROMPT;
  }
});

test("handleRequest GET healthcheck responde 200 sem depender de Gemini", async () => {
  const res = await handleRequest(
    new Request("https://inbzbxgvpmhpogijsiki.supabase.co/functions/v1/ai-profiler", { method: "GET" })
  );
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.service, "ai-profiler");
});

test("handleRequest POST devolve 503 prompt_unconfigured se não houver prompt privado nem secret", async () => {
  resetRateLimitForTests();
  process.env.GEMINI_API_KEY = "test-key-only";
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.AI_PROFILER_SYSTEM_PROMPT;

  try {
    const req = new Request("https://inbzbxgvpmhpogijsiki.supabase.co/functions/v1/ai-profiler", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.55" },
      body: JSON.stringify({ prompt: "Escopo sem prompt configurado", lang: "pt" }),
    });
    const res = await handleRequest(req);
    assert.equal(res.status, 503);
    const data = await res.json();
    assert.equal(data.error, "prompt_unconfigured");
  } finally {
    delete process.env.GEMINI_API_KEY;
  }
});

test("handleRequest POST lê ai_profiler_config, faz fallback de modelo Gemini e grava telemetria", async () => {
  resetRateLimitForTests();
  process.env.GEMINI_API_KEY = "test-key-only";
  process.env.SUPABASE_URL = "https://inbzbxgvpmhpogijsiki.supabase.co";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role";

  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (input) => {
    const url = String(input);
    calls.push(url);
    if (url.includes("/rest/v1/ai_profiler_config")) {
      return new Response(
        JSON.stringify([{ key: "default", system_prompt: "PRIVATE_DB_PROMPT_FOR_TESTS" }]),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    if (url.includes("gemini-2.5-flash:")) {
      return new Response("quota exceeded", { status: 429 });
    }
    if (url.includes("gemini-2.5-flash-lite:")) {
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      analise_fit: "Aderência comprovada em Lean Ops e RevOps.",
                      cases_relacionados: ["Lean Ops Cockpit", "Attimo Turnaround"],
                      mensagem_conclusao: "Vamos agendar uma conversa estratégica.",
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    if (url.includes("/rest/v1/ai_profiler_telemetry")) {
      return new Response(null, { status: 201 });
    }
    return new Response("not found", { status: 404 });
  };

  try {
    const req = new Request("https://inbzbxgvpmhpogijsiki.supabase.co/functions/v1/ai-profiler", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        origin: "https://cfcarreira.com.br",
        "x-forwarded-for": "203.0.113.10",
      },
      body: JSON.stringify({
        prompt: 'Precisamos estruturar RevOps\n"Urgente"',
        lang: "pt",
        source: "sandbox",
        chipId: 1,
      }),
    });

    const res = await handleRequest(req);
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.analise_fit, "Aderência comprovada em Lean Ops e RevOps.");
    assert.equal(json.cases_relacionados.length, 2);
    assert.ok(calls.some((u) => u.includes("/rest/v1/ai_profiler_config")));
    assert.ok(calls.some((u) => u.includes("gemini-2.5-flash:")));
    assert.ok(calls.some((u) => u.includes("gemini-2.5-flash-lite:")));
    assert.ok(calls.some((u) => u.includes("/rest/v1/ai_profiler_telemetry")));
  } finally {
    globalThis.fetch = originalFetch;
    delete process.env.GEMINI_API_KEY;
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  }
});

test("handleRequest POST devolve 502 quando todos os modelos Gemini falham", async () => {
  resetRateLimitForTests();
  process.env.GEMINI_API_KEY = "test-key-only";
  process.env.AI_PROFILER_SYSTEM_PROMPT = "PRIVATE_FALLBACK_PROMPT";
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response("unavailable", { status: 503 });

  try {
    const req = new Request("https://inbzbxgvpmhpogijsiki.supabase.co/functions/v1/ai-profiler", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.99" },
      body: JSON.stringify({ prompt: "Teste de indisponibilidade", lang: "pt" }),
    });
    const res = await handleRequest(req);
    assert.equal(res.status, 502);
  } finally {
    globalThis.fetch = originalFetch;
    delete process.env.GEMINI_API_KEY;
    delete process.env.AI_PROFILER_SYSTEM_PROMPT;
  }
});

test("handleRequest POST aceita recusa profissional com cases_relacionados vazio ([])", async () => {
  resetRateLimitForTests();
  process.env.GEMINI_API_KEY = "test-key-only";
  process.env.AI_PROFILER_SYSTEM_PROMPT = "PRIVATE_FALLBACK_PROMPT";
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.includes("generativelanguage.googleapis.com")) {
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      analise_fit: "Este ambiente é dedicado exclusivamente a desafios de negócios, RevOps e IA.",
                      cases_relacionados: [],
                      mensagem_conclusao: "Quando houver um escopo executivo real, fique à vontade para testar novamente.",
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    return new Response(null, { status: 201 });
  };

  try {
    const req = new Request("https://inbzbxgvpmhpogijsiki.supabase.co/functions/v1/ai-profiler", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.105" },
      body: JSON.stringify({ prompt: "Me conte uma piada aleatória", lang: "pt" }),
    });
    const res = await handleRequest(req);
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.deepEqual(json.cases_relacionados, []);
    assert.ok(json.analise_fit.length > 0);
    assert.ok(json.mensagem_conclusao.length > 0);
  } finally {
    globalThis.fetch = originalFetch;
    delete process.env.GEMINI_API_KEY;
    delete process.env.AI_PROFILER_SYSTEM_PROMPT;
  }
});

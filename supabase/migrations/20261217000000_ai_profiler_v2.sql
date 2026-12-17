-- =============================================================================
-- Migration V2: Configuração Privada & Telemetria do AI Profiler (LABS_SANDBOX)
-- =============================================================================
-- Regra de preservação V1:
--   NÃO apaga, NÃO renomeia e NÃO altera destrutivamente nenhuma tabela V1
--   legada do Make.com que já exista no LABS_SANDBOX, preservando integralmente
--   o histórico V1 para análises comparativas futuras.
--
-- Caminho A (Prompt Privado):
--   1. Cria `public.ai_profiler_config` com RLS habilitada e SEM políticas para
--      `anon` / `authenticated` (acessível apenas via `service_role` na Edge Function).
--      O conteúdo/seed do `system_prompt` NÃO é versionado neste repositório público;
--      é inserido de forma controlada no Portão 1.
--   2. Cria `public.ai_profiler_telemetry` aditiva e idempotente preservando as
--      premissas centrais da V1 (requisição + resposta exata da IA) + metadados V2.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Tabela privada de configuração (armazena o system_prompt fora do repo público)
CREATE TABLE IF NOT EXISTS public.ai_profiler_config (
  key TEXT PRIMARY KEY,
  system_prompt TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);

ALTER TABLE public.ai_profiler_config ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.ai_profiler_config FROM PUBLIC;
REVOKE ALL ON TABLE public.ai_profiler_config FROM anon;
REVOKE ALL ON TABLE public.ai_profiler_config FROM authenticated;
GRANT ALL ON TABLE public.ai_profiler_config TO service_role;

COMMENT ON TABLE public.ai_profiler_config IS
  'Configuração privada do AI Profiler (system_prompt mantido fora do repositório público, lido apenas via service_role).';

-- 2. Tabela aditiva de telemetria V2 (preserva premissas da V1)
CREATE TABLE IF NOT EXISTS public.ai_profiler_telemetry (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),

  -- Premissas centrais V1 preservadas (requisição + resposta exata da IA)
  prompt TEXT NOT NULL,
  analise_fit TEXT,
  cases_relacionados JSONB,
  mensagem_conclusao TEXT,
  response_json JSONB,

  -- Observabilidade e segmentação V2
  lang TEXT NOT NULL DEFAULT 'pt' CHECK (lang IN ('pt', 'en', 'zh')),
  source TEXT NOT NULL DEFAULT 'sandbox',
  chip_id INTEGER,
  model_used TEXT,
  latency_ms INTEGER CHECK (latency_ms IS NULL OR latency_ms >= 0),
  status TEXT NOT NULL DEFAULT 'success' CHECK (status IN ('success', 'error', 'rate_limited')),
  error_code TEXT,
  prompt_chars INTEGER NOT NULL DEFAULT 0 CHECK (prompt_chars >= 0),
  client_hash TEXT
);

CREATE INDEX IF NOT EXISTS idx_ai_profiler_telemetry_created_at
  ON public.ai_profiler_telemetry (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_profiler_telemetry_lang_status
  ON public.ai_profiler_telemetry (lang, status);

ALTER TABLE public.ai_profiler_telemetry ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.ai_profiler_telemetry FROM PUBLIC;
REVOKE ALL ON TABLE public.ai_profiler_telemetry FROM anon;
REVOKE ALL ON TABLE public.ai_profiler_telemetry FROM authenticated;
GRANT ALL ON TABLE public.ai_profiler_telemetry TO service_role;

COMMENT ON TABLE public.ai_profiler_telemetry IS
  'Telemetria V2 do AI Profiler (Edge Function Deno/TS). Preserva estrutura analítica V1 + metadados multilíngues e de latência.';

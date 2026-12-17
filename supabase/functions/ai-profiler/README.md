# Edge Function `ai-profiler` (LABS_SANDBOX · Caminho A)

Substitui o webhook legado do Make.com mantendo o mesmo contrato JSON esperado pelo `AgentTerminal.tsx`, carregando o `system_prompt` **de forma privada** no Supabase (sem versionar o prompt no repositório público) e gravando telemetria V2 (`https://inbzbxgvpmhpogijsiki.supabase.co`).

## Carregamento Privado do `system_prompt` (Caminho A)
1. **Fonte primária (`public.ai_profiler_config`):** tabela privada com RLS habilitado e **zero políticas** para `anon`/`authenticated`. A Edge Function lê o registro ativo (`system_prompt_<lang>`, `system_prompt` ou `default`) usando `SUPABASE_SERVICE_ROLE_KEY`.
2. **Fallback (`AI_PROFILER_SYSTEM_PROMPT`):** Secret opcional no Supabase caso a tabela ainda não esteja populada.
3. O conteúdo/seed do `system_prompt` **não** é versionado neste repositório público; é aplicado apenas no Portão 1 após aprovação do responsável.

## Segredos necessários no Supabase (Portão 1)
Nunca commite valores de segredos neste repositório:

- `GEMINI_API_KEY`: chave da API Google Gemini (`supabase secrets set GEMINI_API_KEY=...`).
- `AI_PROFILER_SYSTEM_PROMPT` *(fallback opcional)*: fallback privado do system prompt.
- `GEMINI_MODELS` *(opcional)*: ordem de fallback (padrão `gemini-2.5-flash,gemini-2.5-flash-lite,gemini-2.0-flash`).
- `AI_PROFILER_CONFIG_TABLE` *(opcional)*: tabela privada de prompt (padrão `ai_profiler_config`).
- `AI_PROFILER_TABLE` *(opcional)*: tabela de telemetria (padrão `ai_profiler_telemetry`).
- `ALLOWED_ORIGINS` *(opcional)*: origens CORS adicionais separadas por vírgula.

`SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` são injetados automaticamente pelo runtime do Supabase.

## Schema V2
Ver `supabase/migrations/20261217000000_ai_profiler_v2.sql` (cria `ai_profiler_config` privada + `ai_profiler_telemetry` idempotente, preservando tabelas V1 legadas e aplicando RLS restritiva).

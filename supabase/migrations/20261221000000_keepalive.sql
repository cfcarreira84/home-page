-- Keep-alive do LABS_SANDBOX: função mínima chamada pelo workflow
-- .github/workflows/supabase-keepalive.yml.
-- Devolve só a hora do banco: não lê nem grava nenhuma tabela.

CREATE OR REPLACE FUNCTION public.keepalive()
RETURNS timestamptz
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$ SELECT pg_catalog.now() $$;

REVOKE ALL ON FUNCTION public.keepalive() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.keepalive() TO anon;

COMMENT ON FUNCTION public.keepalive() IS
  'Ping do GitHub Actions para evitar a pausa por inatividade (plano Free). Não expõe dados.';

NOTIFY pgrst, 'reload schema';

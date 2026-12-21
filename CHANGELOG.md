# Changelog

Todas as mudanças relevantes deste projeto seguem o padrão [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e [Versionamento Semântico](https://semver.org/lang/pt-BR/).

## [2.0.3] - 2026-12-21

### Removido
- **Keep-Alive do Supabase (`.github/workflows/supabase-keepalive.yml`):** a rotina passou para o repositório privado `supabase-keepalive`, porque o GitHub desliga rotinas agendadas de repositórios públicos após 60 dias sem atividade. A função `public.keepalive()` continua em uso.

## [2.0.2] - 2026-12-21

### Corrigido
- **Keep-Alive do Supabase (`.github/workflows/supabase-keepalive.yml`):** a raiz `GET /rest/v1/` passou a exigir chave secreta e respondia 401 com a chave `anon`. O workflow agora chama `public.keepalive()` (`supabase/migrations/20261221000000_keepalive.sql`), que executa uma consulta real no banco sem acessar tabelas, todo dia (5 consultas), e mostra a resposta do Supabase no log.

## [2.0.1] - 2026-12-17

### Alterado
- **Dossiê PDF em 2 Páginas A4 & Recusa Elegante (`AgentTerminal.tsx`, `translations.ts`, `app/types/html2pdf.d.ts`, `supabase/functions/ai-profiler/index.ts`):**
  - Reestruturado o template PDF (`Dossie_Executivo_Carlos_Carreira.pdf` / EN / ZH) em 2 páginas A4 balanceadas com quebra forçada (`pageBreakBefore: 'always'` + `pagebreak: { mode: ['css', 'legacy'] }`), incluindo `cfcarreira.com.br` no cabeçalho, Página 1 dedicada à análise sob medida e Página 2 com Trajetória Executiva (10 posições de 2008–presente), Formação Acadêmica + Certificações de IA (OpenAI, Anthropic MCP/AI Fluency, Java APIs, GTM) e Competências por pilar + Idiomas (PT nativo / EN fluente).
  - Permitido `cases_relacionados: []` em `parseAiProfilerResponse` (`supabase/functions/ai-profiler/index.ts`) e ocultada a seção "Destaques Alinhados" tanto na tela quanto no PDF quando o array vier vazio.
- **Resiliência E2E (`FilterGrid.tsx`, `AboutSection.tsx`, `tests/test_e2e_compare.py`, `tests/test_ai_profiler.mjs`):**
  - Desacoplados os seletores de `tests/test_e2e_compare.py` de `aria-label` em PT usando `data-testid` estáveis; adicionados testes unitários cobrindo `cases_relacionados: []`.

### Removido
- 4 JPGs legados não referenciados em `public/images/` (`ai-sdr.jpg`, `executive-bi.jpg`, `hight-tickets.jpg`, `lean-ops.jpg`), com guarda defensiva em `tools/optimize_assets.py`.

## [2.0.0] - 2026-12-17

### Adicionado
- **Backend Serverless `ai-profiler` (`supabase/functions/ai-profiler/index.ts`):** Edge Function Deno/TS substituindo o webhook legado do Make.com, com validação sem sanitização destrutiva, carregamento privado do `system_prompt` via `ai_profiler_config` (Caminho A / Secret fallback `AI_PROFILER_SYSTEM_PROMPT`), fallback automático entre modelos Gemini e gravação de telemetria V2.
- **Schema/Migration V2 (`supabase/migrations/20261217000000_ai_profiler_v2.sql`):** tabelas privadas `public.ai_profiler_config` (prompt fora do repositório público, RLS restritiva) e `public.ai_profiler_telemetry` (aditiva, idempotente, preservando integralmente as premissas e dados históricos V1).
- **Keep-Alive Somente Leitura (`.github/workflows/supabase-keepalive.yml`):** cron a cada 3 dias consultando `GET /rest/v1/` do `LABS_SANDBOX` sem criar registros.
- **Criativos no padrão `auren-mvp` (`tools/optimize_assets.py`):** posters WebP do 1º quadro, variantes mobile 720px e fallbacks MP4 H.264 (`+faststart`) para os vídeos do Hero/ExecutiveDeck, além de versões OG/Twitter `1200×630` (`og-home.jpg`, `og-lean-ops.jpg` < 130 KB).
- **Componentes de Arquitetura e Acessibilidade (`FloatingShape.tsx`, `AppProviders.tsx`, `HomeClient.tsx`, `app/context/site.ts`):** `<MotionConfig reducedMotion="user">`, formas CSS compositor-only com `animation-composition: add` (`1x / 1.45x / 1.83x`) pausadas fora da viewport e SSR completo da Home.
- **Validação e Testes (`tools/validate_project.py`, `tests/test_ai_profiler.mjs`, `tests/test_e2e_compare.py`):** verificação de paridade i18n (`pt`/`en`/`zh`), integridade de assets, higiene de segredos, testes unitários da Edge Function e suíte E2E Playwright desktop/mobile.

### Alterado
- **Abertura Imediata & Motion (`HeroSlider.tsx`, `Navbar.tsx`, `FilterGrid.tsx`, `AboutSection.tsx`, `AgentTerminal.tsx`, `ExecutiveDeck.tsx`, `Footer.tsx`):**
  - Removida `SplashScreen` bloqueante para abertura imediata com preload do `poster` WebP do Slide 1.
  - Substituída animação SVG `scale(150)` de `4.5s` no `HeroSlider` por escala proporcional à diagonal da viewport (`~0.95s`), pausa de vídeos fora de foco e barras de progresso GPU (`scaleX`).
  - Substituído `window.scroll` + `getBoundingClientRect()` em `Navbar.tsx` por `IntersectionObserver` zero-reflow e links `next/link` preservando `?lang=`.
  - Removidos 19 `<video autoPlay>` ocultos simultâneos do `FilterGrid` (pré-aquecimento sob demanda apenas para a janela de 3–5 cards visíveis no arco ao entrar na viewport + crossfade sem flash após `onPlaying`); adicionada pílula deslizante (`layoutId="activeFilterPill"`) e entrada orgânica com spring nos botões de filtro e cards do arco.
  - Corrigida a inversão de vídeos entre os pares de cards `#6 ↔ #7` (`Java Listas` / `Java OOP`) e `#16 ↔ #17` (`Técnicas de Negociação` / `Comunicação Assertiva`) em `FilterGrid.tsx`, além de preloader proativo do próximo slide no `HeroSlider.tsx`.
  - Removidas animações `filter: blur(...)` e `layout` redundante; reduzidas imagens gigantes (`12000×8000` → `1920×1280`).
  - Carregamento dinâmico sob demanda de `pdfjs-dist` e `tesseract.js` apenas no anexo de arquivo.
  - Corrigidas setas mobile do `FilterGrid`, legibilidade dos cards em `AboutSection` no mobile/touch, responsividade das shapes e remoção de `<h1>` duplicado no `Footer`, edição dos chips e botão "Nova análise" no `AgentTerminal` e paridade 100% `pt`/`en`/`zh` (incluindo Template Fantasma A4 do PDF e legenda de teclado do `ExecutiveDeck`).
- **SSR & SEO (`app/page.tsx`, `app/layout.tsx`, `app/lean-ops/layout.tsx`, `app/robots.ts`, `app/sitemap.ts`, `next.config.ts`):** domínio canônico apontado para `https://cfcarreira.com.br`, título único em `/lean-ops`, `display: 'swap'`, `images.formats: ['image/avif', 'image/webp']` e `headers()` de cache de 30 dias.

### Removido
- Resíduos de conflito OneDrive (`package-GalaxyBook_eira.json`, `package-lock-GalaxyBook_eira.json`).
- SVGs órfãos do template inicial (`public/{file,globe,next,vercel,window}.svg`).
- Componente bloqueante `app/components/SplashScreen.tsx` e webhook legado do Make.com em `AgentTerminal.tsx`.

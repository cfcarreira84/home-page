# C.F. Carreira // AI Profiler & Lean Ops Portfolio (`cfcarreira.com.br`)

Portfólio interativo de engenharia de receita, inteligência artificial aplicada e operações enxutas (Next.js 16, React 19, Tailwind CSS v4, Framer Motion 13 e Supabase Edge Functions), com suporte trilíngue (`PT`, `EN`, `ZH`) e case study técnico completo em `/lean-ops`.

---

## 1. Arquitetura e Fluxo do Sistema

- **SSR & SEO Canônico (`https://cfcarreira.com.br`):**
  - `app/page.tsx` renderiza a Home no servidor (Server Component) sem bloquear seções abaixo da dobra com `ssr: false`.
  - `app/layout.tsx`, `app/lean-ops/layout.tsx`, `app/robots.ts` e `app/sitemap.ts` utilizam `NEXT_PUBLIC_SITE_URL` com fallback canônico `https://cfcarreira.com.br`, metadados OpenGraph/Twitter (`1200×630` otimizados), JSON-LD e `font-display: swap`.
- **Motion Compositor-Only & Acessibilidade:**
  - Abertura imediata do Hero com `<link rel="preload">` no `poster` WebP do Slide 1 e controle de decodificação de vídeo na troca de slides.
  - Barra de navegação (`Navbar.tsx`) com `IntersectionObserver` zero-reflow no scroll e links `next/link` preservando `?lang=`.
  - Formas flutuantes (`FloatingShape.tsx`) com CSS `animation-composition: add` em proporções irracionais (`1x / 1.45x / 1.83x`), pausa automática fora da viewport (`useInView`) e suporte global a `<MotionConfig reducedMotion="user">`.
  - `FilterGrid.tsx`: entrada orgânica e pílula ativa deslizante (`layoutId="activeFilterPill"`) nos botões de filtro e **pré-aquecimento sob demanda apenas da janela visível no arco (3–5 cards)** com crossfade após `onPlaying` (zero `<video autoPlay>` ocultos em massa ao abrir a página), além de navegação por setas mobile no scroll snap.
- **Eficiência Client-Side & Criativos:**
  - `AgentTerminal.tsx` carrega `pdfjs-dist`, `tesseract.js` e `html2pdf.js` estritamente sob demanda quando o visitante anexa um PDF/imagem ou exporta o dossiê A4.
  - Imagens otimizadas (`<= 1920px`), `sizes` precisos em todos os `<Image fill>`, `formats: ['image/avif', 'image/webp']`, cache HTTP de 30 dias em `next.config.ts` e `poster` WebP + fallback H.264 MP4 (`+faststart`) para os vídeos do Hero e `/lean-ops`.
- **Backend AI Profiler (Supabase Edge Function + Caminho A / Telemetria V2):**
  - `supabase/functions/ai-profiler/index.ts` (Deno/TS) valida o payload preservando formatação original (`\n` e aspas), aplica rate limiting, carrega o `system_prompt` **de forma privada** a partir da tabela `public.ai_profiler_config` (RLS restritiva, leitura somente via `SUPABASE_SERVICE_ROLE_KEY`, com fallback para Secret `AI_PROFILER_SYSTEM_PROMPT` — nunca versionado no repositório público), chama a API Google Gemini com fallback automático entre modelos (`GEMINI_API_KEY` via Secret no Supabase) e grava telemetria V2 (`supabase/migrations/20261217000000_ai_profiler_v2.sql`) preservando as premissas da V1.
  - O front-end possui `AbortController` (timeout de 20s) e fallback comercial Fail-Safe PLG direto para WhatsApp.
  - O repositório privado `supabase-keepalive` (fora deste, porque o GitHub desliga rotinas agendadas de repositórios públicos após 60 dias sem atividade) chama todo dia (5 consultas) a função `public.keepalive()` do `LABS_SANDBOX` (`SELECT now()`, sem acesso a tabelas; `supabase/migrations/20261221000000_keepalive.sql`) para evitar pausa por inatividade no plano Free.

---

## 2. Variáveis de Ambiente

| Variável | Onde | Finalidade |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | Vercel / `.env.local` | URL canônica (`https://cfcarreira.com.br`) |
| `NEXT_PUBLIC_SUPABASE_URL` | Vercel / `.env.local` | URL do projeto `LABS_SANDBOX` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Vercel / `.env.local` | Chave pública `anon` do `LABS_SANDBOX` |
| `GEMINI_API_KEY` | Supabase Secret (`LABS_SANDBOX`) | Chave da API Google Gemini (nunca no front-end) |

---

## 3. Desenvolvimento e Validação

```bash
npm ci
npm run dev
```

### Suíte de verificação
```bash
python tools/validate_project.py
node --test tests/test_ai_profiler.mjs
npx tsc --noEmit
npm run lint
npm run build
python tests/test_e2e_compare.py --url http://127.0.0.1:3000
```

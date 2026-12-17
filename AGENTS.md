<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Diretrizes do Projeto `home-page` (`cfcarreira.com.br`)

## Visão Geral
Portfólio interativo e laboratório de IA aplicada / Revenue Engineering de Carlos Felipe Carreira (Next.js 16, React 19, Tailwind CSS v4, Framer Motion 13, Supabase Edge Functions).

## Regras Inegociáveis
1. **Preservação editorial e visual:** Não alterar copy existente em `pt`/`en`/`zh`, quebras de linha (`<br />`), tamanhos de fonte (`clamp(...)`), paleta (`categoryTheme`) nem trocar criativos por ativos diferentes sem autorização explícita.
2. **Paridade trilíngue (`PT`, `EN`, `ZH`):** Toda string visível (incluindo o Template Fantasma A4 do PDF e alertas) deve residir em `app/context/translations.ts` com paridade exata entre os três idiomas (`python tools/validate_project.py`).
3. **Coexistência no domínio `cfcarreira.com.br`:** O domínio principal hospeda também `/sdr-cockpit/` e `/sdr-cockpit/extensao/` em infraestrutura separada. Nunca alterar caminhos ou regras que afetem `/sdr-cockpit/*`.
4. **Segredos nunca versionados:** `GEMINI_API_KEY` e `SUPABASE_SERVICE_ROLE_KEY` residem exclusivamente nos Secrets do Supabase (`LABS_SANDBOX`, ref `inbzbxgvpmhpogijsiki`). No front-end entram apenas variáveis públicas `NEXT_PUBLIC_*`.

## Validação Local
```bash
python tools/validate_project.py
node --test tests/test_ai_profiler.mjs
npx tsc --noEmit
npm run lint
npm run build
```

## Case Studies
Ao criar ou editar páginas de Case Study (como `/lean-ops`), seguir `.agents/rules/case-study-standards.md` e `.agents/skills/case-study-framework/SKILL.md`.

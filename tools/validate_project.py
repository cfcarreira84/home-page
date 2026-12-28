#!/usr/bin/env python3
"""
Validação estática completa do projeto home-page (R013):
1. Paridade 100% de chaves e estrutura entre pt, en e zh em app/context/translations.ts.
2. Integridade de mídia: todas as referências em public/ existem, zero imagens > 2400px, OGs < 200 KB.
3. Ausência de órfãos/conflitos removidos, zero URLs de staging hardcoded, zero Make.com legado.
4. Verificação de regressões de motion/performance (zero filter:blur animado, zero getBoundingClientRect
   em Navbar, zero eager import de pdfjs-dist/tesseract.js, zero <video autoPlay> em massa no FilterGrid).
5. Higiene de segredos (sem chaves Google/Supabase reais commitadas).
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path
from PIL import Image

Image.MAX_IMAGE_PIXELS = None

ROOT = Path(__file__).resolve().parent.parent
APP = ROOT / "app"
PUBLIC = ROOT / "public"


def check_i18n_parity() -> list[str]:
    errors: list[str] = []
    ts_path = (APP / "context" / "translations.ts").as_posix()
    js = f"""
import {{ translations }} from 'file://{ts_path}';
function collectKeys(obj, prefix = '') {{
  const out = [];
  if (Array.isArray(obj)) {{
    out.push(`${{prefix}}[len=${{obj.length}}]`);
    obj.forEach((item, idx) => {{
      if (item && typeof item === 'object') {{
        out.push(...collectKeys(item, `${{prefix}}[${{idx}}]`));
      }}
    }});
    return out;
  }}
  if (obj && typeof obj === 'object') {{
    for (const k of Object.keys(obj).sort()) {{
      const p = prefix ? `${{prefix}}.${{k}}` : k;
      if (typeof obj[k] === 'object' && obj[k] !== null) {{
        out.push(...collectKeys(obj[k], p));
      }} else {{
        out.push(p);
      }}
    }}
  }}
  return out;
}}
console.log(JSON.stringify({{
  pt: collectKeys(translations.pt),
  en: collectKeys(translations.en),
  zh: collectKeys(translations.zh),
}}));
"""
    r = subprocess.run(["node", "--input-type=module", "-e", js], capture_output=True, text=True)
    if r.returncode != 0:
        return [f"Falha ao importar translations.ts via Node: {r.stderr.strip()}"]
    data = json.loads(r.stdout)
    pt_set = set(data["pt"])
    for lang in ("en", "zh"):
        lang_set = set(data[lang])
        missing = sorted(pt_set - lang_set)
        extra = sorted(lang_set - pt_set)
        if missing:
            errors.append(f"i18n {lang} faltando chaves: {missing[:10]}")
        if extra:
            errors.append(f"i18n {lang} chaves extras: {extra[:10]}")
    print(f"[OK] i18n parity: pt={len(data['pt'])}, en={len(data['en'])}, zh={len(data['zh'])} chaves/itens")
    return errors


def check_assets() -> list[str]:
    errors: list[str] = []
    # Arquivos proibidos / órfãos removidos
    forbidden = [
        ROOT / "package-GalaxyBook_eira.json",
        ROOT / "package-lock-GalaxyBook_eira.json",
        PUBLIC / "file.svg",
        PUBLIC / "globe.svg",
        PUBLIC / "next.svg",
        PUBLIC / "vercel.svg",
        PUBLIC / "window.svg",
        APP / "components" / "SplashScreen.tsx",
    ]
    for p in forbidden:
        if p.exists():
            errors.append(f"Arquivo proibido/órfão ainda existe: {p.relative_to(ROOT)}")

    # Verificar se todas as rotas de mídia citadas em app/ existem em public/
    ref_re = re.compile(r'["\'](/(?:images|footages|shapes)/[^"\']+)["\']')
    referenced: set[str] = set()
    for src in list(APP.rglob("*.ts")) + list(APP.rglob("*.tsx")):
        text = src.read_text(encoding="utf-8")
        for m in ref_re.findall(text):
            clean = re.split(r"[?#]", m, maxsplit=1)[0]
            referenced.add(clean)
            target = PUBLIC / clean.lstrip("/")
            if not target.exists():
                errors.append(f"Asset ausente em public/: {m} (referenciado em {src.relative_to(ROOT)})")

    # Verificar dimensões e tamanhos máximos de imagens
    for img_path in sorted((PUBLIC / "images").rglob("*.jpg")):
        with Image.open(img_path) as im:
            w, h = im.size
        size_kb = img_path.stat().st_size / 1024
        if w > 2400 or h > 2400:
            errors.append(f"Imagem acima de 2400px: {img_path.relative_to(ROOT)} ({w}x{h})")
        if img_path.name.startswith("og-") and (w != 1200 or h != 630 or size_kb >= 200):
            errors.append(f"Imagem OG fora do padrão (1200x630 < 200 KB): {img_path.name} ({w}x{h}, {size_kb:.1f} KB)")

    print(f"[OK] Assets conferidos: {len(referenced)} caminhos referenciados em app/, imagens dentro do teto <= 2400px")
    return errors


def check_code_patterns() -> list[str]:
    errors: list[str] = []

    forbidden_global = [
        (r"labscarreira\.vercel\.app", "URL de staging labscarreira.vercel.app ainda presente em app/"),
        (r"hook\.us2\.make\.com", "Webhook legado do Make.com ainda presente em app/"),
        (r"filter:\s*['\"]blur\(", "Animacao de filter: blur() ainda presente em app/"),
        (r"SplashScreen", "Referencia a SplashScreen ainda presente em app/"),
        (r"ssr:\s*false", "Uso de ssr: false ainda presente em app/"),
    ]
    for src in list(APP.rglob("*.ts")) + list(APP.rglob("*.tsx")):
        text = src.read_text(encoding="utf-8")
        for pat, msg in forbidden_global:
            if re.search(pat, text):
                errors.append(f"{msg} ({src.relative_to(ROOT)})")

    # Navbar não pode usar getBoundingClientRect
    navbar = (APP / "components" / "Navbar.tsx").read_text(encoding="utf-8")
    if "getBoundingClientRect" in navbar:
        errors.append("Navbar.tsx ainda usa getBoundingClientRect()")
    if "IntersectionObserver" not in navbar:
        errors.append("Navbar.tsx deve usar IntersectionObserver")

    # AgentTerminal não pode ter eager import de pdfjs-dist / tesseract.js no topo
    terminal = (APP / "components" / "AgentTerminal.tsx").read_text(encoding="utf-8")
    if re.search(r"^\s*import\s+.*(pdfjs-dist|tesseract\.js)", terminal, re.M):
        errors.append("AgentTerminal.tsx ainda faz eager import de pdfjs-dist ou tesseract.js")
    if "ai-profiler" not in terminal or "AbortController" not in terminal:
        errors.append("AgentTerminal.tsx deve chamar ai-profiler com AbortController")

    # FilterGrid não deve renderizar 19 <video autoPlay> incondicionalmente e deve usar arco + onPlaying
    fgrid = (APP / "components" / "FilterGrid.tsx").read_text(encoding="utf-8")
    if "shouldMountVideo" not in fgrid or "onPlaying" not in fgrid or "activeFilterPill" not in fgrid:
        errors.append("FilterGrid.tsx deve usar shouldMountVideo (arco + hover), onPlaying e layoutId activeFilterPill")
    if "autoPlay" in fgrid.split("export default function FilterGrid")[0]:
        errors.append("FilterGrid.tsx não deve usar autoPlay nos 19 vídeos do arsenal")
    if "mix-blend-difference" in fgrid:
        errors.append("FilterGrid.tsx ainda usa mix-blend-difference no titulo")

    # lean-ops/layout.tsx não deve duplicar sufixo no title
    lean_layout = (APP / "lean-ops" / "layout.tsx").read_text(encoding="utf-8")
    if "| Carlos Felipe Carreira\"" in lean_layout.splitlines()[3]:
        errors.append("lean-ops/layout.tsx ainda duplica sufixo no title")

    # Edge Function não deve conter system prompt hardcoded em repositório público (Caminho A)
    edge_fn = (ROOT / "supabase" / "functions" / "ai-profiler" / "index.ts").read_text(encoding="utf-8")
    if "ai_profiler_config" not in edge_fn or "AI_PROFILER_SYSTEM_PROMPT" not in edge_fn:
        errors.append("Edge Function ai-profiler deve ler prompt privado de ai_profiler_config / AI_PROFILER_SYSTEM_PROMPT")
    if "VERIFIED FACTS" in edge_fn or "Attimo Turnaround" in edge_fn:
        errors.append("System prompt editorial encontrado hardcoded na Edge Function (viola Caminho A)")

    # Migration V2 não deve conter INSERT/seed do prompt privado no repositório público
    mig_sql = (ROOT / "supabase" / "migrations" / "20261217000000_ai_profiler_v2.sql").read_text(encoding="utf-8")
    if "CREATE TABLE IF NOT EXISTS public.ai_profiler_config" not in mig_sql:
        errors.append("Migration V2 deve definir a tabela privada public.ai_profiler_config")
    if re.search(r"\bINSERT\s+INTO\b", mig_sql, re.I):
        errors.append("Migration V2 no repo público não deve conter INSERT/seed de prompt")

    print("[OK] Padrões de arquitetura, motion, SSR, SEO e i18n validados")
    return errors


def check_secrets() -> list[str]:
    errors: list[str] = []
    secret_patterns = [
        r"AIza[0-9A-Za-z\-_]{35}",
        r"sb_secret_[0-9A-Za-z\-_]+",
        r"sbp_[0-9A-Za-z]{20,}",
        r"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\.[0-9A-Za-z\-_]+\.[0-9A-Za-z\-_]+",
    ]
    scan_dirs = [APP, ROOT / "supabase", ROOT / ".github", ROOT / "tools", ROOT / "tests"]
    for d in scan_dirs:
        if not d.exists():
            continue
        for f in d.rglob("*"):
            if f.is_file() and f.suffix in {".ts", ".tsx", ".js", ".mjs", ".py", ".yml", ".yaml", ".sql", ".md", ".json"}:
                content = f.read_text(encoding="utf-8", errors="ignore")
                for pat in secret_patterns:
                    if re.search(pat, content):
                        errors.append(f"Possível segredo detectado em {f.relative_to(ROOT)} (padrão {pat})")
    print("[OK] Higiene de segredos: nenhum segredo detectado")
    return errors


def main() -> int:
    all_errors: list[str] = []
    all_errors.extend(check_i18n_parity())
    all_errors.extend(check_assets())
    all_errors.extend(check_code_patterns())
    all_errors.extend(check_secrets())

    if all_errors:
        print("\nFALHAS ENCONTRADAS:")
        for e in all_errors:
            print(f"  - {e}")
        return 1

    print("\nTUDO VERDE: validate_project.py passou com 0 erros.")
    return 0


if __name__ == "__main__":
    sys.exit(main())

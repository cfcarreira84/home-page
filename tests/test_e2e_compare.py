#!/usr/bin/env python3
"""
Suíte E2E Playwright (Desktop 1440x900 + Mobile 390x844) para home-page (R013).
Pode rodar contra http://127.0.0.1:3000 (next start local) ou URL de Preview da Vercel.

Uso:
  python tests/test_e2e_compare.py --url http://127.0.0.1:3000 [--out ./tmp/e2e]
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright


def check_ssr_and_seo(base_url: str) -> dict:
    has_proxy = bool(os.environ.get("HTTPS_PROXY") or os.environ.get("HTTP_PROXY"))
    opener = urllib.request.build_opener()

    def fetch_text(path: str) -> str:
        req = urllib.request.Request(f"{base_url.rstrip('/')}{path}", headers={"User-Agent": "R013-Validator/1.0"})
        with opener.open(req, timeout=20) as r:
            assert r.status == 200, f"{path} retornou {r.status}"
            return r.read().decode("utf-8", errors="replace")

    home_html = fetch_text("/")
    assert "Domínio Técnico" in home_html, "Home SSR não entregou conteúdo do FilterGrid"
    assert "A Base por trás do Lab" in home_html, "Home SSR não entregou conteúdo da AboutSection"
    assert 'rel="canonical"' in home_html, "Home sem link canonical"
    assert "https://cfcarreira.com.br" in home_html, "Home sem URL canônica cfcarreira.com.br"
    assert "labscarreira.vercel.app" not in home_html, "Home ainda referencia labscarreira.vercel.app"

    lean_html = fetch_text("/lean-ops")
    assert "Lean Ops: Cockpit Comercial com IA a Custo Zero | Carlos Felipe Carreira</title>" in lean_html
    assert "Carlos Felipe Carreira | Carlos Felipe Carreira" not in lean_html, "Título duplicado em /lean-ops"

    robots_txt = fetch_text("/robots.txt")
    assert "https://cfcarreira.com.br/sitemap.xml" in robots_txt
    assert "labscarreira.vercel.app" not in robots_txt

    sitemap_xml = fetch_text("/sitemap.xml")
    assert "https://cfcarreira.com.br" in sitemap_xml
    assert "labscarreira.vercel.app" not in sitemap_xml

    return {"ssr_home_bytes": len(home_html), "ssr_lean_ops_bytes": len(lean_html)}


def run_browser_checks(base_url: str, out_dir: Path | None) -> dict:
    proxy_url = os.environ.get("HTTPS_PROXY") or os.environ.get("HTTP_PROXY")
    is_local = "127.0.0.1" in base_url or "localhost" in base_url
    launch_kwargs = {"headless": True}
    if proxy_url and not is_local:
        launch_kwargs["proxy"] = {"server": proxy_url}

    results = {}
    with sync_playwright() as p:
        browser = p.chromium.launch(**launch_kwargs)

        # 1. Desktop 1440x900 (cold load, sem SplashScreen bloqueante)
        ctx = browser.new_context(viewport={"width": 1440, "height": 900}, ignore_https_errors=not is_local)
        page = ctx.new_page()
        failed, console_errors, bytes_by_type = [], [], {}

        def on_resp(resp):
            if resp.status >= 400 and "ai-profiler" not in resp.url:
                failed.append((resp.status, resp.url))
            cl = resp.headers.get("content-length")
            sz = int(cl) if cl and cl.isdigit() else 0
            if sz == 0:
                try:
                    sz = len(resp.body())
                except Exception:
                    sz = 0
            t = resp.request.resource_type
            bytes_by_type[t] = bytes_by_type.get(t, 0) + sz

        page.on("response", on_resp)
        page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)

        page.goto(base_url, wait_until="networkidle", timeout=60000)
        assert page.locator("#splash-screen-root").count() == 0, "SplashScreen bloqueante ainda presente"
        assert page.locator("h1").count() == 1, f"Esperado 1 H1, encontrado {page.locator('h1').count()}"
        assert page.locator("#arquitetura video").count() == 0, "FilterGrid montou <video> no topo antes de entrar na viewport"

        # Ao entrar na viewport, pré-aquece apenas os cards visíveis no arco (<= 5) e faz fade no hover
        page.locator("#arquitetura").scroll_into_view_if_needed()
        page.wait_for_timeout(400)
        warm_count = page.locator("#arquitetura video").count()
        assert 1 <= warm_count <= 5, f"Esperado pré-aquecimento apenas dos 3-5 cards do arco, encontrado {warm_count}"
        center_card = page.locator("[data-testid='filter-desktop-card-active']")
        assert center_card.count() == 1, f"Esperado 1 card central ativo no arco, encontrado {center_card.count()}"
        center_card.scroll_into_view_if_needed()
        center_card.hover()
        page.wait_for_timeout(400)

        # Testar troca de idioma para EN e ZH + fluxo completo do AgentTerminal (mock)
        page.route("**/functions/v1/ai-profiler", lambda route: route.fulfill(
            status=200,
            content_type="application/json",
            body=json.dumps({
                "analise_fit": "Strong executive fit for RevOps & Lean Ops.",
                "cases_relacionados": ["Lean Ops Cockpit", "AI SDR Engine"],
                "mensagem_conclusao": "Let's connect to discuss next steps."
            }),
        ))
        page.goto(f"{base_url}?lang=en", wait_until="networkidle", timeout=60000)
        page.locator("#sandbox").scroll_into_view_if_needed()
        page.locator("#sandbox button").first.click()
        assert len(page.locator("#sandbox textarea").input_value()) > 10, "Chip não preencheu textarea"
        page.locator("#sandbox button[title]").last.click()
        page.locator("#sandbox").get_by_text("NEW ANALYSIS").wait_for(timeout=5000)
        page.locator("#sandbox").get_by_text("NEW ANALYSIS").click()
        page.locator("#sandbox textarea").wait_for(timeout=5000)

        assert not console_errors, f"Erros de console desktop: {console_errors}"

        # Testar erro/timeout -> Fail-Safe WhatsApp + Nova Análise
        page.unroute("**/functions/v1/ai-profiler")
        page.route("**/functions/v1/ai-profiler", lambda route: route.fulfill(status=503, body='{"error":"unavailable"}'))
        page.locator("#sandbox textarea").fill("Scope with\n\"quotes\"")
        page.locator("#sandbox button[title]").last.click()
        page.locator("#sandbox").get_by_text("CONTINUE ON WHATSAPP").wait_for(timeout=5000)
        page.locator("#sandbox").get_by_text("NEW ANALYSIS").click()

        if out_dir:
            out_dir.mkdir(parents=True, exist_ok=True)
            page.goto(base_url, wait_until="networkidle", timeout=60000)
            page.screenshot(path=str(out_dir / "desktop-hero.png"))
            page.locator("#arquitetura").scroll_into_view_if_needed()
            page.wait_for_timeout(500)
            page.screenshot(path=str(out_dir / "desktop-filter.png"))
            page.locator("footer").scroll_into_view_if_needed()
            page.wait_for_timeout(300)
            page.screenshot(path=str(out_dir / "desktop-footer.png"))

        unexpected_console_errors = [
            msg for msg in console_errors
            if "status of 503" not in msg and "Simulation error: Error: HTTP 503" not in msg
        ]
        results["desktop"] = {
            "total_mb": round(sum(bytes_by_type.values()) / (1024 * 1024), 2),
            "bytes_by_type_kb": {k: round(v / 1024, 1) for k, v in sorted(bytes_by_type.items())},
            "failed": failed,
            "console_errors": unexpected_console_errors,
        }
        assert not failed, f"Falhas HTTP desktop: {failed}"
        assert not unexpected_console_errors, f"Erros de console desktop: {unexpected_console_errors}"
        ctx.close()

        # 2. Mobile 390x844
        m_ctx = browser.new_context(viewport={"width": 390, "height": 844}, ignore_https_errors=not is_local)
        m_page = m_ctx.new_page()
        m_bytes, m_failed, m_console = {}, [], []

        def on_m_resp(resp):
            if resp.status >= 400:
                m_failed.append((resp.status, resp.url))
            cl = resp.headers.get("content-length")
            sz = int(cl) if cl and cl.isdigit() else 0
            if sz == 0:
                try:
                    sz = len(resp.body())
                except Exception:
                    sz = 0
            t = resp.request.resource_type
            m_bytes[t] = m_bytes.get(t, 0) + sz

        m_page.on("response", on_m_resp)
        m_page.on("console", lambda m: m_console.append(m.text) if m.type == "error" else None)
        m_page.goto(base_url, wait_until="networkidle", timeout=60000)
        assert m_page.locator("#arquitetura video").count() == 0, "Mobile montou vídeos no FilterGrid"

        # Testar setas mobile do FilterGrid deslocando o scroll snap
        m_page.locator("#arquitetura").scroll_into_view_if_needed()
        m_page.wait_for_timeout(400)
        snap_box = m_page.locator("[data-testid='filter-mobile-carousel']")
        before_scroll = snap_box.evaluate("el => el.scrollLeft")
        m_page.locator("[data-testid='filter-mobile-next']").click()
        m_page.wait_for_timeout(500)
        after_scroll = snap_box.evaluate("el => el.scrollLeft")
        assert after_scroll > before_scroll, f"Seta mobile não deslocou scrollLeft ({before_scroll} -> {after_scroll})"

        # Testar legibilidade de AboutSection no mobile sem hover
        m_page.locator("#fundamentacao-base").scroll_into_view_if_needed()
        m_page.wait_for_timeout(300)
        desc_opacity = m_page.locator("[data-testid='about-formation-desc']").first.evaluate(
            "el => parseFloat(getComputedStyle(el).opacity)"
        )
        assert desc_opacity == 1.0, f"Descrição em AboutSection oculta no mobile (opacity={desc_opacity})"

        if out_dir:
            m_page.screenshot(path=str(out_dir / "mobile-diplomas.png"))
            m_page.locator("footer").scroll_into_view_if_needed()
            m_page.wait_for_timeout(300)
            m_page.screenshot(path=str(out_dir / "mobile-footer.png"))

        results["mobile"] = {
            "total_mb": round(sum(m_bytes.values()) / (1024 * 1024), 2),
            "bytes_by_type_kb": {k: round(v / 1024, 1) for k, v in sorted(m_bytes.items())},
            "failed": m_failed,
            "console_errors": m_console,
        }
        assert not m_failed, f"Falhas HTTP mobile: {m_failed}"
        assert not m_console, f"Erros de console mobile: {m_console}"
        m_ctx.close()

        # 3. /lean-ops + prefers-reduced-motion
        r_ctx = browser.new_context(viewport={"width": 1440, "height": 900}, reduced_motion="reduce", ignore_https_errors=not is_local)
        r_page = r_ctx.new_page()
        r_page.goto(f"{base_url.rstrip('/')}/lean-ops?lang=zh", wait_until="networkidle", timeout=60000)
        assert r_page.locator("h1").count() == 1, "/lean-ops deve ter exatamente 1 H1"
        assert "← / →" in r_page.content()
        assert "Use as setas" not in r_page.content(), "Texto PT vazou em /lean-ops?lang=zh"
        r_ctx.close()

        browser.close()
    return results


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", required=True)
    ap.add_argument("--out", default="")
    args = ap.parse_args()

    out_dir = Path(args.out) if args.out else None
    seo = check_ssr_and_seo(args.url)
    browser_res = run_browser_checks(args.url, out_dir)
    print(json.dumps({"seo": seo, "browser": browser_res}, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())

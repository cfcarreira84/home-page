#!/usr/bin/env python3
"""
Pipeline de otimização de criativos no padrão auren-mvp para home-page:
1. Redimensiona JPGs acima de 1920px de largura mantendo proporção exata (LANCZOS, JPEG progressivo q84).
2. Reotimiza JPGs acima de 150 KB sem alterar dimensões nem qualidade perceptível (strip EXIF/ICC).
3. Gera versões dedicadas OG/Twitter 1200x630 (< 200 KB) em public/images/og-home.jpg e og-lean-ops.jpg.
4. Extrai o 1º quadro dos vídeos do Hero/ExecutiveDeck em poster WebP leve (~30-60 KB).
5. Gera variante 720px mobile (sem crop, mesma proporção) e fallbacks MP4 H.264 (+faststart) para Hero/ExecutiveDeck.
"""
from __future__ import annotations

import shutil
import subprocess
from pathlib import Path
from PIL import Image, ImageOps

Image.MAX_IMAGE_PIXELS = None  # necessário para executive-bi.jpg (12000x8000)

ROOT = Path(__file__).resolve().parent.parent
IMAGES_DIR = ROOT / "public" / "images"
FOOTAGES_DIR = ROOT / "public" / "footages"

HERO_VIDEOS = [
    "ai-profiler-1080p-202608271650.webm",
    "lean-ops-1080p-202608242219.webm",
    "sdr-ai-1080p-202608242215.webm",
    "executive-bi-1080p-202608242218.webm",
    "high-ticket-sales-1080p-202608242220.webm",
]


def find_ffmpeg() -> str | None:
    candidates = [
        shutil.which("ffmpeg"),
        r"C:\Program Files (x86)\Freemake\COM\1.1\FFMPEG_43\ffmpeg.exe",
    ]
    for c in candidates:
        if c and Path(c).exists():
            return str(c)
    return None


def optimize_images() -> None:
    print("=== 1. Otimizando imagens em public/images ===")
    max_width = 1920
    for path in sorted(IMAGES_DIR.rglob("*.jpg")):
        if path.name in {"og-home.jpg", "og-lean-ops.jpg"}:
            continue
        before_kb = path.stat().st_size / 1024
        with Image.open(path) as im:
            im = ImageOps.exif_transpose(im).convert("RGB")
            w, h = im.size
            resized = False
            if w > max_width:
                new_h = round(h * (max_width / w))
                im = im.resize((max_width, new_h), Image.Resampling.LANCZOS)
                resized = True

            if resized or before_kb > 150:
                tmp = path.with_suffix(".tmp.jpg")
                im.save(tmp, format="JPEG", quality=84, optimize=True, progressive=True)
                after_kb = tmp.stat().st_size / 1024
                if resized or after_kb < before_kb * 0.95:
                    tmp.replace(path)
                    nw, nh = im.size
                    print(f"  [IMG] {path.relative_to(IMAGES_DIR)}: {w}x{h} ({before_kb:.1f} KB) -> {nw}x{nh} ({after_kb:.1f} KB)")
                else:
                    tmp.unlink()
                    print(f"  [KEEP] {path.relative_to(IMAGES_DIR)}: {w}x{h} ({before_kb:.1f} KB)")
            else:
                print(f"  [OK] {path.relative_to(IMAGES_DIR)}: {w}x{h} ({before_kb:.1f} KB)")

    og_specs = [
        (IMAGES_DIR / "ai-sdr.jpg", IMAGES_DIR / "og-home.jpg"),
        (IMAGES_DIR / "lean-ops.jpg", IMAGES_DIR / "og-lean-ops.jpg"),
    ]
    for src, dst in og_specs:
        if not src.exists():
            print(f"  [SKIP] {src.name} ausente; mantendo {dst.name}")
            continue
        with Image.open(src) as im:
            im = ImageOps.exif_transpose(im).convert("RGB")
            og = ImageOps.fit(im, (1200, 630), method=Image.Resampling.LANCZOS, centering=(0.5, 0.5))
            og.save(dst, format="JPEG", quality=82, optimize=True, progressive=True)
            print(f"  [OG] {dst.name}: 1200x630 ({dst.stat().st_size / 1024:.1f} KB)")


def optimize_hero_videos() -> None:
    print("\n=== 2. Gerando poster WebP, variante mobile 720px e fallbacks MP4 H.264 ===")
    ff = find_ffmpeg()
    if not ff:
        raise RuntimeError("ffmpeg não encontrado neste computador.")

    for name in HERO_VIDEOS:
        webm = FOOTAGES_DIR / name
        if not webm.exists():
            raise FileNotFoundError(webm)

        stem = webm.stem
        poster_png = FOOTAGES_DIR / f"{stem}-poster.tmp.png"
        poster_webp = FOOTAGES_DIR / f"{stem}-poster.webp"
        mp4 = FOOTAGES_DIR / f"{stem}.mp4"
        mobile_webm = FOOTAGES_DIR / f"{stem}-mobile.webm"
        mobile_mp4 = FOOTAGES_DIR / f"{stem}-mobile.mp4"

        # 1) Poster WebP do 1º quadro
        subprocess.run(
            [ff, "-y", "-i", str(webm), "-vframes", "1", str(poster_png)],
            check=True,
            capture_output=True,
        )
        with Image.open(poster_png) as im:
            im.convert("RGB").save(poster_webp, format="WEBP", quality=80, method=6)
        poster_png.unlink(missing_ok=True)

        # 2) Fallback MP4 H.264 HD (+faststart)
        subprocess.run(
            [
                ff, "-y", "-i", str(webm),
                "-c:v", "libx264", "-pix_fmt", "yuv420p", "-profile:v", "main",
                "-crf", "27", "-preset", "slow", "-movflags", "+faststart", "-an",
                str(mp4),
            ],
            check=True,
            capture_output=True,
        )

        # 3) Variante mobile 720px (sem crop, mesma proporção exata) WebM VP9 e MP4 H.264
        subprocess.run(
            [
                ff, "-y", "-i", str(webm),
                "-vf", "scale=720:-2",
                "-c:v", "libvpx-vp9", "-crf", "34", "-b:v", "0", "-row-mt", "1", "-an",
                str(mobile_webm),
            ],
            check=True,
            capture_output=True,
        )
        subprocess.run(
            [
                ff, "-y", "-i", str(webm),
                "-vf", "scale=720:-2",
                "-c:v", "libx264", "-pix_fmt", "yuv420p", "-profile:v", "main",
                "-crf", "28", "-preset", "slow", "-movflags", "+faststart", "-an",
                str(mobile_mp4),
            ],
            check=True,
            capture_output=True,
        )

        print(
            f"  [VID] {stem}: poster={poster_webp.stat().st_size / 1024:.1f} KB | "
            f"webm={webm.stat().st_size / 1024:.1f} KB | mp4={mp4.stat().st_size / 1024:.1f} KB | "
            f"mob.webm={mobile_webm.stat().st_size / 1024:.1f} KB | mob.mp4={mobile_mp4.stat().st_size / 1024:.1f} KB"
        )


def main() -> None:
    optimize_images()
    optimize_hero_videos()


if __name__ == "__main__":
    main()

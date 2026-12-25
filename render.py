#!/usr/bin/env python3
"""Render prototype boards to PNG with headless Microsoft Edge.

Usage:
    python render.py                 # all screens, 2x (3200x2240)
    python render.py --scale 1       # quick 1x preview
    python render.py --only 04       # only files whose name contains "04"
"""
import argparse
import os
import subprocess
import sys
import tempfile
import time

ROOT = os.path.dirname(os.path.abspath(__file__))
SCREENS = os.path.join(ROOT, "screens")
PNG = os.path.join(ROOT, "png")
EDGE_CANDIDATES = [
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
]


def find_browser():
    for p in EDGE_CANDIDATES:
        if os.path.exists(p):
            return p
    sys.exit("未找到 Edge / Chrome，请手动用浏览器打开 screens/*.html 截图。")



def build_web(files):
    """Rebuild lightweight WebP previews used by index.html (needs Pillow)."""
    try:
        from PIL import Image
    except Exception as e:
        print("skip WebP previews (Pillow not available):", e)
        return
    web = os.path.join(ROOT, "web")
    full_dir = os.path.join(web, "full")
    os.makedirs(full_dir, exist_ok=True)
    for name in files:
        base = name[:-5]
        src = os.path.join(PNG, base + ".png")
        if not os.path.exists(src):
            continue
        im = Image.open(src).convert("RGB")
        full = im.resize((1600, 1120), Image.LANCZOS)
        full.save(os.path.join(full_dir, base + ".webp"), "WEBP", quality=86, method=6)
        im.resize((1200, 840), Image.LANCZOS).save(os.path.join(web, base + ".webp"), "WEBP", quality=80, method=6)
    hero_dir = os.path.join(web, "hero")
    os.makedirs(hero_dir, exist_ok=True)
    for base in ("08-web-v2.1", "07-prd-v0.7-web-v2", "05-prd-v0.5-web-v1"):
        src = os.path.join(PNG, base + ".png")
        if os.path.exists(src):
            Image.open(src).convert("RGB").resize((800, 560), Image.LANCZOS).save(os.path.join(hero_dir, base + ".webp"), "WEBP", quality=78, method=6)
    print("WebP previews updated in web/ (1200px), web/hero/ (800px) and web/full/ (1600px)")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--scale", type=int, default=2)
    ap.add_argument("--only", default="")
    args = ap.parse_args()

    browser = find_browser()
    os.makedirs(PNG, exist_ok=True)
    files = sorted(f for f in os.listdir(SCREENS) if f.endswith(".html") and not f.startswith("_"))
    if args.only:
        files = [f for f in files if args.only in f]
    if not files:
        sys.exit("没有匹配的 screen 文件")

    with tempfile.TemporaryDirectory(prefix="tp-render-") as profile:
        for i, name in enumerate(files, 1):
            src = os.path.join(SCREENS, name)
            out = os.path.join(PNG, name.replace(".html", ".png"))
            cmd = [
                browser,
                "--headless=new",
                "--disable-gpu",
                "--hide-scrollbars",
                "--no-first-run",
                "--no-default-browser-check",
                "--disable-extensions",
                "--allow-file-access-from-files",
                f"--user-data-dir={profile}",
                f"--force-device-scale-factor={args.scale}",
                "--window-size=1600,1120",
                "--virtual-time-budget=2500",
                f"--screenshot={out}",
                "file:///" + src.replace("\\", "/"),
            ]
            t0 = time.time()
            proc = subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=90)
            ok = proc.returncode == 0 and os.path.exists(out) and os.path.getsize(out) > 20000
            print(f"[{i}/{len(files)}] {'OK ' if ok else 'FAIL'} {name} -> {os.path.basename(out)} ({time.time()-t0:.1f}s)")
        build_web(files)


if __name__ == "__main__":
    main()

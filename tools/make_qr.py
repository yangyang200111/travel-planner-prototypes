#!/usr/bin/env python3
"""Generate a resume-ready QR code + printable card for the prototype gallery.

Usage:
    python tools/make_qr.py https://your-domain.example/travel-planner-prototypes/
    python tools/make_qr.py <url> --out qr --ecc H

Outputs (into --out, default ./qr):
    qr-resume.png    square high-res QR (dark teal on white, 4-module quiet zone) — drop straight into a resume
    qr-resume.svg    vector QR — for print / InDesign / Word (crisp at any size)
    qr-card.png      1600×1000 "scan to view" card with title, two version-track badges and the URL
    qr-meta.json     URL, module count, ECC level, sizes, verification result
    resume-snippet.md  copy-paste resume lines (Chinese + English) with the real URL
"""
import argparse
import datetime
import json
import os
import sys

import qrcode
from qrcode.constants import ERROR_CORRECT_H, ERROR_CORRECT_Q, ERROR_CORRECT_M, ERROR_CORRECT_L
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT_VF = r"C:\Windows\Fonts\NotoSansSC-VF.ttf"
FONT_NUM = r"C:\Windows\Fonts\bahnschrift.ttf"
FONT_BD_FALLBACK = r"C:\Windows\Fonts\msyhbd.ttc"

TEAL_950 = "#072B28"
TEAL_900 = "#0A3A36"
TEAL_800 = "#0C4D47"
TEAL_700 = "#0E625B"
TEAL_600 = "#0F7B72"
TEAL_500 = "#12A094"
AMBER_700 = "#B45309"
AMBER_600 = "#D97706"
AMBER_500 = "#F59E0B"
INK = "#132B29"
INK2 = "#35504D"
INK3 = "#5C7672"
MUTED = "#849B97"
LINE = "#D9E7E3"

ECC = {"L": ERROR_CORRECT_L, "M": ERROR_CORRECT_M, "Q": ERROR_CORRECT_Q, "H": ERROR_CORRECT_H}


def font(size, weight=700, numeric=False):
    if numeric:
        try:
            return ImageFont.truetype(FONT_NUM, size)
        except Exception:
            pass
    try:
        f = ImageFont.truetype(FONT_VF, size)
        try:
            f.set_variation_by_axes([weight])
        except Exception:
            pass
        return f
    except Exception:
        try:
            return ImageFont.truetype(FONT_BD_FALLBACK, size)
        except Exception:
            return ImageFont.load_default()


def make_qr(url, ecc_level="H"):
    qr = qrcode.QRCode(version=None, error_correction=ECC[ecc_level], box_size=1, border=4)
    qr.add_data(url)
    qr.make(fit=True)
    return qr


def matrix_to_png(matrix, scale, fill=TEAL_900, back="#FFFFFF"):
    n = len(matrix)
    img = Image.new("RGB", (n * scale, n * scale), back)
    d = ImageDraw.Draw(img)
    for y, row in enumerate(matrix):
        x = 0
        while x < n:
            if row[x]:
                x0 = x
                while x < n and row[x]:
                    x += 1
                d.rectangle([x0 * scale, y * scale, x * scale - 1, y * scale + scale - 1], fill=fill)
            else:
                x += 1
    return img


def matrix_to_svg(matrix, fill=TEAL_900, back="#FFFFFF", unit=10):
    n = len(matrix)
    parts = []
    for y, row in enumerate(matrix):
        x = 0
        while x < n:
            if row[x]:
                x0 = x
                while x < n and row[x]:
                    x += 1
                parts.append(f"M{x0 * unit},{y * unit}h{(x - x0) * unit}v{unit}h-{(x - x0) * unit}z")
            else:
                x += 1
    size = n * unit
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}" width="{size}" height="{size}" shape-rendering="crispEdges">'
        f'<rect width="{size}" height="{size}" fill="{back}"/>'
        f'<path d="{"".join(parts)}" fill="{fill}"/></svg>\n'
    )


def verify(path, expected):
    try:
        import zxingcpp  # optional
        from PIL import Image as _Image
        res = zxingcpp.read_barcodes(_Image.open(path))
        txt = res[0].text if res else None
        return {"decoded": bool(txt), "matches": txt == expected, "text": txt}
    except Exception as e:
        return {"decoded": None, "matches": None, "note": f"decoder unavailable: {e}"}


def rounded(draw, box, r, **kw):
    draw.rounded_rectangle(box, radius=r, **kw)


def wrap_text(text, fnt, max_w, draw):
    lines, cur = [], ""
    for ch in text:
        if ch == "\n":
            lines.append(cur)
            cur = ""
            continue
        if draw.textlength(cur + ch, font=fnt) <= max_w:
            cur += ch
        else:
            lines.append(cur)
            cur = ch
    if cur:
        lines.append(cur)
    return lines


def wrap_url(url, fnt, max_w, draw):
    if draw.textlength(url, font=fnt) <= max_w:
        return [url]
    tokens, cur = [], ""
    for ch in url:
        cur += ch
        if ch in "/-?_&=":
            tokens.append(cur)
            cur = ""
    if cur:
        tokens.append(cur)
    lines, line = [], ""
    for t in tokens:
        if draw.textlength(line + t, font=fnt) <= max_w or not line:
            line += t
        else:
            lines.append(line)
            line = t
    if line:
        lines.append(line)
    return lines


def make_card(url, matrix, out_path, ecc_level, modules):
    W, H, SS = 1600, 1000, 2
    Wp, Hp = W * SS, H * SS

    # soft vertical gradient background
    bg = Image.new("RGB", (Wp, Hp))
    top, bot = (247, 251, 250), (233, 243, 239)
    bd = ImageDraw.Draw(bg)
    for yy in range(Hp):
        t = yy / (Hp - 1)
        bd.line([(0, yy), (Wp, yy)], fill=tuple(int(top[i] * (1 - t) + bot[i] * t) for i in range(3)))

    def S(*v):
        return [int(round(x * SS)) for x in v]

    # ambient circles
    glow = Image.new("RGBA", (Wp, Hp), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse(S(1180, -220, 1900, 500), fill=(251, 191, 36, 34))
    gd.ellipse(S(-260, 620, 420, 1300), fill=(18, 160, 148, 26))
    glow = glow.filter(ImageFilter.GaussianBlur(40 * SS))
    bg = Image.alpha_composite(bg.convert("RGBA"), glow).convert("RGB")

    # main white card + shadow
    shadow = Image.new("RGBA", (Wp, Hp), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    rounded(sd, S(46, 56, 1554, 966), 38 * SS, fill=(8, 58, 52, 70))
    shadow = shadow.filter(ImageFilter.GaussianBlur(22 * SS))
    img = Image.alpha_composite(bg.convert("RGBA"), shadow).convert("RGB")
    d = ImageDraw.Draw(img)
    rounded(d, S(44, 40, 1556, 950), 38 * SS, fill="#FFFFFF", outline="#DCEAE6", width=2 * SS)

    # ---------------- left: QR tile ----------------
    tile = S(88, 124, 676, 760)
    rounded(d, tile, 28 * SS, fill="#F8FCFB", outline="#D3E7E2", width=2 * SS)
    inner = 548 * SS
    tile_cx = (tile[0] + tile[2]) // 2
    tile_cy = (tile[1] + tile[3]) // 2 - 8 * SS
    n = len(matrix)
    scale = inner // n
    qr_img = matrix_to_png(matrix, scale, fill=TEAL_900, back="#FFFFFF")
    qx = tile_cx - qr_img.width // 2
    qy = tile_cy - qr_img.height // 2
    plate_pad = 10 * SS
    rounded(d, [qx - plate_pad, qy - plate_pad, qx + qr_img.width + plate_pad, qy + qr_img.height + plate_pad],
            12 * SS, fill="#FFFFFF", outline="#DCEBE7", width=1 * SS)
    img.paste(qr_img, (qx, qy))
    d = ImageDraw.Draw(img)

    f_cap = font(27 * SS, 800)
    cap = "扫码查看 · 手机长按识别"
    cw = d.textlength(cap, font=f_cap)
    d.text((tile_cx - cw / 2, 786 * SS), cap, font=f_cap, fill=TEAL_700)
    f_small = font(19 * SS, 600)
    sub = "建议打印 3 cm 见方（最小 2.5 cm）"
    sw = d.textlength(sub, font=f_small)
    d.text((tile_cx - sw / 2, 832 * SS), sub, font=f_small, fill=MUTED)

    # ---------------- divider ----------------
    d.line(S(724, 128, 724, 862), fill="#E6F0ED", width=2 * SS)

    # ---------------- right: copy ----------------
    X = 782 * SS
    # eyebrow
    d.rounded_rectangle([X, 128 * SS, X + 34 * SS, 132 * SS], radius=2 * SS, fill=AMBER_500)
    f_eye = font(22 * SS, 800)
    d.text((X + 48 * SS, 112 * SS), "AI 产品 · 版本原型图册", font=f_eye, fill=TEAL_700)

    # title
    f_title = font(78 * SS, 900)
    d.text((X - 2 * SS, 154 * SS), "旅游规划小助手", font=f_title, fill=TEAL_950)

    f_sub = font(33 * SS, 800)
    d.text((X, 266 * SS), "9 次迭代 · 11 张高保真原型板", font=f_sub, fill=TEAL_600)

    f_body = font(23 * SS, 500)
    y = 330 * SS
    for line in ["两条版本线分开标注，每个迭代节点一张板：", "触发原话 · 版本归属 · 界面原型 · 设计逻辑"]:
        d.text((X, y), line, font=f_body, fill=INK3)
        y += 38 * SS

    # two badges
    f_badge = font(21 * SS, 800)
    by = 428 * SS
    bh = 44 * SS
    b1 = "PRD 文档  v0.1 → v0.7"
    b1w = int(d.textlength(b1, font=f_badge)) + 40 * SS
    rounded(d, [X, by, X + b1w, by + bh], 11 * SS, fill="#FFFFFF", outline="#8ACDC3", width=2 * SS)
    d.text((X + 20 * SS, by + 7 * SS), b1, font=f_badge, fill=TEAL_700)
    b2 = "实际产品  Skill → 网页 v2.1"
    b2x = X + b1w + 12 * SS
    b2w = int(d.textlength(b2, font=f_badge)) + 40 * SS
    rounded(d, [b2x, by, b2x + b2w, by + bh], 11 * SS, fill=AMBER_600)
    d.text((b2x + 20 * SS, by + 7 * SS), b2, font=f_badge, fill="#FFFFFF")

    # bullets
    f_b = font(22 * SS, 600)
    bullets = [
        "8 张版本主版面 + 2 张细节放大 + 1 张总览",
        "Skill 首发 → 网页 v1 → 网页 v2 → 网页 v2.1",
        "含版本对应表：PRD v0.1–v0.2 仅文档，网页 v2.1 无新 PRD",
    ]
    y = 502 * SS
    for line in bullets:
        d.ellipse([X + 3 * SS, y + 11 * SS, X + 11 * SS, y + 19 * SS], fill=TEAL_500)
        d.text((X + 24 * SS, y), line, font=f_b, fill=INK2)
        y += 36 * SS

    # URL block
    uy1, uy2 = 632 * SS, 792 * SS
    rounded(d, [X, uy1, 1512 * SS, uy2], 18 * SS, fill="#F3FAF8", outline="#CDE6E0", width=2 * SS)
    f_ul = font(19 * SS, 800)
    d.text((X + 22 * SS, uy1 + 14 * SS), "扫码或访问链接", font=f_ul, fill=TEAL_700)
    maxw = 1512 * SS - X - 44 * SS
    f_url, lines = None, None
    for fs in (24, 22, 20):
        cand = font(fs * SS, 700)
        if d.textlength(url, font=cand) <= maxw:
            f_url, lines = cand, [url]
            break
    if f_url is None:
        f_url = font(21 * SS, 700)
        lines = wrap_url(url, f_url, maxw, d)
    yy = uy1 + 46 * SS
    for ln in lines[:3]:
        d.text((X + 22 * SS, yy), ln, font=f_url, fill=TEAL_900)
        yy += 32 * SS

    f_foot = font(19 * SS, 600)
    d.text((X, 868 * SS), "可贴简历 / 邮件签名 / 作品集 PDF · 示例数据非实时", font=f_foot, fill=MUTED)
    d.text((1512 * SS, 868 * SS), "2026-12-24", font=font(19 * SS, 600, numeric=True), fill=MUTED, anchor="ra")

    out = img.resize((W, H), Image.LANCZOS)
    out.save(out_path, "PNG", optimize=True)


def make_snippet(url, out_path):
    txt = f"""# 简历 / 邮件文案（配二维码使用）

> 二维码指向：{url}
> 建议打印尺寸：3 cm × 3 cm（最小不低于 2.5 cm）；四周留白 ≥ 4 个码点；白底深色码，不要压在照片或深色底上。

## 中文 · 两行版（推荐，放在项目经历右侧或末尾）

旅游规划小助手｜AI 产品设计（个人项目）
0→1 完成 PRD v0.1–v0.7 共 7 版需求迭代，落地 Skill 规则包与网页 v1 / v2 / v2.1；11 张版本原型图册：[二维码] {url}

## 中文 · 一行版（空间紧张时）

旅游规划小助手 · 9 次迭代 / 11 张版本原型图：{url} [二维码]

## 中文 · 详细版（项目描述 + 右侧竖排二维码）

**旅游规划小助手**｜AI 产品经理（个人项目）　[二维码]
- 需求：PRD v0.1–v0.7 共 7 版迭代，把“不编造实时信息”收敛为三区输出、来源 + 查询时间、查询失败降级等可执行规则（18 条验收用例）。
- 交付：Skill 规则包（PRD v0.3 首发，随 v0.4 / v0.4+ / v0.5 / v0.6 迭代）+ 网页 v1（单页聊天）+ 网页 v2 / v2.1（双栏工作台，含可回退步骤条、行程卡、SVG 行程地图）。
- 原型：11 张高保真原型板，覆盖 PRD 文档版本与实际产品版本两条线：{url}

## English · one-liner (for English resumes)

Travel Planner Copilot — AI Product Design (personal project): 7 PRD iterations (v0.1–v0.7) shipped as a Skill rule-pack and Web v1 / v2 / v2.1; 11 high-fidelity version prototypes: {url} [QR]

## 排版提示

- 二维码放正文右侧或页眉右上角，尺寸 3 cm 左右（不小于 2.5 cm），白底方框，不要加圆角遮罩或中心 Logo。
- 二维码旁边一定保留可点击 / 可复制的文字链接（ATS 简历解析只读文字，不识别图片）。
- 导出 PDF 后，把简历按 100% 打印一页，用手机（微信扫一扫 / 相机）实测一次；也测一下手机屏幕上的二维码。
- 面试时提前准备一份 PDF 版图册，防止现场网络不可用。
"""
    with open(out_path, "w", encoding="utf-8") as f:
        f.write(txt)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("url", help="public URL where travel-planner-prototypes is hosted")
    ap.add_argument("--out", default=os.path.join(ROOT, "qr"), help="output directory")
    ap.add_argument("--ecc", default="H", choices=["L", "M", "Q", "H"])
    args = ap.parse_args()

    url = args.url.strip()
    if not url.startswith(("http://", "https://")):
        sys.exit("URL 需以 http:// 或 https:// 开头")
    os.makedirs(args.out, exist_ok=True)

    qr = make_qr(url, args.ecc)
    matrix = qr.get_matrix()
    n = len(matrix)
    modules = qr.modules_count

    # 1) square PNG, target ≈ 1200 px, integer module size to keep edges crisp
    scale = max(8, (1200 + n - 1) // n)
    qr_img = matrix_to_png(matrix, scale, fill=TEAL_900, back="#FFFFFF")
    png_path = os.path.join(args.out, "qr-resume.png")
    qr_img.save(png_path, "PNG", optimize=True)

    # 2) vector SVG
    svg_path = os.path.join(args.out, "qr-resume.svg")
    with open(svg_path, "w", encoding="utf-8") as f:
        f.write(matrix_to_svg(matrix, fill=TEAL_900, back="#FFFFFF", unit=10))

    # 3) card
    card_path = os.path.join(args.out, "qr-card.png")
    make_card(url, matrix, card_path, args.ecc, modules)

    # 4) verify (optional decoder)
    v1 = verify(png_path, url)
    v2 = verify(card_path, url)

    # 5) snippet + meta
    snippet_path = os.path.join(args.out, "resume-snippet.md")
    make_snippet(url, snippet_path)
    meta = {
        "url": url,
        "generated": datetime.datetime.now().isoformat(timespec="seconds"),
        "ecc": args.ecc,
        "modules": modules,
        "matrix_with_border": n,
        "module_px": scale,
        "qr_png": {"file": os.path.basename(png_path), "size": list(qr_img.size)},
        "qr_svg": os.path.basename(svg_path),
        "card_png": {"file": os.path.basename(card_path), "size": [1600, 1000]},
        "verify_png": v1,
        "verify_card": v2,
    }
    with open(os.path.join(args.out, "qr-meta.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=2)

    print(f"URL: {url}")
    print(f"ECC: {args.ecc} · modules: {modules}×{modules} (+4 quiet zone) · png module px: {scale}")
    print(f"  {png_path}  {qr_img.size[0]}×{qr_img.size[1]}")
    print(f"  {svg_path}")
    print(f"  {card_path}  1600×1000")
    print(f"  {snippet_path}")
    print(f"decode check png: {v1.get('decoded')} / matches: {v1.get('matches')}")
    print(f"decode check card: {v2.get('decoded')} / matches: {v2.get('matches')}")


if __name__ == "__main__":
    main()

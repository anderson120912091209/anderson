"""Collect official images/videos and page text from a company's site.

    python3 techbay/tools/fetch_site.py URL [URL ...] --out STORY/assets/official [--min 160]

For each page: loads it in Chromium, scrolls to trigger lazy images, opens collapsed FAQ /
accordion items (aria-expanded="false", <details>), then saves into --out:
  <asset files>         every image whose long side ≥ --min px, and every video (≤ 500 MB)
  _text-<page>.txt      the page's visible text — specs, prices, FAQ answers live here
  _links.txt            official social links found on the pages (X, YouTube, …) — the launch video is usually there
  _manifest.json        [{file, url, w, h, alpha, kb}] largest first
  _sheet.jpg            labelled contact sheet (grey background shows transparency)
"""
import argparse
import hashlib
import html
import json
import re
import subprocess
import tempfile
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128 Safari/537.36"
MEDIA = re.compile(r"\.(png|jpe?g|webp|avif|gif|mp4|webm|mov|m4v)$", re.I)
VIDEO = re.compile(r"\.(mp4|webm|mov|m4v)$", re.I)
CT_EXT = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/avif": ".avif",
          "image/gif": ".gif", "video/mp4": ".mp4", "video/webm": ".webm", "video/quicktime": ".mov"}

COLLECT_JS = r"""
async () => {
  for (let i = 0; i < 80; i++) {
    window.scrollBy(0, innerHeight * 0.9);
    await new Promise(r => setTimeout(r, 250));
    if (innerHeight + scrollY >= document.body.scrollHeight - 2) break;
  }
  document.querySelectorAll('button[aria-expanded="false"], details:not([open]) > summary')
    .forEach(b => { try { b.click() } catch (e) {} });
  await new Promise(r => setTimeout(r, 900));
  const urls = new Set(performance.getEntriesByType('resource').map(e => e.name));
  const add = u => { if (u && !u.startsWith('data:')) try { urls.add(new URL(u, location.href).href) } catch (e) {} };
  const largest = srcset => (srcset || '').split(',').map(s => s.trim().split(/\s+/))
    .filter(p => p[0]).sort((a, b) => parseFloat(b[1] || 0) - parseFloat(a[1] || 0))[0]?.[0];
  document.querySelectorAll('img').forEach(i => { add(i.currentSrc); add(i.src); add(largest(i.srcset)); });
  document.querySelectorAll('video, source').forEach(v => { add(v.src); add(v.poster); add(largest(v.srcset)); });
  document.querySelectorAll('meta[property="og:image"], meta[name="twitter:image"]').forEach(m => add(m.content));
  [...document.querySelectorAll('body *')].slice(0, 5000).forEach(el => {
    const bg = getComputedStyle(el).backgroundImage;
    if (bg && bg.includes('url(')) (bg.match(/url\(["']?[^"')]+/g) || []).forEach(m => add(m.replace(/^url\(["']?/, '')));
  });
  const html = document.documentElement.outerHTML.replace(/\\\//g, '/');
  (html.match(/["'(]((?:https?:)?\/[^"'()\s<>]+?\.(?:png|jpe?g|webp|avif|mp4|webm|mov)(?:\?[^"'()\s<>]*)?)["')]/gi) || [])
    .forEach(m => add(m.slice(1, -1)));
  const social = [...new Set([...document.querySelectorAll('a[href]')].map(a => a.href)
    .filter(h => /(^|\.)(x|twitter|youtube|youtu|vimeo|linkedin|github|instagram|threads)\.(com|be|net)\//.test(new URL(h).hostname + '/')))];
  return {urls: [...urls], text: document.body.innerText, title: document.title, social};
}
"""


def original_url(u: str) -> str | None:
    """Undo image-CDN wrappers (Next.js /_next/image?url=…) and keep only media URLs."""
    u = html.unescape(u).replace("\\u0026", "&").rstrip("\\")   # URLs scraped out of HTML / inline JSON
    p = urllib.parse.urlparse(u)
    if p.path.endswith("/_next/image"):
        inner = urllib.parse.parse_qs(p.query).get("url", [""])[0]
        return original_url(urllib.parse.urljoin(u, inner)) if inner else None
    return u if MEDIA.search(p.path) else None


def fetch(url: str, referer: str, out: Path, taken: set[str]) -> dict | None:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Referer": referer})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            size = int(r.headers.get("Content-Length") or 0)
            if size > 500 * 1024 * 1024:
                print(f"  skip (>{size >> 20} MB): {url}")
                return None
            data = r.read()
            ctype = r.headers.get_content_type()
    except Exception as e:  # noqa: BLE001 — one bad asset shouldn't stop the crawl
        print(f"  failed: {url} ({e})")
        return None
    path = urllib.parse.urlparse(url).path
    stem = re.sub(r"[^A-Za-z0-9._-]+", "_", "__".join(path.strip("/").split("/")[-2:]))[-80:] or "asset"
    if not MEDIA.search(stem):
        stem += CT_EXT.get(ctype, "")
    digest = hashlib.sha1(data).hexdigest()[:10]
    if digest in taken:
        return None
    taken.add(digest)
    dest = out / stem
    if dest.exists():
        dest = out / f"{dest.stem}-{digest[:4]}{dest.suffix}"
    dest.write_bytes(data)
    return {"file": dest.name, "url": url, "kb": len(data) // 1024}


def describe(out: Path, item: dict, min_side: int) -> dict | None:
    f = out / item["file"]
    if VIDEO.search(f.name):
        probe = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                                "stream=width,height:format=duration", "-of", "json", str(f)], capture_output=True, text=True)
        info = json.loads(probe.stdout or "{}")
        st = (info.get("streams") or [{}])[0]
        return {**item, "w": st.get("width"), "h": st.get("height"), "video": True,
                "seconds": round(float(info.get("format", {}).get("duration", 0)), 1)}
    try:
        im = Image.open(f)
        w, h = im.size
        alpha = im.mode in ("RGBA", "LA", "PA") and im.getchannel("A").getextrema()[0] < 250
    except Exception:  # noqa: BLE001 — not a decodable image (e.g. avif without plugin)
        return {**item, "w": None, "h": None}
    if max(w, h) < min_side:
        f.unlink()
        return None
    return {**item, "w": w, "h": h, "alpha": alpha}


def thin_sequences(out: Path, items: list[dict]) -> list[dict]:
    """Scroll animations ship as frame-000…frame-146 image sequences. Keep first/middle/last of each run."""
    groups: dict[str, list[dict]] = {}
    for it in items:
        groups.setdefault(re.sub(r"\d{2,}(?=\D*$)", "#", it["file"]), []).append(it)
    kept = []
    for pattern, run in groups.items():
        if len(run) < 8:
            kept += run
            continue
        run.sort(key=lambda it: it["file"])
        keep = {0, len(run) // 2, len(run) - 1}
        for i, it in enumerate(run):
            if i in keep:
                kept.append({**it, "sequence": f"{pattern} ({len(run)} frames)"})
            else:
                (out / it["file"]).unlink()
        print(f"  sequence {pattern}: {len(run)} frames, kept 3 (use --keep-sequences for all)")
    return kept


def contact_sheet(out: Path, items: list[dict]) -> None:
    cols, cw, ch = 6, 310, 286
    rows = (len(items) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * cw, max(rows, 1) * ch), (20, 20, 20))
    d = ImageDraw.Draw(sheet)
    for i, it in enumerate(items):
        x, y = (i % cols) * cw, (i // cols) * ch
        src = out / it["file"]
        try:
            if it.get("video"):
                tmp = Path(tempfile.mkstemp(suffix=".jpg")[1])
                subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", "1", "-i", str(src), "-frames:v", "1", str(tmp)], check=True)
                im = Image.open(tmp).convert("RGB")
            else:
                im = Image.open(src).convert("RGBA")
                bg = Image.new("RGBA", im.size, (128, 128, 128, 255))
                bg.alpha_composite(im)
                im = bg.convert("RGB")
            im.thumbnail((300, 240))
            sheet.paste(im, (x + 5, y + 5))
        except Exception:  # noqa: BLE001
            d.text((x + 10, y + 100), "(no preview)", fill=(200, 80, 80))
        label = f"{it['w']}x{it['h']}" + (f" {it['seconds']}s VIDEO" if it.get("video") else "") + (" [alpha]" if it.get("alpha") else "")
        d.text((x + 5, y + 250), it["file"][:44], fill=(255, 255, 0))
        d.text((x + 5, y + 266), label, fill=(210, 210, 210))
    sheet.save(out / "_sheet.jpg", quality=82)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("urls", nargs="+")
    ap.add_argument("--out", required=True, type=Path)
    ap.add_argument("--min", type=int, default=160, help="drop images whose long side is smaller (icons)")
    ap.add_argument("--keep-sequences", action="store_true", help="keep every frame of scroll-animation image sequences")
    args = ap.parse_args()
    out = args.out.resolve()
    out.mkdir(parents=True, exist_ok=True)

    found: dict[str, str] = {}
    social: set[str] = set()
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(user_agent=UA, viewport={"width": 1440, "height": 900})
        for url in args.urls:
            try:
                page.goto(url, wait_until="networkidle", timeout=60000)
            except Exception:  # noqa: BLE001 — sites with endless polling never go idle
                page.goto(url, wait_until="load", timeout=60000)
            res = page.evaluate(COLLECT_JS)
            name = re.sub(r"[^A-Za-z0-9]+", "-", urllib.parse.urlparse(url).path).strip("-") or "home"
            (out / f"_text-{name}.txt").write_text(f"{res['title']}\n{url}\n\n{res['text']}")
            media = {m for u in res["urls"] if (m := original_url(u))}
            social.update(res["social"])
            print(f"{url}: {len(media)} media URLs, text → _text-{name}.txt")
            for m in media:
                found.setdefault(m, url)
        browser.close()
    (out / "_links.txt").write_text("\n".join(sorted(social)) + "\n")
    print("social links:", ", ".join(sorted(social)) or "none")

    taken: set[str] = set()
    with ThreadPoolExecutor(8) as pool:
        got = [g for g in pool.map(lambda kv: fetch(kv[0], kv[1], out, taken), found.items()) if g]
    items = [d for g in got if (d := describe(out, g, args.min))]
    if not args.keep_sequences:
        items = thin_sequences(out, items)
    items.sort(key=lambda it: (not it.get("video"), -((it.get("w") or 0) * (it.get("h") or 0))))
    (out / "_manifest.json").write_text(json.dumps(items, ensure_ascii=False, indent=1))
    contact_sheet(out, items)
    print(f"kept {len(items)} assets → {out}  (look at _sheet.jpg)")


if __name__ == "__main__":
    main()

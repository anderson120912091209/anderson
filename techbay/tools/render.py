"""Render a story's slides.html → out/ig/NN.png (1080×1350) + out/overview.jpg, with layout QA.

    python3 techbay/tools/render.py STORY_DIR            # all slides
    python3 techbay/tools/render.py STORY_DIR 3 5        # only slides 3 and 5

QA runs on every render. Errors (missing image, fonts not loaded, leftover 【placeholder】) exit 1;
warnings (text crossing margins / footer, overflow, readability) are printed for a human or agent to fix.
"""
import sys
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

# Collects layout problems plus a font-size measurement for every text element.
QA_JS = r"""
() => {
  const issues = [], sizes = [];
  if (!document.fonts.check('900 40px "Noto Sans TC"', '測') || !document.fonts.check('800 40px "Inter Tight"', 'A'))
    issues.push({slide: 0, level: 'error', msg: 'web fonts not loaded (offline?)'});
  // rendered line count: cluster the tops of the text's line boxes
  const lineCount = el => {
    const r = document.createRange(); r.selectNodeContents(el);
    const tops = [...r.getClientRects()].map(x => x.top).sort((a, b) => a - b);
    const gap = parseFloat(getComputedStyle(el).fontSize) * 0.5;
    return tops.filter((t, k) => k === 0 || t - tops[k - 1] > gap).length;
  };
  const overlap = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 4 &&
                            Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 4;
  [...document.querySelectorAll('section.slide')].forEach((s, i) => {
    const n = i + 1, sr = s.getBoundingClientRect();
    const footTop = (s.querySelector('.foot') || s).getBoundingClientRect().top;
    const photos = [...s.querySelectorAll('.photo, .band')].map(f => f.getBoundingClientRect());
    // headlines are broken by hand with <br>; more lines than that means the browser had to wrap
    s.querySelectorAll('h1, h2, h3, .deck').forEach(el => {
      const want = el.querySelectorAll('br').length + 1, got = lineCount(el);
      if (got > want) issues.push({slide: n, level: 'warn',
        msg: `<${el.tagName.toLowerCase()}> wraps to ${got} lines (wrote ${want}) — shorten or re-break: "${el.textContent.trim().slice(0, 24)}"`});
    });
    s.querySelectorAll('img').forEach(img => {
      if (!img.complete || !img.naturalWidth) issues.push({slide: n, level: 'error', msg: 'image failed: ' + img.getAttribute('src')});
    });
    if (s.textContent.includes('【')) issues.push({slide: n, level: 'error', msg: 'leftover 【placeholder】 text'});
    s.querySelectorAll('h1,h2,h3,p,li,dt,dd,blockquote,figcaption,span,b,em,small').forEach(el => {
      if (el.closest('.foot,.chrome')) return;
      const r = el.getBoundingClientRect(); if (!r.width || !r.height) return;
      const ownText = [...el.childNodes].some(c => c.nodeType === 3 && c.textContent.trim());
      const txt = el.textContent.trim().replace(/\s+/g, ' ').slice(0, 28), tag = el.tagName.toLowerCase();
      const cs = getComputedStyle(el);
      if (ownText) sizes.push({slide: n, tag, cls: el.className || '', px: parseFloat(cs.fontSize),
                               mono: cs.fontFamily.includes('Mono'), text: txt});
      if (!['h1','h2','h3','p','li','dd','blockquote','figcaption'].includes(tag) || el.closest('.cta')) return;
      if (r.left < sr.left + 40 || r.right > sr.right - 40) issues.push({slide: n, level: 'warn', msg: `<${tag}> outside side margin: "${txt}"`});
      if (r.bottom > footTop - 12) issues.push({slide: n, level: 'warn', msg: `<${tag}> runs into footer: "${txt}"`});
      if (!el.closest('.photo, .band') && photos.some(p => overlap(r, p)))
        issues.push({slide: n, level: 'warn', msg: `<${tag}> overlaps the photo: "${txt}"`});
      if (el.scrollWidth > el.clientWidth + 1) issues.push({slide: n, level: 'warn', msg: `<${tag}> text overflows its box: "${txt}"`});
    });
  });
  return {issues, sizes};
}
"""


def readability_issue(m: dict) -> str | None:
    """Return a warning if a text element is too small to read on a phone, else None.

    m = {"slide": 4, "tag": "p", "cls": "body", "px": 26.0, "mono": False, "text": "接上信箱、行事曆…"}
    A 1080px-wide slide is shown ~390pt wide on a phone, so every px here appears at ~0.36pt.
    """
    # TODO(human): decide the minimum sizes — body copy vs. mono labels (credits, eyebrows, spec labels).
    return None


def overview(paths: list[Path], dest: Path) -> None:
    tw, th, g = 540, 675, 16
    cols = 5 if len(paths) > 6 else max(len(paths), 1)
    rows = (len(paths) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * tw + (cols + 1) * g, rows * th + (rows + 1) * g), (24, 24, 24))
    for i, p in enumerate(paths):
        im = Image.open(p).convert("RGB").resize((tw, th), Image.LANCZOS)
        sheet.paste(im, (g + (i % cols) * (tw + g), g + (i // cols) * (th + g)))
    sheet.save(dest, quality=90)


def render(story: Path, only: set[int]) -> int:
    src = story / "slides.html"
    out = story / "out" / "ig"
    out.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1180, "height": 1450}, device_scale_factor=1)
        page.goto(src.as_uri(), wait_until="networkidle")
        page.evaluate("document.fonts.ready")   # Noto Sans TC arrives in ~100 unicode-range slices
        page.wait_for_timeout(300)
        qa = page.evaluate(QA_JS)
        slides = page.locator("section.slide").all()
        for i, slide in enumerate(slides, start=1):
            if not only or i in only:
                slide.screenshot(path=str(out / f"{i:02d}.png"))
        browser.close()

    for stale in sorted(out.glob("*.png"))[len(slides):]:   # slides were removed since last render
        stale.unlink()
    overview(sorted(out.glob("*.png")), story / "out" / "overview.jpg")
    print(f"rendered {len(slides)} slides → {out.relative_to(story)}/ , overview → out/overview.jpg")

    issues = qa["issues"] + [{"slide": m["slide"], "level": "warn", "msg": w}
                             for m in qa["sizes"] if (w := readability_issue(m))]
    seen, errors = set(), 0
    for it in sorted(issues, key=lambda x: (x["slide"], x["level"])):
        if (it["slide"], it["msg"]) in seen or (only and it["slide"] and it["slide"] not in only):
            continue
        seen.add((it["slide"], it["msg"]))
        errors += it["level"] == "error"
        print(f"  {'ERROR' if it['level'] == 'error' else 'warn '}  slide {it['slide']:02d}  {it['msg']}")
    if not seen:
        print("  QA: clean")
    return 1 if errors else 0


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    sys.exit(render(Path(sys.argv[1]).resolve(), {int(a) for a in sys.argv[2:]}))

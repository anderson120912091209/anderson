"""Build 1080×1350 video slides: a techbay frame (STORY/video-frames.html) with clips of the
official film composited into its 16:9 window.

    python3 techbay/tools/video.py STORY_DIR

STORY/video.json:
    {"film": "assets/video/launch.mp4",
     "clips": [{"id": "health", "name": "04-health", "start": 37.0, "end": 51.5}]}
A clip may set its own "film" to use a different file than the top-level one.
`id` is the <section id> in video-frames.html; `name` starts with the page number it replaces.
"""
import json
import subprocess
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

VWIN_TOP = 440  # must match .vwin{top} in design/base.css


def build(story: Path) -> None:
    cfg = json.loads((story / "video.json").read_text())
    out = story / "out" / "video"
    out.mkdir(parents=True, exist_ok=True)
    if not cfg["clips"]:
        print("video.json has no clips — nothing to do")
        return

    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1180, "height": 1450})
        page.goto((story / "video-frames.html").as_uri(), wait_until="networkidle")
        page.evaluate("document.fonts.ready")
        for c in cfg["clips"]:
            page.locator(f"section#{c['id']}").screenshot(path=str(out / f"{c['name']}-frame.png"))
        browser.close()

    for c in cfg["clips"]:
        film = story / c.get("film", cfg["film"])
        has_audio = bool(subprocess.run(
            ["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", str(film)],
            capture_output=True, text=True).stdout.strip())
        dur = c["end"] - c["start"]
        graph = f"[0:v]scale=1080:608:flags=lanczos,fps=30[v];[1:v][v]overlay=0:{VWIN_TOP}:shortest=1,format=yuv420p[out]"
        maps = ["-map", "[out]"]
        if has_audio:
            graph += f";[0:a]afade=t=in:d=0.3,afade=t=out:st={dur - 0.6:.2f}:d=0.6[a]"
            maps += ["-map", "[a]", "-c:a", "aac", "-b:a", "192k"]
        subprocess.run([
            "ffmpeg", "-v", "error", "-y",
            "-ss", str(c["start"]), "-t", f"{dur:.2f}", "-i", str(film),
            "-loop", "1", "-i", str(out / f"{c['name']}-frame.png"),
            "-filter_complex", graph, *maps, "-t", f"{dur:.2f}",
            "-c:v", "libx264", "-crf", "17", "-preset", "slow", "-profile:v", "high", "-movflags", "+faststart",
            str(out / f"{c['name']}.mp4"),
        ], check=True)
        print("wrote", (out / f"{c['name']}.mp4").relative_to(story))


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    build(Path(sys.argv[1]).resolve())

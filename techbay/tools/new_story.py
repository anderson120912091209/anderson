"""Start a story folder from templates/story.

    python3 techbay/tools/new_story.py ghost-core --tag "GHOST CORE" --title "Ghost Core" [--date 2026-10-06]
    → techbay/stories/2026-10-06-ghost-core/  (slides.html, video-frames.html, video.json,
                                               article.md, social.md, facts.md, assets/official, assets/video)
"""
import argparse
import datetime as dt
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("slug", help="short kebab-case, e.g. ghost-core")
    ap.add_argument("--tag", required=True, help="top-right tag on every slide, e.g. 'GHOST CORE'")
    ap.add_argument("--title", required=True, help="working title for file headers")
    ap.add_argument("--date", default=dt.date.today().isoformat())
    args = ap.parse_args()

    slug = re.sub(r"[^a-z0-9]+", "-", args.slug.lower()).strip("-")
    story = ROOT / "stories" / f"{args.date}-{slug}"
    if story.exists():
        raise SystemExit(f"already exists: {story}")
    shutil.copytree(ROOT / "templates" / "story", story)
    for f in story.iterdir():
        if f.suffix in {".html", ".md", ".json"}:
            f.write_text(f.read_text().replace("{{TAG}}", args.tag.upper())
                                      .replace("{{TITLE}}", args.title)
                                      .replace("{{DATE}}", args.date.replace("-", ".")))
    (story / "assets" / "official").mkdir(parents=True)
    (story / "assets" / "video").mkdir(parents=True)
    print(story)


if __name__ == "__main__":
    main()

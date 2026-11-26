"""Export a ready-to-post folder: numbered JPGs, video stand-ins, and the copy.

    python3 techbay/tools/package.py STORY_DIR      → STORY/out/post/

JPGs are saved at quality 95 with 4:4:4 chroma (subsampling=0): default 4:2:0 halves colour
resolution and smears dark text edges on the lime background before Instagram recompresses again.
"""
import re
import shutil
import sys
from pathlib import Path
from PIL import Image


def package(story: Path) -> None:
    slug = re.sub(r"^\d{4}-\d{2}-\d{2}-", "", story.name)
    post = story / "out" / "post"
    if post.exists():
        shutil.rmtree(post)
    post.mkdir(parents=True)

    for png in sorted((story / "out" / "ig").glob("*.png")):
        Image.open(png).convert("RGB").save(post / f"{slug}-{png.stem}.jpg", quality=95, subsampling=0, optimize=True)
    for mp4 in sorted((story / "out" / "video").glob("*.mp4")):
        shutil.copy(mp4, post / f"{slug}-{mp4.stem[:2]}-video.mp4")
    if (story / "social.md").exists():
        shutil.copy(story / "social.md", post / "social.md")

    for f in sorted(post.iterdir()):
        print(f"  {f.name:<34} {f.stat().st_size / 1024:>7.0f} KB")
    print("ready →", post)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    package(Path(sys.argv[1]).resolve())

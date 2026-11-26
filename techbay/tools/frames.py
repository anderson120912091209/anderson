"""Skim a film, then pull full-resolution stills and UI crops from it.

    python3 techbay/tools/frames.py FILM --every 2           → <film dir>/_frames-sheet.jpg (timestamps labelled)
    python3 techbay/tools/frames.py FILM --at 7 21 43.5      → <film dir>/frame-007.0s.jpg …
    python3 techbay/tools/frames.py FILM --crop 102 1640 560 3840 1935 gpu-options
                                                             → <film dir>/gpu-options.jpg (x0 y0 x1 y1 in source pixels)
"""
import argparse
import json
import subprocess
import tempfile
from pathlib import Path
from PIL import Image, ImageDraw


def probe(film: Path) -> tuple[int, int, float]:
    r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                        "stream=width,height:format=duration", "-of", "json", str(film)], capture_output=True, text=True)
    info = json.loads(r.stdout)
    return info["streams"][0]["width"], info["streams"][0]["height"], float(info["format"]["duration"])


def still(film: Path, t: float, dest: Path) -> None:
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(t), "-i", str(film), "-frames:v", "1", "-q:v", "1", str(dest)], check=True)


def sheet(film: Path, every: float) -> Path:
    w, h, dur = probe(film)
    every = max(every, dur / 96)               # keep the sheet ≤ 96 frames
    tw, th, cols = 240, round(240 * h / w), 8
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(["ffmpeg", "-v", "error", "-i", str(film), "-vf", f"fps=1/{every},scale={tw}:{th}",
                        f"{tmp}/f_%04d.jpg"], check=True)
        frames = sorted(Path(tmp).glob("f_*.jpg"))
        rows = (len(frames) + cols - 1) // cols
        s = Image.new("RGB", (cols * tw, rows * (th + 16)), (0, 0, 0))
        d = ImageDraw.Draw(s)
        for i, f in enumerate(frames):
            x, y = (i % cols) * tw, (i // cols) * (th + 16)
            s.paste(Image.open(f), (x, y))
            d.text((x + 3, y + th + 2), f"{i * every:.0f}s", fill=(255, 255, 0))
    dest = film.parent / "_frames-sheet.jpg"
    s.save(dest, quality=80)
    print(f"{film.name}: {w}x{h}, {dur:.0f}s → {dest.name} ({len(frames)} frames, every {every:.1f}s)")
    return dest


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("film", type=Path)
    ap.add_argument("--every", type=float)
    ap.add_argument("--at", type=float, nargs="+")
    ap.add_argument("--crop", nargs=6, metavar=("T", "X0", "Y0", "X1", "Y1", "NAME"))
    args = ap.parse_args()
    film = args.film.resolve()

    if args.every:
        sheet(film, args.every)
    for t in args.at or []:
        dest = film.parent / f"frame-{t:05.1f}s.jpg"
        still(film, t, dest)
        print("still →", dest.name)
    if args.crop:
        t, x0, y0, x1, y1, name = args.crop
        with tempfile.NamedTemporaryFile(suffix=".jpg") as tmp:
            still(film, float(t), Path(tmp.name))
            Image.open(tmp.name).crop((int(x0), int(y0), int(x1), int(y1))).save(film.parent / f"{name}.jpg", quality=95)
        print("crop →", f"{name}.jpg")


if __name__ == "__main__":
    main()

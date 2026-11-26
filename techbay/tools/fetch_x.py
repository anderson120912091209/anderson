"""Fetch a post from X without logging in: author, date, text, the post it replies to / quotes,
plus its photos and the highest-quality video.

    python3 techbay/tools/fetch_x.py https://x.com/zainmfj/status/2107146556176798081 --out STORY/assets/video
    python3 techbay/tools/fetch_x.py URL --text-only          # just print the post (fact-checking replies)

Uses X's public embed endpoint (cdn.syndication.twimg.com) — the same one embedded tweets use.
"""
import argparse
import json
import math
import re
import subprocess
import urllib.request
from pathlib import Path

UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128 Safari/537.36"


def embed_token(tweet_id: str) -> str:
    """Port of the embed widget's token: ((id / 1e15) * π).toString(36) with zeros and '.' removed."""
    x = int(tweet_id) / 1e15 * math.pi
    digits = "0123456789abcdefghijklmnopqrstuvwxyz"
    whole, frac = int(x), x - int(x)
    s = ""
    while whole:
        whole, r = divmod(whole, 36)
        s = digits[r] + s
    s = (s or "0") + "."
    for _ in range(11):
        frac *= 36
        s += digits[int(frac)]
        frac -= int(frac)
    return re.sub(r"(0+|\.)", "", s)


def get(tweet_id: str) -> dict:
    for token in (embed_token(tweet_id), "4", "a"):
        url = f"https://cdn.syndication.twimg.com/tweet-result?id={tweet_id}&lang=en&token={token}"
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=30) as r:
                body = r.read()
            if body:
                return json.loads(body)
        except Exception:  # noqa: BLE001 — try the next token
            continue
    raise SystemExit(f"could not fetch tweet {tweet_id} (deleted, private, or age-restricted?)")


def show(d: dict, label: str = "") -> None:
    u = d.get("user", {})
    print(f"{label}@{u.get('screen_name')} ({u.get('name')}) · {d.get('created_at')} · ♥ {d.get('favorite_count')}")
    print(d.get("text", "").strip(), "\n")


def download(url: str, dest: Path) -> None:
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=600) as r:
        dest.write_bytes(r.read())


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("url")
    ap.add_argument("--out", type=Path)
    ap.add_argument("--text-only", action="store_true")
    ap.add_argument("--max-mb", type=int, default=400, help="pick a lower-bitrate video if the best one is bigger")
    args = ap.parse_args()

    tweet_id = re.search(r"(\d{10,})", args.url).group(1)
    d = get(tweet_id)
    if d.get("parent"):
        show(d["parent"], "↳ replying to ")
    show(d)
    if d.get("quoted_tweet"):
        show(d["quoted_tweet"], "quoting ")
    if args.text_only or not args.out:
        return

    out = args.out.resolve()
    out.mkdir(parents=True, exist_ok=True)
    (out / f"x-{tweet_id}.json").write_text(json.dumps(d, ensure_ascii=False, indent=1))
    handle = d.get("user", {}).get("screen_name", "x")
    for i, m in enumerate(d.get("mediaDetails", []), start=1):
        if m.get("type") == "photo":
            dest = out / f"x-{handle}-{tweet_id}-{i}.jpg"
            download(m["media_url_https"] + "?name=orig", dest)
            print("photo →", dest.name)
            continue
        variants = sorted((v for v in m.get("video_info", {}).get("variants", []) if v.get("content_type") == "video/mp4"),
                          key=lambda v: v.get("bitrate", 0), reverse=True)
        for v in variants:
            dur = m.get("video_info", {}).get("duration_millis", 0) / 1000
            if dur and v.get("bitrate", 0) * dur / 8 / 2**20 > args.max_mb:
                continue
            dest = out / f"x-{handle}-{tweet_id}-{i}.mp4"
            download(v["url"], dest)
            probe = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                                    "stream=width,height", "-of", "csv=p=0", str(dest)], capture_output=True, text=True)
            print(f"video → {dest.name}  {probe.stdout.strip()}  {dur:.0f}s  {dest.stat().st_size >> 20} MB")
            break


if __name__ == "__main__":
    main()

# techbay 報導工作台

從找新聞到可以發文的完整流程：每天一篇深度報導＋ IG 輪播＋ Threads 串文。

- **流程**：[PIPELINE.md](PIPELINE.md)（每天的排程任務照這份做）
- **編輯規範**：[guides/editorial.md](guides/editorial.md)
- **視覺規範**：[guides/design.md](guides/design.md)
- **報導紀錄**：[log.md](log.md)（發完文記得把狀態改成 `posted`）

## 資料夾

```
techbay/
  PIPELINE.md  log.md
  guides/      editorial.md, design.md
  design/      base.css（設計系統）、chrome.js（共用框架）
  brand/       logo、紋理
  templates/   story/（新報導範本，也是版型目錄）
  tools/       所有指令
  stories/     YYYY-MM-DD-slug/  ← 每篇一個資料夾
                 article.md  social.md  facts.md  candidates.md
                 slides.html  video-frames.html  video.json
                 assets/  research/  out/ig/  out/video/  out/post/ ← 發文用這個
```

## 指令

```bash
python3 tools/new_story.py SLUG --tag "TAG" --title "標題"     # 開新報導
python3 tools/fetch_site.py URL... --out stories/DIR/assets/official
python3 tools/fetch_x.py https://x.com/USER/status/ID --out stories/DIR/assets/video
python3 tools/frames.py FILM --every 2 | --at 7 21 | --crop T X0 Y0 X1 Y1 NAME
python3 tools/render.py stories/DIR [N ...]                    # 出圖＋自動檢查
python3 tools/video.py stories/DIR                             # 影片版 slide
python3 tools/package.py stories/DIR                           # 發文資料夾
```

需要：Python 3（Playwright、Pillow、NumPy）、ffmpeg、poppler（`pdftoppm`）、gh。

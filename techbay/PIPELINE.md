# techbay 每日報導流程

從找新聞到可以發文，一次做完一篇。每天早上由排程任務自動執行，也可以在對話中說「做今天的稿」或「做 ＿＿ 這則」手動觸發。

根目錄：`/Users/andersonchen/anderson/techbay`（以下路徑都相對於此）。所有指令都從根目錄執行。

**開始前一定要讀**：`guides/editorial.md`、`guides/design.md`、`log.md`。

---

## 0. 準備（1 分鐘）

- 確認日期和時區：`date`。這台 Mac 在美國太平洋時間，讀者在台灣（+15 小時），文章日期用**台灣日期**。
- 讀 `log.md` 最近 14 天，避免重複。
- 如果使用者已經點名題目，跳到第 2 步。

## 1. 選題（≤ 20 分鐘）

掃這些來源找 48 小時內的新聞，列出 8–15 個候選：

- 聚合：techmeme.com、news.ycombinator.com（首頁）、Product Hunt 當日排行
- 媒體：TechCrunch、The Verge、Scientific American（科學／AI 研究）、9to5Mac、Bloomberg Technology
- 官方：OpenAI、Anthropic、Google（blog.google、research.google、deepmind.google）、Apple Newsroom、NVIDIA、Meta AI、Microsoft
- 台灣角度參考（確認台灣媒體做到什麼程度、我們能多給什麼）：數位時代、iThome、科技新報

用 `guides/editorial.md` 的五項選題標準評分，選 1 篇主題，再列 2 個備選。

建立報導資料夾，把候選名單寫進 `candidates.md`（每個候選一行：標題、來源連結、一句角度、為什麼選或不選）：

```bash
python3 tools/new_story.py SLUG --tag "TAG ON SLIDES" --title "工作標題"
```

## 2. 研究（≤ 40 分鐘）

**一手來源先抓：**

```bash
python3 tools/fetch_site.py 官網網址 產品頁網址 --out stories/DIR/assets/official
```

會存下所有圖片和影片、每頁文字（`_text-*.txt`，規格和 FAQ 都在裡面）、官方社群連結（`_links.txt`）和總覽圖（`_sheet.jpg`，用 Read 打開看）。

- **發表影片通常在官方 X**：從 `_links.txt` 找帳號，用 WebSearch 找發表貼文，然後：
  ```bash
  python3 tools/fetch_x.py https://x.com/USER/status/ID --out stories/DIR/assets/video
  ```
- **核對網友說法或回覆**：`python3 tools/fetch_x.py URL --text-only`（會一起印出被回覆的原文）。
- **GitHub 上的東西**：用 `gh api repos/OWNER/REPO/...` 讀 README 和檔案，自己統計數字，不要相信二手報導的數字。
- **頁面被 Cloudflare 擋（"Just a moment…"）**：改用內建瀏覽器正常開啟（`mcp__Claude_Browser__navigate` ＋ `get_page_text`）。**不要嘗試繞過機器人驗證。**
- **互動式規格頁（分頁、手風琴選單）**：在內建瀏覽器裡點開再讀文字。
- **影片只在 YouTube**：目前沒有安裝 yt-dlp，改用官網和 X 的素材，並在最後的摘要裡說明。

邊查邊填 `facts.md`：每一條事實都要有來源和等級，刻意不用的說法也要記錄。

## 3. 素材（≤ 20 分鐘）

- 影片：`python3 tools/frames.py 影片檔 --every 2` → 用 Read 看 `_frames-sheet.jpg` → `--at 秒數 …` 抓原尺寸影格 → 影片裡的 UI 用 `--crop` 截出來。
- 沒有產品照的題目：用一手文件（論文、截圖、程式碼）當視覺，加一張自己畫的 SVG 圖解（見 `guides/design.md`）。
- 原始大檔案（PDF、整包下載）放在 `stories/DIR/research/`，已加入 `.gitignore`。

## 4. 寫稿（≤ 40 分鐘）

依 `guides/editorial.md` 寫 `article.md` 和 `social.md`。寫完做一輪「降溫檢查」。

## 5. 做 slides（≤ 40 分鐘）

1. 編輯 `stories/DIR/slides.html`：從版型目錄留下需要的 8–10 張，填入內容，刪掉其他的。
2. 渲染並檢查：
   ```bash
   python3 tools/render.py stories/DIR
   ```
   修掉所有 ERROR 和 warn。
3. **用 Read 打開 `stories/DIR/out/overview.jpg` 親眼看**，有疑慮的那幾張放大看（用 PIL 把單張縮成 810×1012）。依 `guides/design.md` 的品質檢查修改，最多 3 輪。
4. 有官方影片時，做 1–2 支影片版 slide：編輯 `video-frames.html` 和 `video.json`，然後執行 `python3 tools/video.py stories/DIR`。沒有影片就刪掉這兩個檔案。

## 6. 打包與回報

```bash
python3 tools/package.py stories/DIR
```

在 `log.md` 最上面加一列（狀態填 `drafted`）。

最後回報給使用者，用繁體中文、簡短：

- 今天做了哪一則、為什麼選它（一句）、2 個備選題目
- 用 SendUserFile 附上 `out/overview.jpg`（display: render）
- 發文資料夾路徑 `stories/DIR/out/post/`，以及 IG 文案（code block，方便直接複製）
- 任何不確定、沒查到或刻意不寫的事
- 如果可以用 PushNotification，傳一則：「今天的稿好了：＿＿」

---

## 永遠不做

- 不發文、不登入社群帳號。發文由使用者自己決定。
- 不用 AI 生成的圖片。
- 不捏造引言、數字或來源。
- 不繞過機器人驗證或付費牆。
- 沒有任何題目符合選題標準時：照樣交出候選名單，說明原因，並挑最接近標準的一則做成**文字為主**的版本（多用 `l-list`、`l-price`、`l-questions`、`l-voices`），在回報裡講清楚。

# Contributors / 貢獻者名單

## Project Maintainer / 專案作者與維護者

- **Peter Tsai ([`@tsai82118`](https://github.com/tsai82118))**
  - 專案發起人與維護者；定義純被動防封號架構、三級原圖降級策略、Live Photo 與轉發原博歸屬、已下載標記與帳號時間戳記憶、檔名規範、使用者體驗需求與跨瀏覽器實機驗證。
  - Project originator and maintainer; defined the passive-first anti-risk architecture, three-tier original image fallback strategy, Live Photo and repost attribution rules, downloaded-post markers and account timestamp history, filename conventions, UX requirements, and cross-browser real-world testing.

## AI Co-Authors & Engineering Assistants / AI 共同開發者

- **Gemini (Google)**
  - 協助完成初期純被動 API 旁聽架構、多清晰度 HDR/HEVC 影片選軌、原圖與 Live Photo 解析引擎、相簿燈箱自動彈出關聯、已下載紀錄與本機帳號狀態時間戳記憶，以及 100% Trusted Types 安全懸浮面板設計。
  - Assisted with the initial passive API sniffing architecture, multi-tier HDR/HEVC video track selection, original photo and Live Photo extraction engine, album lightbox auto-popup correlation, downloaded-post tracking, timestamped local account history, and Trusted Types-safe floating panel UI.

- **Antigravity (Google DeepMind)**
  - 實測分析微博燈箱「原图」按鈕行為與 `sinaimg.cn` 403 防盜鏈機制，定位 Firefox `GM_openInTab(blob:)` 失敗根因並實作同源 `#wb_media_viewer=` 背景檢視分頁架構（支援 1:1 縮放、`Ctrl+S` 原檔名另存與降級重載）；重構批次下載引擎加入逐項失敗標籤追蹤與「僅重試失敗項目／僅在新背景頁面開啟失敗項目」雙按鈕；設計並實作常駐式下載狀態列、自適應容量單位（B/KB/MB/GB）、滑動視窗速度推算與 CDN 慢速等待計時，以及雙語說明、開源致謝整合、倉庫治理文件與發佈前自動化／隱私驗證。
  - Investigated Weibo lightbox "original image" button behavior and `sinaimg.cn` 403 hotlink enforcement, diagnosed the Firefox `GM_openInTab(blob:)` failure, and implemented the same-origin `#wb_media_viewer=` background viewer architecture (with 1:1 zoom toggle, `Ctrl+S` filename-preserved saving, and cache-busted reload); refactored batch download orchestration with per-item failure labels and selective retry / selective background-open actions; built the persistent download status bar with adaptive byte units (B/KB/MB/GB), sliding-window speed estimation, and CDN stall waiting timer; and assembled bilingual release documentation, open-source acknowledgments, governance templates, and pre-publish automated/privacy verification.

- **OpenCode / Meta Muse Ember 1.1**
  - 負責依據 `AGENTS.md` 進行發佈前最終檢核、Git 倉庫初始化與遠端推送搬運作業。
  - Handles final pre-publish verification against `AGENTS.md`, local Git repository initialization, and remote push workflows.

> **Attribution Note:** AI-assisted commits in this repository may include the following trailers for transparent attribution and GitHub UI recognition (use only trailers matching the tools that actually contributed to a given commit):
> - `Co-authored-by: gemini-code-assist[bot] <176961590+gemini-code-assist[bot]@users.noreply.github.com>`
> - `Co-authored-by: gemini-cli[bot] <218312386+gemini-cli[bot]@users.noreply.github.com>`
> - `Co-authored-by: Antigravity (Google DeepMind) <noreply@google.com>`
> - `Co-authored-by: opencode-agent[bot] <219766164+opencode-agent[bot]@users.noreply.github.com>`
> - `Co-authored-by: Meta Muse Ember 1.1 <noreply@meta.ai>`

## Acknowledgments & References / 致謝與參考專案

本 UserScript 以零 `innerHTML`、純被動優先架構從頭編寫；其微博媒體相容性與下載穩定度受惠於以下採用 MIT License 的開源專案之技術研究與設計實踐：

This userscript is built from scratch around a passive-first, zero-`innerHTML` architecture. Its Weibo media compatibility and download reliability benefited from edge-case findings and conventions documented in the following MIT-licensed open-source projects:

- **[Download-Weibo-Images-Videos](https://github.com/owendswang/Download-Weibo-Images-Videos)** by **OWENDSWANG** (MIT License)
  - Real-world trade-offs of `/oslarge/` watermark removal vs. original image quality, `Referer` + `Origin` headers for V+ resources, `h5_url` (`fid`) extraction for `/tv/api/component`, double URL-decoding for Live Photo `.mov` links, video cover URL (`big_pic_info`), and local downloaded-post tracking.
- **[weibo-image-downloader](https://github.com/gbandszxc/weibo-image-downloader)** by **gbandszxc** (MIT License)
  - Additional Weibo video fallback fields (`inch_5_5_mp4_hd` / `inch_5_mp4_hd` / `inch_4_mp4_hd`), non-content/avatar image filtering rules, DOM post timestamp fallback parsing, and `GM_download` rejection handling.
- **[微博视频嗅探下载（修复版）](https://greasyfork.org/zh-TW/scripts/610407)** by **Mr.Po** (MIT License)
  - Top-window iframe guard (`window.top !== window.self`), passive `<video>` / inline `<script>` fallback sniffing ideas, `playInfo` / `urls[]` / `label=mp4_` compatibility, and `conflictAction: 'uniquify'` for `GM_download`.
- **[weibo-backup](https://github.com/AThunderBird-code/weibo-backup)** by **AThunderBird-code** (MIT License)
  - `woriginal` image tier and `hls_url` / `stream_url_hls` fields, HTTP `418` anti-bot status handling, and multi-format Weibo timestamp parsing (RFC 2822 & mobile relative times).
- **[Weibo Saver](https://github.com/teddy4556/weibo-saver)** by **teddy4556** (MIT License)
  - `@noframes` metadata isolation, `GM_xmlhttpRequest` hard-timeout guard against stalled large blobs, monotonic `download_timestamp` retry for CDN 0-byte negative cache, extended Blob URL / anchor retention for large video saves, `video_sources` / `download_url` / object-form `video.url` fallbacks, and high-contrast Weibo-orange collapsed handle visibility.

[繁體中文](https://github.com/tsai82118/wb-passive-helper/blob/main/README.md) | [English](https://github.com/tsai82118/wb-passive-helper/blob/main/README.en.md)

# Weibo Passive Media Helper (`wb-passive-helper`)

A **100% local, passive-by-default, zero-telemetry** Weibo video, original/long photo, and Live Photo helper UserScript.

Designed to avoid account risk from handing your main Weibo cookies to external scrapers, while solving Sina CDN hotlink protection (`403 Forbidden`), double-encoded Live Photo `.mov` URLs, and album lightbox archiving. By default it makes **zero extra API requests**—passively reading page data already loaded by your browser—and supports one-click browser saves, same-origin background photo viewing, or copying clean links for unauthenticated external tools (`yt-dlp` / `gallery-dl`).

---

## One-Click Install

Recommended with **[Tampermonkey](https://www.tampermonkey.net/)** or the open-source MIT userscript manager **[Violentmonkey](https://github.com/violentmonkey/violentmonkey)** (with `GM_xmlhttpRequest`, `GM_download`, and `GM_openInTab` enabled):

👉 **[Install Latest (`wb-passive-helper.user.js`)](https://raw.githubusercontent.com/tsai82118/wb-passive-helper/main/wb-passive-helper.user.js)**

> Single plain-text `.user.js` file with zero compiled binaries or external build dependencies—easy to audit line by line before installing.

---

## Requirements

- **Browser**: Firefox / Chrome / Edge with Tampermonkey or Violentmonkey installed.
- **FFmpeg** (only needed for rare live-replay HLS `.m3u8` streams; standard MP4 videos and Live Photos save directly in-browser): ensure `ffmpeg` is on your system `PATH`. On Windows via WinGet:
  ```powershell
  winget install yt-dlp.FFmpeg
  ```
- **yt-dlp / gallery-dl** (optional, for public posts): use **without login / without cookies** alongside **`🔗 複製網址`**.
- **Shell Compatibility**: Generated FFmpeg fallback commands output to `"$env:USERPROFILE\Downloads"` by default and work in both **Windows PowerShell 5.1** and **PowerShell 7**.

---

## Features

- **Zero Extra API Requests by Default (Passive)**: Scans inline `<script>` SSR payloads, passively listens to Weibo's own `/ajax/`, `/tv/api/component`, `/statuses/show`, `/api/container/getIndex`, and `/wblive/room/show_pc_live` responses, and falls back to `<video>` DOM metadata—never issuing unsolicited API calls.
- **HD / 4K / HDR / HEVC Video Selection**: Parses `playback_list`, `mp4_2160p_mp4`, `hevc_mp4_*`, `inch_*_mp4_hd`, and `video_sources`, ranking tracks by resolution tier, HDR (Dolby Vision / HLG / HDR10 / HDR), pixel count, FPS, and bitrate, with manual **`🎛️ 畫質`** selection and per-slide indexing for mixed posts.
- **Original Photos, Watermark Removal & Live Photos**:
  - Cycles between `largest` (lossless original priority), `oslarge` (watermark-free with automatic fallback), and `ajax/common/download` (official download endpoint).
  - Detects long photos, GIFs, Live Photo `.mov`/`.mp4` streams (including `video_hd` and signed `URLSearchParams` unwrapping), and repost attribution (preferring the original author, shortcode, and creation date).
- **Same-Origin Background Image Viewer (Firefox & Chrome 403 Bypass)**:
  - **`🖼️ 背景開原圖`** opens same-origin `#wb_media_viewer=` bridge tabs instead of passing `blob:` URLs directly to `GM_openInTab` (avoiding Firefox `tabs.create` `Illegal URL` rejections).
  - Each background tab halts Weibo's SPA at `document-start`, fetches the original media with `Referer: https://weibo.com/` and `Origin: https://weibo.com`, validates image magic bytes, and renders locally with **fit ↔ 1:1 zoom toggle**, **`Ctrl+S` filename-preserved saving**, **cache-busted reload**, and direct fallback links.
- **Persistent Download Status Bar & Selective Failure Recovery**:
  - Stays visible during active transfers and after completion (dismissible via `✕` or automatically cleared when navigating to another post), showing a **progress bar**, **adaptive byte units** (`250/500 KB` vs. `0.5/1.5 MB`), **sliding-window transfer speed**, **CDN stall timer**, and final transfer summary (total size, elapsed time, average speed).
  - Reports exact failed item labels (e.g., `p11`, `p2 Live`, `影片p1`) with **`🔄 僅重試失敗項目`** (appending `download_timestamp` to bust negative CDN cache) and **`🖼️ 僅在新背景頁面開啟失敗項目`** action buttons.
- **Passive Feed-Waterfall Detection (No Enlarging Needed)**:
  - On home, profile, or group/search pages, hover over or scroll to a feed card containing photos/videos to target that post without opening the lightbox or detail page. Cached passive API originals and multi-quality video tracks take priority; a pure-DOM fallback (photos, Live Photos, direct video URLs) is used only on a cache miss, and text-only cards are filtered out.
  - In-feed player `<video>` elements provide a video fallback (Live Photo hover previews are isolated and never pollute the regular video cache); **`🔗 複製網址`** on the waterfall copies the targeted card's clean post URL.
- **Album Lightbox Auto-Popup, Downloaded Badges & Local Memory**:
  - Automatically surfaces the floating panel when opening an album/feed lightbox (correlating `pid -> mid` from `/ajax/profile/getImageWall`) and collapses on close.
  - Includes local downloaded post tracking (up to `3000` records), account external-success timestamp history, JSON export/merge import, optional right-click/drag unlock, and a 100% `document.createElement` + `textContent` Trusted Types-safe UI.
- **Optional Manual Button (`⚠️ 查API`)**: Strictly opt-in; protected by per-post/per-OID deduplication, a 5-second cooldown, and an automatic circuit breaker on HTTP `401/403/414/418/429`, login/challenge redirects, or restriction JSON signals.

---

## Button Reference

| Button | Description |
| :--- | :--- |
| **`⬇ 另存影片`** | Shown only for directly browser-downloadable video tracks (placed after "Save all photos" in the photo row); downloads the highest-quality single-file MP4 directly in-browser. |
| **`複製FFmpeg指令`** | Shown only when an HLS `.m3u8` stream is detected (placed after `👤 作者空間`); copies a PowerShell FFmpeg download command as a fallback. |
| **`🎛️ 畫質`** | Manually chooses among multiple resolutions or codecs (`4K`, `1080p HEVC`, `HDR`, etc.). |
| **`🔗 複製網址`** | Copies a tracking-free clean Weibo URL for unauthenticated `yt-dlp` / `gallery-dl`; on the feed waterfall it targets the hovered/focused card. |
| **`👤 作者空間`** | One-click copies the creator's clean profile URL `https://weibo.com/u/<uid>`; repost cards prefer the original author, and it also works on profile pages with text-only posts. |
| **`✓ 外部OK`** | *Optional*: Records a timestamp marking unauthenticated external-tool success for the current creator. |
| **`📋 格式`** | Copies a complete diagnostic report of video streams, covers, original image URLs, and Live Photo links to clipboard. |
| **`⚠️ 查API`** | *Advanced / Manual*: Single status or high-res TV API lookup with 5-second cooldown and automatic circuit breaker. |
| **`🖼️ 背景開原圖`** | Shown when photos exist; opens same-origin background viewer tabs bypassing `403` hotlink protection. |
| **`💾 另存全部照片`** | Shown when photos exist; batch-saves all original photos (highlighted `⭐` when 5+ photos are detected). |
| **`🎞️ 另存 Live`** | Shown when Live Photos exist; batch-saves all `.mov` / `.mp4` Live Photo clips. |
| **`📦 全部另存`** | Shown when 2+ media kinds exist; sequentially downloads photos, Live Photos, and videos with per-item failure recovery. |

---

## Filename Convention & Configuration

All media share a unified date-stamped filename pattern (reposted media automatically use the original post's author, date, and shortcode):

```text
Single item : Weibo_author_20261214_SHORTCODE.jpg / .mp4
Multi/Mixed : Weibo_author_20261214_SHORTCODE_p1.jpg / _p2.mp4
Live Photo  : Weibo_author_20261214_SHORTCODE_p1_live.mov
```

- Filenames are sanitized and capped at `160` characters (`MAX_FILENAME_LEN`).

Editable constants at the top of the script:

```javascript
const OUT_DIR = '$env:USERPROFILE\\Downloads'; // Used only for rare live-replay HLS (.m3u8) FFmpeg fallback commands
const MEDIA_SAVE_AS_DIALOG = false;            // false = save directly to Downloads; true = prompt per file
const PHOTO_RECOMMEND_THRESHOLD = 5;           // Photo count threshold to highlight batch save
const MAX_FILENAME_LEN = 160;                  // Max filename length
const MAX_DOWNLOADED_RECORDS = 3000;           // Max local downloaded-post markers (oldest evicted)
```

---

## Permissions & Privacy Transparency

This script has **no developer backend, no analytics, and no telemetry**. All saved history, preferences, and UI coordinates stay strictly inside your local userscript manager storage:

- `GM_getValue` / `GM_setValue`: Stores local account timestamps, downloaded badges, photo mode preference, right-click unlock toggle, and floating panel coordinates.
- `GM_setClipboard`: Copies clean URLs, diagnostic reports, FFmpeg commands, and JSON backups.
- `GM_registerMenuCommand`: Adds quick actions to the userscript manager menu.
- `GM_openInTab`: Opens same-origin `#wb_media_viewer=` background viewer tabs for original photos and failed items.
- `GM_download` / `GM_xmlhttpRequest` + `@connect` whitelist (`weibo.com`, `*.weibo.com`, `m.weibo.cn`, `sinaimg.cn`, `*.sinaimg.cn`, `weibocdn.com`, `*.weibocdn.com`, `sina.cn`, `*.sina.cn`, `miaopai.com`, `*.miaopai.com`): Strictly restricted to official Weibo and Sina media CDNs—never contacts third-party domains.
- `unsafeWindow`: Passively listens to Weibo's own `fetch` / `XMLHttpRequest` responses (and isolates background viewer tabs from SPA requests).

---

## Risk Notice & Disclaimer

- This is an independent third-party open-source project unaffiliated with Weibo or Sina Corporation; passive extraction does not constitute platform authorization or guarantee compliance with all platform terms.
- This tool grants no copyright or license in third-party media. Users are solely responsible for ensuring lawful rights and compliance (personal backup or research purposes do not automatically make every use lawful).
- No guarantee is made against account challenges, restrictions, or suspension—especially when manually triggering **`⚠️ 查API`**, which issues an additional same-origin API request. Always redact sensitive details before sharing `📋 格式` reports or exported JSON files.
- Please read the complete legal notice, user responsibilities, and limitation of liability in **[LEGAL_NOTICE.md](https://github.com/tsai82118/wb-passive-helper/blob/main/LEGAL_NOTICE.md)**.

---

## Contributors

See [CONTRIBUTORS.md](https://github.com/tsai82118/wb-passive-helper/blob/main/CONTRIBUTORS.md) for detailed roles:

- **[@tsai82118](https://github.com/tsai82118)** — Project author, architecture design, real-world testing, bug reporting, and maintenance.
- **Google Gemini** — Initial passive-first architecture, media/Live Photo extraction engine, lightbox auto-popup, and local timestamp memory implementation.
- **Antigravity (Google DeepMind)** — Diagnosed Firefox `GM_openInTab(blob:)` failures via browser inspection, implemented the same-origin `#wb_media_viewer=` background viewer architecture, added per-item failure reporting with selective retry & selective background open, built the persistent download status bar with adaptive byte units and sliding-window speed estimation, and prepared the GitHub release documentation & pre-flight audit.
- **OpenCode / Meta Muse Ember 1.1** — Repository initialization and Git push orchestration.

## Acknowledgments & References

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

---

## License

Licensed under the [MIT License](https://github.com/tsai82118/wb-passive-helper/blob/main/LICENSE).

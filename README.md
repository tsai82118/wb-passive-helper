[繁體中文](https://github.com/tsai82118/wb-passive-helper/blob/main/README.md) | [English](https://github.com/tsai82118/wb-passive-helper/blob/main/README.en.md)

# Weibo Passive Media Helper (`wb-passive-helper`)

一個**純本機、預設純被動讀取、零第三方伺服器外連**的微博影音／原圖／長圖／Live Photo 下載輔助 UserScript。

設計初衷是避免把微博主帳號 Cookie 直接交給外部工具時觸發風控，同時解決微博圖床防盜鏈（`403 Forbidden`）、Live Photo `.mov` 雙層解碼與相簿大圖難保存等痛點——預設不發出額外 API 請求，僅在瀏覽器內被動旁聽頁面自身載入的資料，並支援直接由瀏覽器一鍵另存原檔、透過同源背景檢視分頁開啟原圖，或複製乾淨連結交給未登入的外部工具（`yt-dlp` / `gallery-dl`）。

---

## 一鍵安裝

建議搭配開源腳本管理器 **[Tampermonkey](https://www.tampermonkey.net/)** 或 **[Violentmonkey（暴力猴）](https://github.com/violentmonkey/violentmonkey)** 使用（需支援 `GM_xmlhttpRequest`、`GM_download` 與 `GM_openInTab`）：

👉 **[點此一鍵安裝最新版本 (`wb-passive-helper.user.js`)](https://raw.githubusercontent.com/tsai82118/wb-passive-helper/main/wb-passive-helper.user.js)**

> 單一純文字 `.user.js` 檔案、無任何二進位執行檔或外部編譯依賴，安裝前可直接逐行檢視原始碼。

---

## 環境需求

- **瀏覽器**：Firefox / Chrome / Edge（已安裝 Tampermonkey 或 Violentmonkey）。
- **FFmpeg**（僅少數直播回放 HLS `.m3u8` 串流需要，一般 MP4 單檔影片與 Live Photo 直接由瀏覽器另存）：需將 `ffmpeg` 加入系統 `PATH`。Windows 可用 WinGet 安裝：
  ```powershell
  winget install yt-dlp.FFmpeg
  ```
- **yt-dlp / gallery-dl**（公開貼文可選搭配）：於**未登入狀態**搭配 `🔗 複製網址` 使用，不需匯出微博 Cookie。
- **Shell 相容性**：產生的 FFmpeg 指令預設輸出至 `"$env:USERPROFILE\Downloads"`，同時相容 **Windows PowerShell 5.1** 與 **PowerShell 7**。

---

## 核心功能

- **預設零額外 API 請求（純被動）**：僅掃描頁面內嵌 `<script>` SSR 資料、被動旁聽瀏覽器自身的 `/ajax/`、`/tv/api/component`、`/statuses/show`、`/api/container/getIndex`、`/wblive/room/show_pc_live` 回應，並以 `<video>` DOM 作為最後備援；絕不私自呼叫未經點擊的 API。
- **最高畫質影片偵測（4K / 2K / HDR / HEVC / H.264）**：完整解析 `playback_list`、`mp4_2160p_mp4`、`hevc_mp4_*`、`inch_*_mp4_hd`、`video_sources` 等欄位，依清晰度 → HDR（DV / HLG / HDR10 / HDR）→ 像素 → FPS → 碼率自動排序，並支援 `🎛️ 畫質` 手動選軌與混排影片多格獨立標號。
- **原圖三級策略與多格式相容**：
  - 支援 `largest`（API 最大原圖優先）→ `oslarge`（去浮水印）→ `ajax/common/download`（官方原圖端點）三段降級切換。
  - 支援長圖識別、GIF 提取、Live Photo `.mov`/`.mp4`（含 `video_hd` 與雙層 `URLSearchParams` 簽名解包）及轉發原博歸屬（檔名自動採原博作者、原博短碼與原博發文日期）。
- **同源背景原圖檢視器（Firefox / Chrome 通用繞過 403）**：
  - **`🖼️ 背景開原圖`** 以目前頁面同源網址搭配 `#wb_media_viewer=` 開啟背景檢視分頁（而非直接將 `blob:` 傳給 `GM_openInTab`，避開 Firefox `tabs.create` 的 `Illegal URL` 限制）。
  - 檢視分頁於 `document-start` 立即停止原生 SPA 載入，在分頁內附帶 `Referer: https://weibo.com/` 與 `Origin: https://weibo.com` 取得原圖並驗證檔頭後渲染，提供 **1:1 原像素 / 視窗適應切換**、**`Ctrl+S` 原檔名另存**、**強制破快取重載**與錯誤直連候補。
- **精細下載狀態列與失敗選擇性補救**：
  - 下載過程與完成後維持常駐狀態列（可按 `✕` 關閉，或切換到其他貼文時自動清除），即時顯示**進度條**、**隨檔案大小自適應的容量單位**（如 `250/500 KB` 或 `0.5/1.5 MB`）、**滑動視窗下載速度推算**、**CDN 慢速等待計時**與完成後的總容量／耗時／均速摘要。
  - 批次下載部分失敗時精確列出失敗項目（如 `p11`、`p2 Live`、`影片p1`），並提供 **`🔄 僅重試失敗項目`**（附帶 `download_timestamp` 破除負快取）與 **`🖼️ 僅在新背景頁面開啟失敗項目`** 雙按鈕。
- **動態瀑布牆免放大被動偵測**：
  - 在首頁、個人主頁或分組／搜尋頁，將滑鼠懸停或捲動至含圖片／影片的動態卡片，即可自動定位該篇並顯示下載面板，無需點開大圖或進入單篇詳情頁；優先使用被動快取的完整 API 原圖與多畫質影片軌，快取未命中時才以純 DOM 備援擷取圖片、Live Photo 與影片直連，純文字卡片會被過濾。
  - 瀑布牆內的播放器 `<video>` 可作為影片兜底（Live Photo 預覽影片會自動隔離，不會混入一般影片快取）；`🔗 複製網址` 在瀑布牆也會複製該卡片的乾淨貼文連結。
- **相簿燈箱自動彈出、已下載標記與本機記憶**：
  - 在個人主頁、相簿牆或搜尋頁點開大圖燈箱時自動將懸浮面板彈出前景（並關聯 `/ajax/profile/getImageWall` 的 `pid -> mid`），關閉後自動收合。
  - 支援已下載徽章記憶（上限 `3000` 篇）、帳號外部成功時間戳學習、JSON 匯出／合併匯入、右鍵與拖曳限制解鎖，以及 100% 透過 `document.createElement` + `textContent` 建構的 Trusted Types CSP 安全介面。
- **可選進階按鈕（`⚠️ 查API`）**：100% 需手動點擊觸發；內建單篇／單 OID 去重、5 秒冷卻保護，以及遇 HTTP `401/403/414/418/429`、登入／驗證重導向或風控 JSON 時立即**自動熔斷停用**。

---

## 按鈕速查表

| 按鈕 | 功能說明 |
| :--- | :--- |
| **`⬇ 另存影片`** | 僅於可直接由瀏覽器下載的影片軌顯示（排於照片列「另存全部照片」之後）；直接下載最高畫質單檔 MP4 影片。 |
| **`複製FFmpeg指令`** | 僅於偵測到 HLS `.m3u8` 串流時顯示（置於 `👤 作者空間` 之後）；複製 PowerShell FFmpeg 下載指令作為備援。 |
| **`🎛️ 畫質`** | 手動選擇多清晰度或多編碼軌道（如 `4K`、`1080p HEVC`、`HDR`）。 |
| **`🔗 複製網址`** | 複製去除追蹤參數的乾淨微博網址，供未登入的 `yt-dlp` / `gallery-dl` 使用；在動態瀑布牆會複製當前懸停／焦點卡片的貼文網址。 |
| **`👤 作者空間`** | 一鍵複製博主乾淨主頁網址 `https://weibo.com/u/<uid>`；轉發卡片優先歸屬原博作者，在個人主頁（即使純文字貼文）也可直接使用。 |
| **`✓ 外部OK`** | *可選*：外部工具未登入下載成功後點一下，記錄此博主成功時間戳。 |
| **`📋 格式`** | 複製所有偵測到的影片流、封面原圖、原圖直連與 Live Photo 清單報告至剪貼簿。 |
| **`⚠️ 查API`** | *進階手動*：單次補查貼文 API 或影片高畫質 TV 介面（5 秒冷卻＋異常自動熔斷）。 |
| **`🖼️ 背景開原圖`** | 僅於含圖片貼文顯示；於背景依序開啟同源原圖檢視分頁（繞過 403 防盜鏈）。 |
| **`💾 另存全部照片`** | 僅於含圖片貼文顯示；批次另存所有原圖（含長圖／GIF；達 5 張以上亮綠燈變為 `⭐` 推薦）。 |
| **`🎞️ 另存 Live`** | 僅於含 Live Photo 時顯示；批次另存所有動態短片（`.mov` / `.mp4`）。 |
| **`📦 全部另存`** | 同時含兩類以上媒體（圖＋Live＋影片）時顯示；依序下載本篇全部媒體並追蹤失敗項目。 |

---

## 檔名規則與頂部設定

所有媒體統一採用含發文日期的歸檔檔名（轉發貼文自動優先使用原博作者、原博發文日期與原博短碼）：

```text
單張／單片：Weibo_作者名稱_20261214_SHORTCODE.jpg / .mp4
多圖／混排：Weibo_作者名稱_20261214_SHORTCODE_p1.jpg / _p2.mp4
Live 短片 ：Weibo_作者名稱_20261214_SHORTCODE_p1_live.mov
```

- 總檔名長度上限為 `160` 字元，過長時自動截短作者名稱並清理不合法字元。

可在腳本頂部直接調整以下常數：

```javascript
const OUT_DIR = '$env:USERPROFILE\\Downloads'; // 僅少數直播回放 HLS (.m3u8) 產生 FFmpeg 兜底指令時使用
const MEDIA_SAVE_AS_DIALOG = false;            // false = 直接存預設下載夾；true = 每個檔案彈出「另存新檔」對話框
const PHOTO_RECOMMEND_THRESHOLD = 5;           // 達 5 張以上亮綠燈推薦批次另存
const MAX_FILENAME_LEN = 160;                  // 檔名安全上限
const MAX_DOWNLOADED_RECORDS = 3000;           // 已下載標記上限（自動淘汰最舊）
```

---

## 權限與隱私透明說明

本腳本**沒有任何開發者伺服器、遙測統計或雲端上傳行為**，所有記憶名單與視窗位置皆僅儲存在你本機的腳本管理器空間：

- `GM_getValue` / `GM_setValue`：儲存本機帳號狀態時間戳、已下載紀錄、原圖策略偏好、右鍵解鎖開關與懸浮列座標。
- `GM_setClipboard`：複製乾淨網址、格式報告、FFmpeg 指令與匯出 JSON。
- `GM_registerMenuCommand`：註冊擴充圖示右鍵／下拉選單項目。
- `GM_openInTab`：以同源 `#wb_media_viewer=` 背景分頁開啟原圖／失敗項目。
- `GM_download` / `GM_xmlhttpRequest`＋`@connect` 白名單（`weibo.com`、`*.weibo.com`、`m.weibo.cn`、`sinaimg.cn`、`*.sinaimg.cn`、`weibocdn.com`、`*.weibocdn.com`、`sina.cn`、`*.sina.cn`、`miaopai.com`、`*.miaopai.com`）：僅用於向微博與新浪官方媒體 CDN 讀取圖影或手動補查同網域 API，絕不連線至任何第三方網域。
- `unsafeWindow`：純被動旁聽頁面自身的 `fetch` / `XMLHttpRequest` API 回應（並在背景檢視分頁隔離 SPA 請求）。

---

## 風險提示與免責聲明

- 本專案為獨立第三方開源工具，與新浪微博（Weibo / Sina Corp.）無任何隸屬或授權關係；被動讀取架構亦不代表已取得平台授權或必然符合所有服務條款。
- 本工具不授予任何第三方媒體之著作權或利用權限，使用者應自行確認所有下載與利用行為均符合適用法律及平台規範（個人備份或研究用途本身不當然代表所有行為均屬合法）。
- 本專案不保證帳號免於風控、限制或停權（特別是手動點擊 **`⚠️ 查API`** 會發出額外同網域請求）；分享 `📋 格式` 報告或匯出 JSON 前請務必移除個人與敏感資訊。
- 完整法律聲明、使用責任與責任限制條款請詳閱 **[LEGAL_NOTICE.md](https://github.com/tsai82118/wb-passive-helper/blob/main/LEGAL_NOTICE.md)**。

---

## 貢獻者與致謝（Contributors & Acknowledgments）

詳細貢獻分工請參閱 [CONTRIBUTORS.md](https://github.com/tsai82118/wb-passive-helper/blob/main/CONTRIBUTORS.md)：

- **[@tsai82118](https://github.com/tsai82118)** — 專案作者、架構設計、實機除錯、需求提案與長期維護。
- **Google Gemini** — 初期純被動架構、影音／原圖／Live Photo 解析引擎、燈箱自動彈出與時間戳記憶實作協助。
- **Antigravity (Google DeepMind)** — 實測定位 Firefox 背景開啟 `blob:` 失敗根因並實作同源 `#wb_media_viewer=` 背景檢視分頁架構、批次失敗逐項標註與選擇性重試／背景開啟功能、自適應單位與滑動視窗速度推算之常駐下載狀態列，以及發佈前文件與安全合規檢核。
- **OpenCode / Meta Muse Ember 1.1** — 倉庫初始化與 Git 搬運推送協作。

### 致謝與參考專案（Acknowledgments & References）

本 UserScript 以零 `innerHTML`、純被動優先架構從頭編寫；針對微博媒體相容性與下載穩定度的邊界處理，受惠於以下採用 MIT License 的開源專案之技術研究與設計經驗：

- **[Download-Weibo-Images-Videos](https://github.com/owendswang/Download-Weibo-Images-Videos)** by **OWENDSWANG** (MIT License)
  - `/oslarge/` 去浮水印與原圖畫質權衡、V+ 資源的 `Referer` + `Origin` 標頭、`/tv/api/component` 的 `h5_url`（`fid`）擷取、Live Photo `.mov` 連結雙重 URL 解碼、影片封面原圖（`big_pic_info`）與本機已下載貼文追蹤機制。
- **[weibo-image-downloader](https://github.com/gbandszxc/weibo-image-downloader)** by **gbandszxc** (MIT License)
  - 額外微博影片備援欄位（`inch_5_5_mp4_hd` / `inch_5_mp4_hd` / `inch_4_mp4_hd`）、非內容／頭像圖片過濾規則、DOM 發文時間備援解析與 `GM_download` 拒收處理。
- **[微博视频嗅探下载（修复版）](https://greasyfork.org/zh-TW/scripts/610407)** by **Mr.Po** (MIT License)
  - 頂層視窗 iframe 隔離守衛（`window.top !== window.self`）、被動 `<video>` / 內嵌 `<script>` 備援嗅探思路、`playInfo` / `urls[]` / `label=mp4_` 相容性，以及 `GM_download` 的 `conflictAction: 'uniquify'` 處理。
- **[weibo-backup](https://github.com/AThunderBird-code/weibo-backup)** by **AThunderBird-code** (MIT License)
  - `woriginal` 圖片層級與 `hls_url` / `stream_url_hls` 欄位、HTTP `418` 反爬狀態處理，以及多格式微博時間戳解析（RFC 2822 與行動版相對時間）。
- **[Weibo Saver](https://github.com/teddy4556/weibo-saver)** by **teddy4556** (MIT License)
  - `@noframes` 隔離宣告、`GM_xmlhttpRequest` 大型 Blob 停滯硬超時防護、針對 CDN 0-byte 負快取的單調 `download_timestamp` 重試、大型影片儲存延長 Blob URL 與 `<a>` 節點留存、`video_sources` / `download_url` / 物件型 `video.url` 備援，以及高對比微博橘色收合按鈕視覺設計。

---

## License

本專案採用 [MIT License](https://github.com/tsai82118/wb-passive-helper/blob/main/LICENSE) 授權。

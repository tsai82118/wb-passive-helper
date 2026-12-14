# Contributing to `wb-passive-helper`

感謝你對本專案的興趣！在開立 Issue 或提交 Pull Request 前，請先閱讀本文件，確認問題與變更是否符合本專案的維護範圍與安全原則。

Thank you for your interest in this project! Before opening an issue or submitting a pull request, please read this document to make sure your contribution aligns with the project's scope and safety principles.

## 1. 維護範圍 / Project Scope

本倉庫**僅維護單檔純文字瀏覽器 UserScript (`wb-passive-helper.user.js`) 與相關文件**，包含：

This repository maintains **the single-file plain-text UserScript (`wb-passive-helper.user.js`) and its documentation only**, including:

- 純被動讀取頁面內嵌 JSON、微博 Web API 回應（`fetch` / `XMLHttpRequest`）與 `<video>` DOM 備援解析。
  - Passive extraction of inline SSR JSON, Weibo Web API responses (`fetch` / `XMLHttpRequest`), and `<video>` DOM fallback metadata.
- 最高畫質影片選軌（4K / 2K / HDR / HEVC）、原圖三級策略（`largest` / `oslarge` / `ajax/common/download`）、Live Photo `.mov` 雙層解包與轉發原博歸屬。
  - High-resolution video track selection (4K / 2K / HDR / HEVC), three-tier photo strategies (`largest` / `oslarge` / `ajax/common/download`), Live Photo `.mov` unwrapping, and repost attribution.
- 同源背景檢視分頁（`#wb_media_viewer=`）、常駐下載進度與速度狀態列、批次失敗逐項標註與選擇性重試／背景開啟，以及本機已下載／帳號時間戳記憶。
  - Same-origin background viewer tabs (`#wb_media_viewer=`), persistent download progress & speed status bar, per-item failure reporting with selective retry / selective background open, and local downloaded / account timestamp history.
- Windows PowerShell（5.1 / 7）HLS 兜底 FFmpeg 指令與安全檔名產生邏輯。
  - Windows PowerShell (5.1 / 7) HLS fallback FFmpeg command generation and safe filename formatting.

### Upstream software issues / 上游軟體問題

本專案**不負責修復新浪微博平台端限制、瀏覽器、腳本管理器、FFmpeg、yt-dlp 或 gallery-dl 本身的問題**。若問題源於上游工具，請向對應專案回報：

This project does **not** maintain or fix bugs in Weibo's servers, web browsers, userscript managers, FFmpeg, yt-dlp, or gallery-dl themselves. Please report upstream issues directly to the relevant project:

- Tampermonkey: https://github.com/Tampermonkey/tampermonkey/issues
- Violentmonkey: https://github.com/violentmonkey/violentmonkey/issues
- yt-dlp: https://github.com/yt-dlp/yt-dlp/issues
- gallery-dl: https://github.com/mikf/gallery-dl/issues
- FFmpeg: https://code.ffmpeg.org/FFmpeg/FFmpeg/issues

## 2. Pull Request 規範 / Pull Request Guidelines

提交 PR 前，請確認符合以下所有核心守則：

Before submitting a pull request, please ensure all core principles below are preserved:

1. **堅守預設純被動與帳號安全原則。**
   不得在頁面載入、捲動或 SPA 切換時新增任何自動主動呼叫微博 API 的行為；可選的 `⚠️ 查API` 功能必須維持 100% 手動觸發、單篇／單 OID 去重、5 秒冷卻間隔，以及 HTTP `401/403/414/418/429`、登入／驗證重導向與風控 JSON 自動熔斷保護。絕不得匯出或外傳使用者 Cookie。

   **Preserve passive-first defaults and account safety.**
   Do not introduce automatic or background Weibo API calls on page load, scrolling, or SPA navigation. The optional `⚠️ 查API` button must remain strictly manual, with per-post/per-OID deduplication, 5-second cooldown pacing, and automatic circuit-breaker protection on HTTP `401/403/414/418/429`, login/challenge redirects, and restriction JSON signals. Never export or transmit user cookies.

2. **維持零遙測與最小 `@connect` 權限。**
   本腳本不得引入任何開發者後端、分析統計或雲端上傳功能，亦不得宣告萬用字元 `@connect *`。`@connect` 必須嚴格限制於微博／新浪官方網域（`weibo.com`、`*.weibo.com`、`m.weibo.cn`、`sinaimg.cn`、`*.sinaimg.cn`、`weibocdn.com`、`*.weibocdn.com`、`sina.cn`、`*.sina.cn`、`miaopai.com`、`*.miaopai.com`）。

   **Maintain zero telemetry and minimal `@connect` permissions.**
   Do not add developer backends, analytics, cloud uploaders, or wildcard `@connect *`. Keep `@connect` strictly restricted to official Weibo/Sina domains listed in the script header.

3. **維持 Trusted Types CSP 相容性與安全 DOM 建構。**
   所有面板、狀態列與 `#wb_media_viewer=` 背景檢視分頁均須使用 `document.createElement`、`textContent`、`style` 與 `append` 建構，絕不得引入 `innerHTML`、`outerHTML`、`insertAdjacentHTML`、`document.write` 或 `DOMParser`。

   **Maintain Trusted Types CSP compatibility and safe DOM construction.**
   Build all panel UI, status bar elements, and `#wb_media_viewer=` background viewer DOM exclusively with `document.createElement`, `textContent`, `style`, and `append`. Never introduce `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, or `DOMParser`.

4. **確保背景分頁隔離、指令引號與隱私衛生。**
   `#wb_media_viewer=` 僅允許 `https://` 候選媒體連結；產出的 PowerShell 指令都必須安全轉義網址與輸出路徑；提交前請確認未在程式碼、文件、截圖或倉庫根目錄混入 `.html` 網頁抓檔、個人微博帳號、私人短碼、Cookie 或硬編碼本機路徑（如 `C:\Users\...` 實名路徑）。

   **Ensure viewer isolation, shell quoting safety, and privacy hygiene.**
   `#wb_media_viewer=` must only accept `https://` media URLs; generated PowerShell commands must safely quote URLs and output paths; never commit saved `.html` captures, personal Weibo handles, private shortcodes, cookies, or hardcoded local user paths.

5. **通過基本語法與編碼檢查。**
   所有文字檔案須為 UTF-8（無 BOM）＋ LF 換行；提交前請執行：

   **Pass basic syntax and encoding checks.**
   All text files must use UTF-8 (without BOM) and LF line endings. Verify syntax before committing:

   ```powershell
   node --check .\wb-passive-helper.user.js
   ```

## 3. 授權與第三方參考 / Licensing and Third-Party References

本專案採用 MIT License。若 PR 參考或改寫了外部開源程式碼，請確認其授權與 MIT 相容並保留必要的版權與出處聲明。

This project is licensed under the MIT License. If your PR adapts external open-source code, ensure MIT compatibility and preserve required copyright and attribution notices.

---

感謝所有協助改善本專案的貢獻者！

Thank you for helping improve this project!

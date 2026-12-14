# Pull Request

## 1. 變更摘要 / Summary

<!-- 請簡述此 PR 解決的解析、下載狀態列、背景檢視器、安全或文件問題，以及主要變更內容。 -->

<!-- Briefly describe the extraction, status bar, background viewer, security, or documentation issue addressed by this PR and summarize the main changes. -->

## 2. 變更類型 / Type of Change

- [ ] 媒體解析與格式選軌（4K / 2K / HDR / HEVC / 原圖 / 長圖 / Live Photo / 轉發原博）
  - Media parsing & track selection (4K / 2K / HDR / HEVC / original & long photos / Live Photo / repost attribution)
- [ ] 同源背景原圖檢視器（`#wb_media_viewer=`）、常駐下載狀態列或失敗選擇性補救
  - Same-origin background viewer (`#wb_media_viewer=`), persistent download status bar, or selective failure recovery
- [ ] 懸浮介面、相簿燈箱彈出、已下載標記、右鍵解鎖或本機帳號時間戳記憶
  - Floating UI, album lightbox auto-popup, downloaded markers, right-click unlock, or local account timestamp history
- [ ] PowerShell FFmpeg 指令產生、檔名清理或安全性加固
  - PowerShell FFmpeg command generation, filename sanitization, or security hardening
- [ ] 文件、治理規範或其他維護工作
  - Documentation, repository governance, or other maintenance work

## 3. 提交前檢查 / Pre-submission Checklist

- [ ] 確認**預設模式仍為 100% 純被動**：未在載入／捲動／SPA 切換時新增自動 API 請求，且未破壞 `⚠️ 查API` 的手動觸發、冷卻與熔斷保護。
  - Verified that **default mode remains 100% passive**: no automatic API calls added on load/scroll/SPA navigation, and manual-only trigger, cooldown, and circuit-breaker guardrails on `⚠️ 查API` remain intact.

- [ ] 確認**零遙測與最小權限**：未引入第三方伺服器外連，且 `@connect` 僅限微博／新浪官方域名。
  - Verified **zero telemetry and minimal permissions**: no third-party servers added and `@connect` remains strictly restricted to official Weibo/Sina domains.

- [ ] 確認相容 **Trusted Types CSP**：未引入 `DOMParser`、`innerHTML`、`outerHTML`、`insertAdjacentHTML` 或 `document.write`。
  - Verified **Trusted Types CSP compatibility**: no `DOMParser`, `innerHTML`, `outerHTML`, `insertAdjacentHTML`, or `document.write` introduced.

- [ ] 確認產出的 PowerShell 指令引號與檔名安全清理未被破壞，且已執行語法檢查（`node --check .\wb-passive-helper.user.js`）。
  - Verified PowerShell command quoting and filename sanitization remain safe, and syntax check passed (`node --check .\wb-passive-helper.user.js`).

- [ ] 確認檔案編碼為 **UTF-8（無 BOM）+ LF**，且未夾帶 `.html` 網頁檔、個人帳號名、私人短碼、Cookie 或硬編碼本機路徑（`C:\Users\...`）。
  - Verified all files use **UTF-8 (without BOM) + LF**, and no `.html` captures, personal handles, private shortcodes, cookies, or hardcoded local paths (`C:\Users\...`) are included.

- [ ] 若變更涉及公開文案，已維持全案統一使用「未登入」（非「免登入」），並視需要同步更新 `README.md`、`README.en.md` 與 `CHANGELOG.md`。
  - Verified terminology consistency (`未登入`) and updated `README.md`, `README.en.md`, and `CHANGELOG.md` as needed.

## 4. 其他說明 / Additional Notes

<!-- 如有測試環境（瀏覽器、腳本管理器版本）、已知限制或補充說明，請填寫於此。 -->

<!-- Include test environment details (browser, userscript manager version), known limitations, or additional notes here. -->

# Changelog

## [1.1.1] - 2026-12-17
### Fixed
- 將 `normalizeUrl` 的多段轉義還原改為單次掃描（single-pass regex + `Map` 查表），避免 `\u0026amp;` 遭到二次反轉義，消除 CodeQL `js/double-escaping` 警告。

## [1.1.0] - 2026-12-14
### Added
- 新增 `@homepageURL`、`@supportURL`、`@downloadURL` 與 `@updateURL` 發佈 Metadata，並完成完整 GitHub 雙語文件、貢獻者與致謝規範以及社群模板配置。
- 下載介面升級為**常駐狀態列**：下載中與下載完成後（成功或失敗）皆保留顯示，提供手動 `✕` 關閉鈕並在切換至其他貼文時自動清除（同貼文切換燈箱 `?layerid=` 保留）。
- 新增精細下載進度條與**滑動視窗下載速度推算**（`createSpeedEstimator` + `createDownloadStatusReporter`），支援依檔案大小自適應顯示單位（`B` / `KB` / `MB` / `GB`）、CDN 慢速等待計時與完成後總容量／耗時／均速摘要，並同步套用於批次照片、Live Photo、「全部另存」、單檔影片下載與背景原圖檢視分頁。

### Changed
- 清理註解內範例貼文識別碼為匿名佔位格式。

## [1.0.4] - 2026-12-13
### Fixed
- 修復「🖼️ 背景開原圖」在 Firefox + Tampermonkey 下無法開啟原圖分頁的問題：改以同源網址加上 `#wb_media_viewer=` 開啟背景檢視分頁（取代傳遞 `blob:` 給 `GM_openInTab`），於 `document-start` 接管並阻斷 SPA 請求後在分頁內帶 `Referer` / `Origin` 下載與驗證原圖，支援 1:1 縮放、`Ctrl+S` 原檔名另存、破快取重載與降級直開。
- 強化單張／批次圖片候補降級（於預設 `largest` 模式納入官方 `ajax/common/download` 作為最終備援）與 HTTP `408` / `429` 重試支援。

### Added
- 批次下載失敗報告升級為精確列明失敗項目標籤（如 `p11`、`p2 Live`、`影片p1`），並內建 **`🔄 僅重試失敗項目`**（強制附 `download_timestamp` 破快取）與 **`🖼️ 僅在新背景頁面開啟失敗項目`** 雙恢復按鈕。

## [1.0.3] - 2026-12-13
### Added
- 初始穩定版本：純被動旁聽微博 `fetch` / `XMLHttpRequest` 與內嵌 SSR JSON，支援最高 4K / 2K / HDR / HEVC 影片、三級原圖與長圖策略、Live Photo `.mov` 雙層解碼、相簿燈箱自動彈出與轉發原博歸屬。
- 支援含發文日期檔名（`Weibo_作者[_YYYYMMDD]_短碼[_p頁碼][_live].ext`）、本機已下載標記（上限 3000 篇）、可拖放記憶位置、右鍵／拖曳保護解鎖、帳號時間戳記憶與手動 `⚠️ 查API` 冷卻＋自動熔斷保護。

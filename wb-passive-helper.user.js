// ==UserScript==
// @name               微博最高畫質下載列（影音圖・Live圖・長圖全能・時間戳記憶）
// @name:zh-CN         微博最高画质下载栏（影音图・Live图・长图全能・时间戳记忆）
// @name:en            Weibo Passive Media Helper (HD/4K Video, Original/Long Photos, LivePhoto & Local Memory)
// @namespace          local.weibo.media
// @version            1.2.0
// @author             tsai82118
// @license            MIT
// @homepageURL        https://github.com/tsai82118/wb-passive-helper
// @supportURL         https://github.com/tsai82118/wb-passive-helper/issues
// @downloadURL        https://raw.githubusercontent.com/tsai82118/wb-passive-helper/main/wb-passive-helper.user.js
// @updateURL          https://raw.githubusercontent.com/tsai82118/wb-passive-helper/main/wb-passive-helper.user.js
// @description        純被動偵測微博影片（含4K/2K/HDR/HEVC）、原圖與長圖（支援原圖/去水印/官方端點降級）、Live Photo 動態短片、首頁／個人主頁／分組・搜尋頁動態瀑布牆懸停／捲動免放大被動偵測、相簿大圖燈箱自動彈出、👤 作者空間網址一鍵複製與轉發原博；檔名含發文日期、支援已下載標記、拖放記憶位置、右鍵解鎖與帳號時間戳記憶
// @description:zh-CN  纯被动检测微博视频（含4K/2K/HDR/HEVC）、原图与长图（支持原图/去水印/官方端点降级）、Live Photo 动态短片、首页／个人主页／分组・搜索页动态瀑布墙悬停／滚动免放大被动检测、相册大图灯箱自动弹出、👤 作者空间网址一键复制与转发原博；文件名含发文日期、支持已下载标记、拖放记忆位置、右键解锁与账号时间戳记忆
// @description:en     Passive-first Weibo helper for HD/4K/HDR videos, original/long photos, Live Photos, hover/scroll passive detection of feed waterfall cards on home/profile/group-search pages without enlarging, album lightbox auto-popup, one-click author-space URL copy & reposts — date-stamped filenames, downloaded badges, draggable UI, right-click unlock, and local timestamp memory.
// @match              https://weibo.com/*
// @match              https://www.weibo.com/*
// @match              https://weibo.com.cn/*
// @match              https://d.weibo.com/*
// @match              https://s.weibo.com/*
// @match              https://video.weibo.com/*
// @match              https://m.weibo.cn/*
// @compatible         firefox
// @compatible         chrome
// @compatible         edge
// @grant              GM_registerMenuCommand
// @grant              GM_setClipboard
// @grant              GM_getValue
// @grant              GM_setValue
// @grant              GM_openInTab
// @grant              GM_download
// @grant              GM_xmlhttpRequest
// @grant              unsafeWindow
// @connect            weibo.com
// @connect            *.weibo.com
// @connect            m.weibo.cn
// @connect            sinaimg.cn
// @connect            *.sinaimg.cn
// @connect            weibocdn.com
// @connect            *.weibocdn.com
// @connect            sina.cn
// @connect            *.sina.cn
// @connect            miaopai.com
// @connect            *.miaopai.com
// @noframes
// @run-at             document-start
// ==/UserScript==

(() => {
  'use strict';

  if (window.top !== window.self) return;

  const VIEWER_HASH_PREFIX = '#wb_media_viewer=';
  const IS_BG_VIEWER_TAB =
    typeof location !== 'undefined' &&
    typeof location.hash === 'string' &&
    location.hash.startsWith(VIEWER_HASH_PREFIX);

  if (IS_BG_VIEWER_TAB) {
    try { window.stop(); } catch {}
  }

  // ====== 基本設定 ======
  const OUT_DIR = '$env:USERPROFILE\\Downloads'; // 僅少數直播回放 HLS (.m3u8) 產生 FFmpeg 兜底指令時使用
  // false = 直接由瀏覽器存進預設下載資料夾（批次多圖／多片推薦）；true = 每個檔案彈出「另存新檔」對話框
  const MEDIA_SAVE_AS_DIALOG = false;
  const PHOTO_RECOMMEND_THRESHOLD = 5; // 達 5 張以上亮綠燈推薦批次另存
  const MAX_FILENAME_LEN = 160;        // 檔名安全上限
  const MAX_DOWNLOADED_RECORDS = 3000; // 已下載標記上限（自動淘汰最舊）

  const HISTORY_STORE_KEY = 'wb_account_history_v2';
  const DOWNLOADED_STORE_KEY = 'wb_downloaded_v1';
  const POS_STORE_KEY = 'wb_panel_pos_v1';
  const PHOTO_MODE_KEY = 'wb_photo_mode_v2';       // 'largest' | 'oslarge' | 'hd_api'
  const UNLOCK_RC_KEY = 'wb_unlock_rightclick_v1'; // boolean
  const PANEL_ROOT_ID = 'wb-passive-helper-root';

  const WB_MEDIA_HEADERS = {
    Referer: 'https://weibo.com/',
    Origin: 'https://weibo.com',
  };

  let bustSeq = 0;
  const appendCacheBuster = (url) => {
    const clean = String(url || '').replace(/([?&])download_timestamp=\d+&?/g, '$1').replace(/[?&]$/, '');
    const now = Date.now();
    bustSeq = now > bustSeq ? now : bustSeq + 1;
    return `${clean}${clean.includes('?') ? '&' : '?'}download_timestamp=${bustSeq}`;
  };

  const pageWin =
    typeof unsafeWindow !== 'undefined' && unsafeWindow
      ? unsafeWindow.self || unsafeWindow
      : window;

  if (IS_BG_VIEWER_TAB) {
    try { pageWin.fetch = () => new Promise(() => {}); } catch {}
    try {
      if (pageWin.XMLHttpRequest?.prototype) {
        pageWin.XMLHttpRequest.prototype.send = function () {};
      }
    } catch {}
    try {
      if (pageWin.history) {
        pageWin.history.replaceState = () => {};
        pageWin.history.pushState = () => {};
      }
    } catch {}
  }

  const rawFetch =
    pageWin !== window && typeof window.fetch === 'function'
      ? window.fetch.bind(window)
      : typeof pageWin.fetch === 'function'
      ? pageWin.fetch.bind(pageWin)
      : null;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const psQuote = (s) => "'" + String(s).replace(/'/g, "''") + "'";
  const psPathQuote = (p) =>
    /\$env:/i.test(p) ? '"' + String(p).replace(/[`"]/g, '`$&') + '"' : psQuote(p);

  const pad2 = (n) => String(n).padStart(2, '0');
  const fmtTime = (ts) => {
    if (!ts) return '-';
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return '-';
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  };
  const fmtShortTime = (ts) => {
    if (!ts) return '';
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return '';
    return `${pad2(d.getMonth() + 1)}/${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  };

  // 解析微博各式發文時間（RFC 2822 / ISO / 行動版相對時間）-> 毫秒時間戳
  const parseWeiboDate = (raw) => {
    if (!raw) return 0;
    if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return raw;
    if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? 0 : raw.getTime();
    const s = String(raw).trim();
    if (!s) return 0;

    let t = Date.parse(s);
    if (!Number.isNaN(t)) return t;

    // 微博經典格式：Sun Dec 13 23:10:05 +0800 2026
    let m = s.match(/([A-Z][a-z]{2})\s+(\d{1,2})\s+(\d{2}):(\d{2}):(\d{2})\s+([+-]\d{4})\s+(\d{4})/);
    if (m) {
      t = Date.parse(`${m[1]} ${m[2]}, ${m[7]} ${m[3]}:${m[4]}:${m[5]} ${m[6]}`);
      if (!Number.isNaN(t)) return t;
    }

    // DOM title 格式：2026-12-13 23:10(:05)
    m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    if (m) {
      return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)).getTime();
    }

    const now = new Date();
    m = s.match(/^(\d{1,2})-(\d{1,2})$/);
    if (m) {
      let d = new Date(now.getFullYear(), +m[1] - 1, +m[2]);
      if (d.getTime() > now.getTime() + 86400000) d = new Date(now.getFullYear() - 1, +m[1] - 1, +m[2]);
      return d.getTime();
    }
    m = s.match(/^今天\s*(\d{1,2}):(\d{2})/);
    if (m) {
      const d = new Date(now);
      d.setHours(+m[1], +m[2], 0, 0);
      return d.getTime();
    }
    m = s.match(/^昨天\s*(\d{1,2}):(\d{2})/);
    if (m) {
      const d = new Date(now);
      d.setDate(d.getDate() - 1);
      d.setHours(+m[1], +m[2], 0, 0);
      return d.getTime();
    }
    m = s.match(/^(\d+)\s*分钟前/);
    if (m) return Date.now() - +m[1] * 60000;
    m = s.match(/^(\d+)\s*小时前/);
    if (m) return Date.now() - +m[1] * 3600000;
    return 0;
  };

  const fmtDateCompact = (raw) => {
    const ts = parseWeiboDate(raw);
    if (!ts) return '';
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return '';
    return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}`;
  };

  const getCookie = (name) => {
    const m = (document.cookie || '').match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
    if (!m) return '';
    try {
      return decodeURIComponent(m[1]);
    } catch {
      return m[1];
    }
  };

  const copyText = (text) => {
    try {
      GM_setClipboard(text);
      return true;
    } catch {
      try {
        navigator.clipboard?.writeText(text);
        return true;
      } catch {
        return false;
      }
    }
  };

  // ====== 微博 Base62 短碼 (mblogid) <-> 純數字 mid 雙向轉換 ======
  const WB_B62 = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

  const base62Decode = (str) => {
    let val = 0;
    for (const ch of str) {
      const idx = WB_B62.indexOf(ch);
      if (idx < 0) return -1;
      val = val * 62 + idx;
    }
    return val;
  };

  const base62Encode = (num) => {
    let n = Number(num);
    if (!Number.isFinite(n) || n < 0) return '';
    if (n === 0) return '0';
    let out = '';
    while (n > 0) {
      out = WB_B62[n % 62] + out;
      n = Math.floor(n / 62);
    }
    return out;
  };

  const mblogidToMid = (code) => {
    if (!code || typeof code !== 'string') return '';
    if (/^\d{14,22}$/.test(code)) return code;
    if (!/^[A-Za-z0-9]{6,14}$/.test(code)) return '';
    const parts = [];
    for (let i = code.length; i > 0; i -= 4) {
      const start = Math.max(0, i - 4);
      const val = base62Decode(code.slice(start, i));
      if (val < 0) return '';
      let seg = String(val);
      if (start > 0) seg = seg.padStart(7, '0');
      parts.unshift(seg);
    }
    const mid = parts.join('');
    return /^\d{12,22}$/.test(mid) ? mid : '';
  };

  const midToMblogid = (mid) => {
    const s = String(mid || '');
    if (!/^\d{12,22}$/.test(s)) return '';
    const parts = [];
    for (let i = s.length; i > 0; i -= 7) {
      const start = Math.max(0, i - 7);
      let enc = base62Encode(parseInt(s.slice(start, i), 10));
      if (start > 0) enc = enc.padStart(4, '0');
      parts.unshift(enc);
    }
    return parts.join('');
  };

  // ====== 偏好設定（原圖策略 & 右鍵解鎖）======
  // 預設 'largest'：保留完整原圖畫質；'oslarge' 可去水印但微博部分圖檔畫質可能略降
  const PHOTO_MODES = ['largest', 'oslarge', 'hd_api'];
  const PHOTO_MODE_LABELS = {
    largest: 'API 最大原圖直連 (原畫質優先・largest/original)',
    oslarge: '無浮水印優先 (oslarge・畫質可能略降→自動降級原圖)',
    hd_api: '官方下載端點優先 (ajax/download→自動降級原圖)',
  };

  const getPhotoMode = () => {
    try {
      const v = GM_getValue(PHOTO_MODE_KEY, 'largest');
      return PHOTO_MODES.includes(v) ? v : 'largest';
    } catch {
      return 'largest';
    }
  };
  const setPhotoMode = (mode) => {
    if (!PHOTO_MODES.includes(mode)) return;
    try {
      GM_setValue(PHOTO_MODE_KEY, mode);
    } catch {}
  };

  const getUnlockRightClick = () => {
    try {
      return Boolean(GM_getValue(UNLOCK_RC_KEY, true));
    } catch {
      return true;
    }
  };
  const setUnlockRightClick = (enabled) => {
    try {
      GM_setValue(UNLOCK_RC_KEY, Boolean(enabled));
    } catch {}
  };

  // ====== 右鍵與拖曳保護解鎖（不破壞原本左鍵開大圖）======
  const installRightClickUnlock = () => {
    const onUnlock = (e) => {
      if (!getUnlockRightClick()) return;
      const t = e.target;
      if (!t || !(t instanceof Element)) return;
      if (
        t.tagName === 'IMG' ||
        t.tagName === 'VIDEO' ||
        t.closest('.woo-picture-main, .picture, .video-js, .imgInstance, [class*="picture"], [class*="imgElm"]')
      ) {
        e.stopPropagation();
      }
    };
    document.addEventListener('contextmenu', onUnlock, true);
    document.addEventListener('dragstart', onUnlock, true);
  };
  if (!IS_BG_VIEWER_TAB) installRightClickUnlock();

  // ====== 統一檔名產生器：Weibo_作者[_YYYYMMDD]_短碼[_p頁碼][_live].ext ======
  const sanitizeFilenamePart = (s, trimEdges = true) => {
    let out = String(s || '')
      .replace(/[\u0000-\u001f\u007f<>:"/\\|?*\u200b-\u200d\ufeff]/g, '')
      .replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, '')
      .replace(/\s+/g, '_');
    if (trimEdges) out = out.replace(/^[.\s]+|[.\s]+$/g, '');
    return out;
  };

  const buildMediaFilename = (authorName, codeOrId, suffix = '', ext = 'mp4', createdAt = '') => {
    const cleanCode = sanitizeFilenamePart(codeOrId, true) || 'media';
    const cleanSuffix = sanitizeFilenamePart(suffix, false);
    const cleanExt = String(ext || 'mp4').replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'mp4';
    const datePart = fmtDateCompact(createdAt);
    const dateSeg = datePart ? `_${datePart}` : '';
    const tail = `${dateSeg}_${cleanCode}${cleanSuffix}.${cleanExt}`;
    const prefix = 'Weibo_';
    let cleanAuthor = sanitizeFilenamePart(authorName);
    if (!cleanAuthor) return `Weibo${tail}`;

    const maxAuthorLen = Math.max(16, MAX_FILENAME_LEN - prefix.length - tail.length);
    if (cleanAuthor.length > maxAuthorLen) {
      cleanAuthor = cleanAuthor.slice(0, maxAuthorLen).replace(/[+._-]+$/, '');
    }
    return `${prefix}${cleanAuthor}${tail}`;
  };

  // ====== 本機儲存工具：帳號狀態記憶 + 已下載標記 + 懸浮列位置 ======
  const parseStoreObj = (key) => {
    try {
      const raw = GM_getValue(key, '');
      if (!raw) return null;
      const obj = typeof raw === 'string' ? JSON.parse(raw) : raw;
      return obj && typeof obj === 'object' ? obj : null;
    } catch {
      return null;
    }
  };

  // 1) 帳號狀態記憶（外部 yt-dlp/gallery-dl 成功時間戳）
  const normalizeAccountKey = (uid, name) => {
    const cleanUid = String(uid || '').trim();
    if (/^\d{5,}$/.test(cleanUid)) return `uid:${cleanUid}`;
    const cleanName = String(name || '').trim().replace(/^@/, '').toLowerCase();
    return cleanName ? `name:${cleanName}` : '';
  };

  const saveAccountMap = (map) => {
    try {
      GM_setValue(HISTORY_STORE_KEY, JSON.stringify(map));
    } catch {}
  };
  const loadAccountMap = () => parseStoreObj(HISTORY_STORE_KEY) || {};

  const markExternalOkAccount = (uid, name, code) => {
    const key = normalizeAccountKey(uid, name);
    if (!key) return null;
    const map = loadAccountMap();
    const now = Date.now();
    const prev = map[key] || {
      uid: String(uid || ''), name: String(name || ''), status: 'ok',
      okCount: 0, lastOkAt: 0, lastOkCode: '', updatedAt: 0,
    };
    const next = {
      uid: String(uid || prev.uid || ''),
      name: String(name || prev.name || ''),
      status: 'ok',
      okCount: (prev.okCount || 0) + 1,
      lastOkAt: now,
      lastOkCode: code || prev.lastOkCode || '',
      updatedAt: now,
    };
    map[key] = next;
    saveAccountMap(map);
    return next;
  };

  const removeAccountRecords = (keys) => {
    const map = loadAccountMap();
    let removed = 0;
    for (const k of keys || []) {
      if (k && map[k]) { delete map[k]; removed++; }
    }
    if (removed) saveAccountMap(map);
    return removed;
  };

  // 2) 本機「已下載過」標記記憶
  const loadDownloadedMap = () => parseStoreObj(DOWNLOADED_STORE_KEY) || {};
  const saveDownloadedMap = (map) => {
    try {
      const entries = Object.entries(map);
      if (entries.length > MAX_DOWNLOADED_RECORDS) {
        entries.sort((a, b) => (b[1]?.at || 0) - (a[1]?.at || 0));
        map = Object.fromEntries(entries.slice(0, MAX_DOWNLOADED_RECORDS));
      }
      GM_setValue(DOWNLOADED_STORE_KEY, JSON.stringify(map));
    } catch {}
  };

  const getBundleDownloadKeys = (bundle) => {
    if (!bundle) return [];
    const keys = [];
    const push = (k) => { if (k && !keys.includes(k)) keys.push(k); };
    const { pageId, post, code, photos } = bundle;
    if (bundle.isLightbox && !post) {
      if (bundle.lightboxMid) push(`mid:${bundle.lightboxMid}`);
      if (photos?.[0]?.pid) push(`pid:${photos[0].pid}`);
      return keys;
    }
    if (post?.mediaOriginMid && /^\d{10,}$/.test(post.mediaOriginMid)) push(`mid:${post.mediaOriginMid}`);
    if (post?.mediaOriginCode) push(`code:${post.mediaOriginCode}`);
    if (post?.mid && /^\d{10,}$/.test(post.mid)) push(`mid:${post.mid}`);
    if (pageId?.mid && /^\d{10,}$/.test(pageId.mid)) push(`mid:${pageId.mid}`);
    if (post?.code) push(`code:${post.code}`);
    if (code) push(`code:${code}`);
    if (pageId?.oid) push(`oid:${pageId.oid}`);
    if (bundle.feedCard) {
      const fc = bundle.feedCard;
      if (fc.origMid && /^\d{10,}$/.test(fc.origMid)) push(`mid:${fc.origMid}`);
      if (fc.mid && /^\d{10,}$/.test(fc.mid)) push(`mid:${fc.mid}`);
      if (fc.origCode) push(`code:${fc.origCode}`);
      if (fc.code) push(`code:${fc.code}`);
      if (fc.oid) push(`oid:${fc.oid}`);
    }
    return keys;
  };

  const getDownloadedRecord = (bundle) => {
    const keys = getBundleDownloadKeys(bundle);
    if (!keys.length) return null;
    const map = loadDownloadedMap();
    for (const k of keys) {
      if (map[k]) return { key: k, ...map[k] };
    }
    return null;
  };

  const markBundleDownloaded = (bundle, kind, count = 1) => {
    const keys = getBundleDownloadKeys(bundle);
    if (!keys.length) return null;
    const map = loadDownloadedMap();
    const entry = {
      at: Date.now(),
      kind: String(kind || 'media'),
      count: Number(count) || 1,
      code: bundle.code || '',
      author: bundle.author || '',
    };
    map[keys[0]] = entry;
    if (bundle.post?.isRepost && bundle.post?.mid && /^\d{10,}$/.test(bundle.post.mid)) {
      const rtKey = `mid:${bundle.post.mid}`;
      if (rtKey !== keys[0]) map[rtKey] = entry;
    }
    saveDownloadedMap(map);
    return { key: keys[0], ...entry };
  };

  const clearBundleDownloaded = (bundle) => {
    const keys = getBundleDownloadKeys(bundle);
    if (!keys.length) return 0;
    const map = loadDownloadedMap();
    let removed = 0;
    for (const k of keys) {
      if (map[k]) { delete map[k]; removed++; }
    }
    if (removed) saveDownloadedMap(map);
    return removed;
  };

  // 3) 懸浮列位置記憶
  const loadSavedPos = () => {
    const obj = parseStoreObj(POS_STORE_KEY);
    if (obj && typeof obj.left === 'number' && typeof obj.top === 'number') {
      return { left: obj.left, top: obj.top };
    }
    return null;
  };
  const savePos = (left, top) => {
    try {
      GM_setValue(POS_STORE_KEY, JSON.stringify({ left: Math.round(left), top: Math.round(top) }));
    } catch {}
  };
  const clearSavedPos = () => {
    try {
      GM_setValue(POS_STORE_KEY, '');
    } catch {}
  };

  const lastUrlCopy = { code: '', uid: '', name: '', at: 0 };
  let downloadBusy = false;

  // ====== URL 與畫質工具 ======
  const URL_ESCAPE_MAP = new Map([
    ['\\u0026', '&'],
    ['\\u003d', '='],
    ['\\/', '/'],
    ['&amp;', '&'],
  ]);

  const normalizeUrl = (raw) => {
    if (typeof raw !== 'string') return '';
    let u = raw
      .trim()
      .replace(/\\u0026|\\u003d|\\\/|&amp;/gi, (m) => URL_ESCAPE_MAP.get(m.toLowerCase()) || m);
    if (!u || /^(?:blob|data|javascript):/i.test(u)) return '';
    if (u.startsWith('//')) u = 'https:' + u;
    else if (u.startsWith('http://')) u = 'https://' + u.slice(7);
    return /^https:\/\//i.test(u) ? u : '';
  };

  const decodeUrlTwice = (raw) => {
    let out = String(raw || '');
    for (let i = 0; i < 2; i++) {
      try {
        const next = decodeURIComponent(out);
        if (next === out) break;
        out = next;
      } catch {
        break;
      }
    }
    return out;
  };

  const urlPathname = (u) => {
    try {
      return new URL(u).pathname;
    } catch {
      return String(u || '');
    }
  };

  const isAvatarOrNonContentImg = (url) => {
    if (!url || typeof url !== 'string') return true;
    return (
      /\/(?:crop\.|avatar|profile\/|default_avatar)/i.test(url) ||
      /_cute|_online|h5\.sinaimg\.cn|face\.t\.sinajs\.cn|img\.t\.sinajs\.cn/i.test(url)
    );
  };

  const guessImageExt = (url) => {
    try {
      const m = new URL(url).pathname.match(/\.(jpe?g|png|gif|webp|heic|avif|bmp)$/i);
      if (m) return m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase();
    } catch {}
    return 'jpg';
  };

  const guessVideoExt = (url, defaultExt = 'mp4') => {
    if (!url) return defaultExt;
    try {
      const u = new URL(url);
      const lp = u.searchParams.get('livephoto');
      const decodedTarget = decodeUrlTwice(lp || u.href);
      const m = decodedTarget.match(/(?:^|[/=])[^\\/?&#=]+\.(mp4|mov|m4v|mkv|webm|flv|ts|m3u8)(?=$|[?&#])/i);
      if (m) return m[1].toLowerCase();
    } catch {}
    const decoded = decodeUrlTwice(url);
    const m = decoded.split(/[?&#]/)[0].match(/\.(mp4|mov|m4v|mkv|webm|flv|ts|m3u8)$/i);
    return m ? m[1].toLowerCase() : defaultExt;
  };

  const unwrapLivePhotoUrl = (url) => {
    const norm = normalizeUrl(url);
    if (!norm) return '';
    try {
      const u = new URL(norm);
      const lp = u.searchParams.get('livephoto');
      if (!lp) return '';
      const decodedLp = /^(?:https?:)?\/\//i.test(lp) ? lp : decodeUrlTwice(lp);
      const inner = normalizeUrl(decodedLp);
      if (!inner) return '';

      // 若外層帶簽名參數（Expires / ssig / KID）且內層尚未包含，補附到內層直連（KID 逗號保留不轉義）
      const innerUrl = new URL(inner);
      const rawOuterParams = new Map();
      for (const seg of u.search.replace(/^\?/, '').split('&')) {
        if (!seg) continue;
        const eq = seg.indexOf('=');
        const k = eq >= 0 ? seg.slice(0, eq) : seg;
        const v = eq >= 0 ? seg.slice(eq + 1) : '';
        if (k && !rawOuterParams.has(k)) rawOuterParams.set(k, v);
      }
      const extraPairs = [];
      for (const key of ['Expires', 'ssig', 'KID']) {
        if (innerUrl.searchParams.has(key)) continue;
        if (rawOuterParams.has(key)) {
          let rawVal = rawOuterParams.get(key);
          if (key === 'KID') rawVal = rawVal.replace(/%2C/gi, ',');
          if (rawVal) extraPairs.push(`${key}=${rawVal}`);
        } else {
          const val = u.searchParams.get(key);
          if (val) {
            const enc = key === 'KID'
              ? encodeURIComponent(val).replace(/%2C/gi, ',')
              : encodeURIComponent(val);
            extraPairs.push(`${key}=${enc}`);
          }
        }
      }
      if (!extraPairs.length) return inner;
      const hashIdx = inner.indexOf('#');
      const base = hashIdx >= 0 ? inner.slice(0, hashIdx) : inner;
      const hash = hashIdx >= 0 ? inner.slice(hashIdx) : '';
      const sep = base.includes('?') ? (/[?&]$/.test(base) ? '' : '&') : '?';
      return `${base}${sep}${extraPairs.join('&')}${hash}`;
    } catch {}
    return '';
  };

  const isValidLivePhotoUrl = (raw) => {
    const u = normalizeUrl(raw);
    if (!u) return false;
    try {
      const parsed = new URL(u);
      let targetUrl = u;
      if (parsed.searchParams.has('livephoto') || /\/media\/play\/?$/i.test(parsed.pathname)) {
        const unwrapped = unwrapLivePhotoUrl(u);
        if (!unwrapped) return false;
        targetUrl = unwrapped;
      }
      const target = new URL(targetUrl);
      const filename = (target.pathname.split('/').pop() || '').trim();
      if (!filename) return false;
      if (/^\.(?:mov|mp4|m4v|webm)$/i.test(filename)) return false;
      if (/^(?:null|undefined)(?:\.(?:mov|mp4|m4v|webm))?$/i.test(filename)) return false;
      return true;
    } catch {
      return false;
    }
  };

  const replaceSinaImgSize = (url, targetSize) => {
    try {
      const u = new URL(url);
      if (!/sinaimg\.cn$/i.test(u.hostname)) return '';
      if (targetSize === 'oslarge' && /\.gif$/i.test(u.pathname)) return '';
      if (isAvatarOrNonContentImg(u.href)) return '';
      const nextPath = u.pathname.replace(
        /^\/(?:large|mw\d+|orj\d+|original|woriginal|oslarge|bmiddle|small|square|thumb\w*|webp\d+)\//i,
        `/${targetSize}/`
      );
      if (nextPath === u.pathname && !new RegExp(`^/${targetSize}/`, 'i').test(u.pathname)) return '';
      u.pathname = nextPath;
      return u.href;
    } catch {
      return '';
    }
  };

  const toOslargeUrl = (url) => replaceSinaImgSize(url, 'oslarge');
  const toLargeUrl = (url) => replaceSinaImgSize(url, 'large') || url;

  const pidFromImageUrl = (url) => {
    try {
      const m = new URL(url).pathname.match(/\/([A-Za-z0-9]{10,})(?:\.[a-z0-9]+)?$/i);
      return m ? m[1] : '';
    } catch {
      return '';
    }
  };

  const extractFidFromUrl = (raw) => {
    const u = normalizeUrl(raw);
    if (!u) return '';
    try {
      const parsed = new URL(u);
      const fid = parsed.searchParams.get('fid') || '';
      if (/^1034:[A-Za-z0-9_-]+$/i.test(fid)) return fid;
      const m = parsed.pathname.match(/\/(?:tv\/show|show)\/(1034:[A-Za-z0-9_-]+)/i);
      if (m) return m[1];
    } catch {}
    return '';
  };

  const isDirectVideoUrl = (raw) => {
    const u = normalizeUrl(raw);
    if (!u) return false;
    try {
      const parsed = new URL(u);
      if (/\.(?:mp4|mov|m4v|m3u8)$/i.test(parsed.pathname)) return true;
      const knownHost = /(?:^|\.)(?:weibocdn\.com|weibo\.com|miaopai\.com)$/i.test(parsed.hostname);
      return knownHost && /^mp4(?:_|$)/i.test(parsed.searchParams.get('label') || '');
    } catch {
      return false;
    }
  };

  const parseTemplateDims = (url) => {
    try {
      const u = new URL(url);
      const tpl = u.searchParams.get('template') || '';
      const m = tpl.match(/(\d{3,4})x(\d{3,4})/);
      if (m) return { width: Number(m[1]) || 0, height: Number(m[2]) || 0 };
    } catch {}
    return { width: 0, height: 0 };
  };

  const detectHdrKind = (text) => {
    const s = String(text || '').toLowerCase();
    if (!s) return null;
    if (/dolby|dovi|dv_/.test(s)) return 'DV';
    if (/hlg/.test(s)) return 'HLG';
    if (/hdr10|pq/.test(s)) return 'HDR10';
    if (/hdr/.test(s)) return 'HDR';
    return null;
  };

  const detectCodec = (text) => {
    const s = String(text || '').toLowerCase();
    if (/av01|av1/.test(s)) return 'AV1';
    if (/hevc|h265|h\.265|hev1|hvc1|265/.test(s)) return 'HEVC';
    if (/avc|h264|h\.264|264/.test(s)) return 'H.264';
    return '';
  };

  const detectFps = (fpsRaw, text) => {
    const n = Number(fpsRaw);
    if (Number.isFinite(n) && n > 0 && n <= 240) return Math.round(n);
    const m = String(text || '').match(/(\d{2,3})\s*fps|[_p](60|120)(?:\b|_)/i);
    return m ? Number(m[1] || m[2]) || 0 : 0;
  };

  const qualityScoreFromText = (text) => {
    const s = String(text || '').toLowerCase();
    if (/4k|2160|uhd/.test(s)) return 2160;
    if (/2k|1440|qhd/.test(s)) return 1440;
    if (/1080|fhd/.test(s)) return 1080;
    if (/720|hd(?!r)/.test(s)) return 720;
    if (/480|sd/.test(s)) return 480;
    if (/360|ld/.test(s)) return 360;
    return 0;
  };

  const normalizeBitrateKbps = (br) => {
    const n = Number(br) || 0;
    if (n <= 0) return 0;
    return n > 50000 ? Math.round(n / 1000) : Math.round(n);
  };

  const isHlsUrl = (url, mime = '') =>
    String(mime || '').toLowerCase().includes('mpegurl') ||
    String(mime || '').toLowerCase().includes('mp2t') ||
    /\.m3u8(?:\?|$)/i.test(String(url || ''));

  const hdrRank = (k) => (k === 'DV' ? 3 : k === 'HLG' || k === 'HDR10' ? 2 : k === 'HDR' ? 1 : 0);

  // ====== 全域被動快取 & 手動 API 保護狀態 ======
  const cache = {
    postsByMid: new Map(), // mid -> PostRecord
    codeToMid: new Map(),  // mblogid -> mid
    oidToMid: new Map(),   // 1034:xxx -> mid
    pidToMid: new Map(),   // pid -> mid（供相簿頁點開大圖自動關聯原博）
    videoByOid: new Map(), // 1034:xxx -> { oid, mid, title, author, uid, createdAt, tracks: [] }
    passiveVideoUrls: new Map(), // pageKey -> [track]（來自 <video> / script 兜底）
  };

  const apiState = {
    blocked: false,
    blockReason: '',
    busy: false,
    lastAt: 0,
    cooldownMs: 5000,
    queriedStatuses: new Set(),
    queriedOids: new Set(),
  };

  let uiUpdateTimer = null;
  const scheduleUiUpdate = (delay = 180) => {
    if (uiUpdateTimer) return;
    uiUpdateTimer = setTimeout(() => {
      uiUpdateTimer = null;
      updateUi();
    }, delay);
  };

  const getOrCreatePost = (mid, code = '') => {
    const normMid = /^\d{10,}$/.test(String(mid || ''))
      ? String(mid)
      : mblogidToMid(code) || (code ? `code_${code}` : '');
    if (!normMid) return null;

    if (!cache.postsByMid.has(normMid)) {
      if (cache.postsByMid.size > 250) {
        const cur = getPageIdentity();
        for (const [k, v] of cache.postsByMid) {
          if (k !== cur.mid && v.code !== cur.code) {
            cache.postsByMid.delete(k);
            break;
          }
        }
      }
      cache.postsByMid.set(normMid, {
        mid: normMid,
        code: code || (/^\d{12,}$/.test(normMid) ? midToMblogid(normMid) : ''),
        uid: '',
        author: '',
        mediaOwnerUid: '',
        mediaOwnerName: '',
        mediaOriginMid: '',
        mediaOriginCode: '',
        mediaOriginCreatedAt: '',
        isRepost: false,
        visibility: { type: 'unknown', label: '' },
        isVipOnly: false,
        createdAt: '',
        photos: [],
        liveVideos: [],
        videoItems: [],
        updatedAt: Date.now(),
      });
    }
    const post = cache.postsByMid.get(normMid);
    if (code && !post.code) post.code = code;
    if (post.code) cache.codeToMid.set(post.code, normMid);
    post.updatedAt = Date.now();
    return post;
  };

  const trackIdentity = (t) => {
    try {
      const u = new URL(t.url);
      const label = u.searchParams.get('label') || t.label || '';
      return `${u.pathname}|${label}|${t.width || 0}x${t.height || 0}`;
    } catch {
      return `${t.url}|${t.label || ''}`;
    }
  };

  const addVideoTrack = (arr, track) => {
    if (!track || !track.url) return;
    const id = trackIdentity(track);
    const prev = arr.find((x) => trackIdentity(x) === id);
    if (prev) {
      if (!prev.hdrKind && track.hdrKind) prev.hdrKind = track.hdrKind;
      if (!prev.codec && track.codec) prev.codec = track.codec;
      if (!prev.bitrateKbps && track.bitrateKbps) prev.bitrateKbps = track.bitrateKbps;
      if (!prev.fps && track.fps) prev.fps = track.fps;
      if (!prev.width && track.width) prev.width = track.width;
      if (!prev.height && track.height) prev.height = track.height;
      if (!prev.qualityIndex && track.qualityIndex) prev.qualityIndex = track.qualityIndex;
      if (!prev.label && track.label) prev.label = track.label;
      return;
    }
    arr.push(track);
  };

  const sortVideoTracks = (tracks) => {
    tracks.sort((a, b) => {
      if (Boolean(a.isHls) !== Boolean(b.isHls)) return a.isHls ? 1 : -1;
      const tierA = a.qualityIndex || Math.min(a.width || 0, a.height || 0) || qualityScoreFromText(a.label);
      const tierB = b.qualityIndex || Math.min(b.width || 0, b.height || 0) || qualityScoreFromText(b.label);
      if (tierB !== tierA) return tierB - tierA;
      const hdrDiff = hdrRank(b.hdrKind) - hdrRank(a.hdrKind);
      if (hdrDiff !== 0) return hdrDiff;
      const pxDiff = (b.width || 0) * (b.height || 0) - (a.width || 0) * (a.height || 0);
      if (pxDiff !== 0) return pxDiff;
      const fpsDiff = (b.fps || 0) - (a.fps || 0);
      if (fpsDiff !== 0) return fpsDiff;
      return (b.bitrateKbps || 0) - (a.bitrateKbps || 0);
    });
  };

  const addPhotoToPost = (post, photo) => {
    if (!post || !photo?.url) return;
    if (photo.pid && post.mid && /^\d{10,}$/.test(post.mid)) {
      cache.pidToMid.set(photo.pid, post.mid);
    }
    const pPath = urlPathname(photo.url);
    const existing = post.photos.find(
      (x) => (photo.pid && x.pid && x.pid === photo.pid) || urlPathname(x.url) === pPath
    );
    if (existing) {
      if (photo.width * photo.height > existing.width * existing.height) {
        Object.assign(existing, {
          url: photo.url,
          oslargeUrl: photo.oslargeUrl || existing.oslargeUrl,
          hdApiUrl: photo.hdApiUrl || existing.hdApiUrl,
          width: photo.width,
          height: photo.height,
          isLong: photo.isLong,
          aspectRatio: photo.aspectRatio,
        });
      }
      if (photo.isLive) existing.isLive = true;
      if (photo.isGif) existing.isGif = true;
      if (!existing.slideIndex && photo.slideIndex) existing.slideIndex = photo.slideIndex;
      return;
    }
    post.photos.push(photo);
    post.photos.sort((a, b) => (a.slideIndex || 999) - (b.slideIndex || 999));
  };

  const collectLiveUrls = (item) => {
    const out = [];
    const push = (u) => {
      if (u && isValidLivePhotoUrl(u) && !out.includes(u)) out.push(u);
    };
    push(item?.url);
    if (Array.isArray(item?.fallbackUrls)) item.fallbackUrls.forEach(push);
    push(item?.fallbackUrl);
    return out;
  };

  const addLiveVideoToPost = (post, lv) => {
    if (!post || !lv || !isValidLivePhotoUrl(lv.url)) return;
    const incomingFallbacks = [...new Set(
      [
        ...(Array.isArray(lv.fallbackUrls) ? lv.fallbackUrls : []),
        lv.fallbackUrl,
      ].filter((u) => u && u !== lv.url && isValidLivePhotoUrl(u))
    )];
    const incomingUrls = [lv.url, ...incomingFallbacks];

    // 若雙方皆具 pid，嚴格只以 pid 判重，避免不同圖因網址碰撞互吃
    const existing =
      (lv.pid && post.liveVideos.find((x) => x.pid && x.pid === lv.pid)) ||
      post.liveVideos.find((x) => {
        if (lv.pid && x.pid) return false;
        const xUrls = collectLiveUrls(x);
        return incomingUrls.some((u) => xUrls.includes(u));
      }) ||
      post.liveVideos.find((x) => {
        if (lv.pid && x.pid) return false;
        return Boolean(lv.slideIndex && x.slideIndex && x.slideIndex === lv.slideIndex);
      });

    if (existing) {
      if (lv.pid && !existing.pid) existing.pid = lv.pid;
      if (lv.slideIndex && !existing.slideIndex) existing.slideIndex = lv.slideIndex;
      const mergedPool = [];
      const pushValid = (u) => {
        if (u && isValidLivePhotoUrl(u) && !mergedPool.includes(u)) mergedPool.push(u);
      };
      if (lv.isHd && !existing.isHd) {
        const prevUrl = existing.url;
        existing.url = lv.url;
        existing.ext = lv.ext || existing.ext;
        existing.isHd = true;
        pushValid(prevUrl);
        incomingFallbacks.forEach(pushValid);
        collectLiveUrls({ fallbackUrl: existing.fallbackUrl, fallbackUrls: existing.fallbackUrls }).forEach(pushValid);
      } else {
        collectLiveUrls({ fallbackUrl: existing.fallbackUrl, fallbackUrls: existing.fallbackUrls }).forEach(pushValid);
        pushValid(lv.url);
        incomingFallbacks.forEach(pushValid);
      }
      existing.fallbackUrls = mergedPool.filter((u) => u !== existing.url);
      existing.fallbackUrl = existing.fallbackUrls[0] || '';
      post.liveVideos.sort((a, b) => (a.slideIndex || 999) - (b.slideIndex || 999));
      return;
    }

    post.liveVideos.push({
      ...lv,
      fallbackUrls: incomingFallbacks,
      fallbackUrl: incomingFallbacks[0] || '',
    });
    post.liveVideos.sort((a, b) => (a.slideIndex || 999) - (b.slideIndex || 999));
  };

  const getOrCreateVideoItem = (post, oid, slideIndex = 0, title = '', coverUrl = '') => {
    let item = post.videoItems.find(
      (x) => (oid && x.oid === oid) || (slideIndex > 0 && x.slideIndex === slideIndex)
    );
    if (!item) {
      item = { oid: oid || '', slideIndex: slideIndex || 0, title: title || '', coverUrl: coverUrl || '', tracks: [] };
      post.videoItems.push(item);
    }
    if (oid && !item.oid) item.oid = oid;
    if (slideIndex && !item.slideIndex) item.slideIndex = slideIndex;
    if (title && !item.title) item.title = title;
    if (coverUrl && !item.coverUrl) item.coverUrl = coverUrl;
    if (oid && post.mid) cache.oidToMid.set(oid, post.mid);
    return item;
  };

  // ====== 圖片 / Live Photo / 影片 JSON 提取 ======
  const extractBestImageFromPicObj = (picObj, pidHint = '', slideIndex = 0, vipOnly = false) => {
    if (!picObj || typeof picObj !== 'object') return null;
    const pid = pidHint || picObj.pic_id || picObj.pid || '';
    const sizeKeys = ['largest', 'original', 'woriginal', 'mw2000', 'large', 'bmiddle', 'pic_big'];
    const pool = [];
    for (const k of sizeKeys) {
      const entry = picObj[k];
      if (!entry || typeof entry !== 'object') continue;
      const url = normalizeUrl(entry.url);
      if (!url) continue;
      pool.push({ url, width: Number(entry.width) || 0, height: Number(entry.height) || 0, tier: k });
    }
    if (!pool.length && typeof picObj.url === 'string') {
      const url = normalizeUrl(picObj.url);
      if (url) pool.push({ url, width: Number(picObj.width) || 0, height: Number(picObj.height) || 0, tier: 'url' });
    }
    if (!pool.length) return null;

    const maxKnown = pool.reduce(
      (acc, cur) => (cur.width * cur.height > acc.width * acc.height ? cur : acc),
      { width: 0, height: 0 }
    );
    const tierBias = { largest: 5, original: 4, woriginal: 3, mw2000: 2, large: 1, bmiddle: 0, pic_big: 0, url: 0 };
    pool.sort((a, b) => {
      const pa = a.width * a.height;
      const pb = b.width * b.height;
      if (pa > 0 && pb > 0 && pb !== pa) return pb - pa;
      return (tierBias[b.tier] || 0) - (tierBias[a.tier] || 0);
    });
    const best = {
      ...pool[0],
      width: pool[0].width || maxKnown.width,
      height: pool[0].height || maxKnown.height,
    };
    const finalPid = pid || pidFromImageUrl(best.url);
    const ext = guessImageExt(best.url);
    const isGif = picObj.type === 'gif' || ext === 'gif';
    const isLive =
      !isGif &&
      (picObj.type === 'livephoto' ||
        isValidLivePhotoUrl(typeof picObj.video === 'string' ? picObj.video : picObj.video?.url || '') ||
        isValidLivePhotoUrl(typeof picObj.video_hd === 'string' ? picObj.video_hd : picObj.video_hd?.url || '') ||
        isValidLivePhotoUrl(picObj.videoSrc || '') ||
        isValidLivePhotoUrl(typeof picObj.live_photo === 'string' ? picObj.live_photo : picObj.live_photo?.url || ''));
    const ratio = best.width > 0 && best.height > 0 ? best.height / best.width : 0;
    const isLong = ratio >= 2.2 || (best.width > 0 && best.height > 0 && best.width / best.height >= 2.8);

    const oslargeUrl = isGif ? '' : toOslargeUrl(best.url);
    const hdApiUrl = !isGif && !vipOnly && finalPid ? `https://weibo.com/ajax/common/download?pid=${encodeURIComponent(finalPid)}` : '';

    return {
      pid: finalPid,
      slideIndex,
      url: best.url,
      oslargeUrl,
      hdApiUrl,
      width: best.width,
      height: best.height,
      ext,
      isGif,
      isLive,
      isLong,
      aspectRatio: ratio ? Number(ratio.toFixed(2)) : 0,
      gifVideoUrl: isGif ? normalizeUrl(picObj.video || picObj.videoSrc || '') : '',
    };
  };

  const extractLiveFromPicObj = (picObj, pidHint = '', slideIndex = 0, source = 'Weibo') => {
    if (!picObj || typeof picObj !== 'object') return null;
    if (picObj.type === 'gif') return null;
    const pickValidLiveUrl = (...raws) => {
      for (const raw of raws) {
        const s = typeof raw === 'string' ? raw : raw?.url || '';
        const norm = normalizeUrl(s);
        if (isValidLivePhotoUrl(norm)) return norm;
      }
      return '';
    };
    const hdUrl = pickValidLiveUrl(picObj.video_hd);
    const sdUrl = pickValidLiveUrl(picObj.video, picObj.videoSrc, picObj.live_photo);
    const primary = hdUrl || sdUrl;
    if (!primary) return null;
    const unwrappedPrimary = unwrapLivePhotoUrl(primary);
    const unwrappedSd = sdUrl ? unwrapLivePhotoUrl(sdUrl) : '';
    const fallbackUrls = [...new Set(
      [sdUrl, unwrappedPrimary, unwrappedSd].filter((u) => u && u !== primary && isValidLivePhotoUrl(u))
    )];
    return {
      pid: pidHint || picObj.pic_id || picObj.pid || '',
      slideIndex,
      url: primary,
      fallbackUrl: fallbackUrls[0] || '',
      fallbackUrls,
      ext: guessVideoExt(primary, 'mov'), // Live Photo 兜底 .mov
      isHd: Boolean(hdUrl),
      source: `${source}/livephoto`,
    };
  };

  const extractVideoCoverUrl = (mediaInfo, fallbackPicInfo = null) => {
    const raw =
      mediaInfo?.big_pic_info?.pic_big?.url ||
      fallbackPicInfo?.largest?.url ||
      fallbackPicInfo?.pic_big?.url ||
      fallbackPicInfo?.large?.url ||
      '';
    const norm = normalizeUrl(raw);
    return norm ? toLargeUrl(norm) : '';
  };

  const extractTracksFromMediaInfo = (mediaInfo, targetTracks, source = 'Weibo') => {
    if (!mediaInfo || typeof mediaInfo !== 'object') return;
    if (mediaInfo.live_status === 1 && !mediaInfo.replay_hd && !mediaInfo.playback_list?.length) return;

    if (Array.isArray(mediaInfo.playback_list)) {
      for (const entry of mediaInfo.playback_list) {
        if (!entry || typeof entry !== 'object') continue;
        const meta = entry.meta || {};
        const play = entry.play_info || entry.playInfo || {};
        if (meta.type === 3 || play.type === 3) continue; // 排除雪碧圖
        const rawUrls = [];
        if (typeof play.url === 'string' && play.url) rawUrls.push(play.url);
        if (Array.isArray(play.urls)) {
          for (const u of play.urls) {
            if (typeof u === 'string' && u) rawUrls.push(u);
            else if (u && typeof u.url === 'string' && u.url) rawUrls.push(u.url);
          }
        }
        for (const rawUrl of rawUrls) {
          const url = normalizeUrl(rawUrl);
          if (!url) continue;
          const mime = String(play.mime || '').toLowerCase();
          const dims = parseTemplateDims(url);
          const width = Number(play.width) || dims.width || 0;
          const height = Number(play.height) || dims.height || 0;
          const label = meta.quality_label || meta.label || play.label || meta.quality_desc || '';
          const textHint = `${meta.label || ''} ${meta.quality_desc || ''} ${meta.quality_label || ''} ${play.label || ''} ${play.video_codec || ''} ${play.codecs || ''} ${url}`;
          addVideoTrack(targetTracks, {
            url,
            width,
            height,
            qualityIndex: Number(meta.quality_index) || qualityScoreFromText(textHint),
            bitrateKbps: normalizeBitrateKbps(play.bitrate),
            fps: detectFps(play.fps, textHint),
            codec: detectCodec(textHint),
            hdrKind: detectHdrKind(textHint),
            label: String(label || '').trim(),
            mime,
            isHls: isHlsUrl(url, mime),
            ext: guessVideoExt(url, 'mp4'),
            source: `${source}/playback_list`,
          });
        }
      }
    }

    const directMap = [
      ['mp4_2160p_mp4', '4K', 2160],
      ['mp4_1440p_mp4', '2K', 1440],
      ['mp4_1080p_mp4', '1080p', 1080],
      ['hevc_mp4_1080p', '1080p HEVC', 1080],
      ['mp4_720p_mp4', '720p', 720],
      ['hevc_mp4_720p', '720p HEVC', 720],
      ['h265_mp4_hd', 'HD H.265', 720],
      ['inch_5_5_mp4_hd', 'HD', 720],
      ['inch_5_mp4_hd', 'HD', 720],
      ['inch_4_mp4_hd', 'HD', 720],
      ['replay_origin_url', '直播原畫回放', 1080],
      ['replay_hd', '回放HD', 720],
      ['download_url', 'Download', 720],
      ['mp4_hd_url', 'HD', 720],
      ['stream_url_hd', 'HD', 720],
      ['mp4_sd_url', 'SD', 480],
      ['h265_mp4_ld', 'LD H.265', 360],
      ['mp4_ld_url', 'LD', 360],
      ['stream_url', 'Stream', 360],
      ['live_origin_hls_url', '直播HLS', 1080],
      ['hls_url', 'HLS', 720],
      ['stream_url_hls', 'HLS', 720],
    ];
    for (const [field, label, qIdx] of directMap) {
      const url = normalizeUrl(mediaInfo[field]);
      if (!url) continue;
      const dims = parseTemplateDims(url);
      const hint = `${field} ${label} ${url}`;
      addVideoTrack(targetTracks, {
        url,
        width: dims.width,
        height: dims.height,
        qualityIndex: qualityScoreFromText(hint) || qIdx,
        bitrateKbps: 0,
        fps: detectFps(0, hint),
        codec: detectCodec(hint),
        hdrKind: detectHdrKind(hint),
        label,
        mime: isHlsUrl(url) ? 'application/x-mpegURL' : 'video/mp4',
        isHls: isHlsUrl(url),
        ext: guessVideoExt(url, 'mp4'),
        source: `${source}/${field}`,
      });
    }

    if (mediaInfo.urls && typeof mediaInfo.urls === 'object') {
      for (const [k, val] of Object.entries(mediaInfo.urls)) {
        const raw = typeof val === 'string' ? val : val?.url;
        const url = normalizeUrl(raw);
        if (!url) continue;
        const dims = parseTemplateDims(url);
        const hint = `${k} ${url}`;
        addVideoTrack(targetTracks, {
          url,
          width: dims.width,
          height: dims.height,
          qualityIndex: qualityScoreFromText(hint) || Math.min(dims.width, dims.height),
          bitrateKbps: 0,
          fps: detectFps(0, hint),
          codec: detectCodec(hint),
          hdrKind: detectHdrKind(hint),
          label: String(k),
          mime: isHlsUrl(url) ? 'application/x-mpegURL' : 'video/mp4',
          isHls: isHlsUrl(url),
          ext: guessVideoExt(url, 'mp4'),
          source: `${source}/urls`,
        });
      }
    }

    // 補抓少數影片才有的 video_sources（字串 "1=url1&2=url2" 或 { "1": url }）
    const vs = mediaInfo.video_sources;
    if (typeof vs === 'string' && vs.includes('=')) {
      for (const seg of vs.split('&')) {
        const m = seg.trim().match(/^(\d+)=(.+)$/);
        if (!m) continue;
        const url = normalizeUrl(decodeUrlTwice(m[2]));
        if (!url) continue;
        const dims = parseTemplateDims(url);
        addVideoTrack(targetTracks, {
          url,
          width: dims.width,
          height: dims.height,
          qualityIndex: qualityScoreFromText(url) || Number(m[1]) * 240,
          bitrateKbps: 0,
          fps: detectFps(0, url),
          codec: detectCodec(url),
          hdrKind: detectHdrKind(url),
          label: `源#${m[1]}`,
          mime: isHlsUrl(url) ? 'application/x-mpegURL' : 'video/mp4',
          isHls: isHlsUrl(url),
          ext: guessVideoExt(url, 'mp4'),
          source: `${source}/video_sources`,
        });
      }
    } else if (vs && typeof vs === 'object') {
      for (const [k, val] of Object.entries(vs)) {
        const url = normalizeUrl(typeof val === 'string' ? val : val?.url || '');
        if (!url) continue;
        const dims = parseTemplateDims(url);
        addVideoTrack(targetTracks, {
          url,
          width: dims.width,
          height: dims.height,
          qualityIndex: qualityScoreFromText(url) || (Number(k) || 1) * 240,
          bitrateKbps: 0,
          fps: detectFps(0, url),
          codec: detectCodec(url),
          hdrKind: detectHdrKind(url),
          label: `源#${k}`,
          mime: isHlsUrl(url) ? 'application/x-mpegURL' : 'video/mp4',
          isHls: isHlsUrl(url),
          ext: guessVideoExt(url, 'mp4'),
          source: `${source}/video_sources`,
        });
      }
    }
  };

  const parseVisibility = (status) => {
    if (Number(status?.mblog_vip_type) === 1 || status?.is_paid === true) {
      return { type: 'vip', label: '付費/專屬' };
    }
    const vType = status?.visible?.type;
    if (vType === 0) return { type: 'public', label: '公開' };
    if (vType === 1) return { type: 'private', label: '僅自己' };
    if (vType === 6) return { type: 'friends', label: '好友圈' };
    if (vType === 10) return { type: 'fans', label: '僅粉絲' };
    if (typeof vType === 'number' && vType > 0) return { type: 'restricted', label: '受限' };
    return { type: 'unknown', label: '' };
  };

  const extractMediaFromStatusInto = (status, targetPost, source) => {
    if (!status || typeof status !== 'object' || !targetPost) return false;
    let foundAny = false;
    const vipOnly = Number(status.mblog_vip_type) === 1 || status.is_paid === true;
    if (vipOnly) targetPost.isVipOnly = true;

    // 1. 新版圖文＋影片混排 (mix_media_info.items)
    if (Array.isArray(status.mix_media_info?.items) && status.mix_media_info.items.length) {
      status.mix_media_info.items.forEach((item, idx) => {
        if (!item || typeof item !== 'object') return;
        const slideIndex = idx + 1;
        const data = item.data || item;
        const isVideo =
          item.type === 'video' ||
          String(data?.object_type || '').toLowerCase() === 'video' ||
          Boolean(data?.media_info);
        if (isVideo) {
          const mediaInfo = data.media_info || item.media_info;
          if (mediaInfo) {
            const oid = String(
              data.object_id || item.object_id || mediaInfo.object_id || extractFidFromUrl(mediaInfo.h5_url) || ''
            );
            const title =
              mediaInfo.video_title || mediaInfo.kol_title || mediaInfo.next_title || data.title || '';
            const coverUrl = extractVideoCoverUrl(mediaInfo, data.pic_info);
            const vItem = getOrCreateVideoItem(targetPost, oid, slideIndex, title, coverUrl);
            extractTracksFromMediaInfo(mediaInfo, vItem.tracks, `${source}/mix`);
            if (vItem.tracks.length) foundAny = true;
          }
        } else if (item.type === 'pic' || data?.largest || data?.mw2000 || data?.large || data?.pic_info) {
          const pid = String(item.object_id || data.pic_id || '');
          const ph = extractBestImageFromPicObj(data.pic_info || data, pid, slideIndex, vipOnly);
          if (ph) { addPhotoToPost(targetPost, ph); foundAny = true; }
          const lv = extractLiveFromPicObj(data, pid, slideIndex, `${source}/mix`);
          if (lv) { addLiveVideoToPost(targetPost, lv); foundAny = true; }
        }
      });
    }

    // 2. 標準多圖／單圖／長圖／GIF／Live Photo (pic_ids + pic_infos)
    const picInfos = status.pic_infos;
    if (picInfos && typeof picInfos === 'object') {
      const orderedIds =
        Array.isArray(status.pic_ids) && status.pic_ids.length
          ? status.pic_ids
          : Object.keys(picInfos);
      orderedIds.forEach((pid, idx) => {
        const picObj = picInfos[pid];
        if (!picObj || typeof picObj !== 'object') return;
        const slideIndex = idx + 1;
        const ph = extractBestImageFromPicObj(picObj, String(pid), slideIndex, vipOnly);
        if (ph) { addPhotoToPost(targetPost, ph); foundAny = true; }
        const lv = extractLiveFromPicObj(picObj, String(pid), slideIndex, source);
        if (lv) { addLiveVideoToPost(targetPost, lv); foundAny = true; }
      });
    } else if (Array.isArray(status.pics) && status.pics.length) {
      status.pics.forEach((picObj, idx) => {
        const slideIndex = idx + 1;
        const ph = extractBestImageFromPicObj(picObj, String(picObj?.pid || ''), slideIndex, vipOnly);
        if (ph) { addPhotoToPost(targetPost, ph); foundAny = true; }
        const lv = extractLiveFromPicObj(picObj, String(picObj?.pid || ''), slideIndex, `${source}/pics`);
        if (lv) { addLiveVideoToPost(targetPost, lv); foundAny = true; }
      });
    }

    // 2b. 舊版 status.live_photo 陣列兜底
    if (Array.isArray(status.live_photo) && status.live_photo.length) {
      status.live_photo.forEach((rawUrl, idx) => {
        const url = normalizeUrl(rawUrl);
        if (!isValidLivePhotoUrl(url)) return;
        const unwrapped = unwrapLivePhotoUrl(url);
        const fallbackUrls = unwrapped && unwrapped !== url && isValidLivePhotoUrl(unwrapped) ? [unwrapped] : [];
        addLiveVideoToPost(targetPost, {
          pid: '',
          slideIndex: idx + 1,
          url,
          fallbackUrl: fallbackUrls[0] || '',
          fallbackUrls,
          ext: guessVideoExt(url, 'mov'),
          isHd: false,
          source: `${source}/live_photo_arr`,
        });
        foundAny = true;
      });
    }

    // 3. 頂層影片／長影片／直播回放 (page_info.media_info)
    const pageInfo = status.page_info;
    if (pageInfo && typeof pageInfo === 'object' && pageInfo.media_info) {
      const objType = String(pageInfo.object_type || pageInfo.type || '').toLowerCase();
      if (!['topic', 'search', 'place', 'webpage'].includes(objType)) {
        const mi = pageInfo.media_info;
        const oid = String(
          pageInfo.object_id || mi.object_id || pageInfo.page_id || status.object_id || extractFidFromUrl(mi.h5_url) || ''
        );
        const title = mi.video_title || mi.kol_title || mi.next_title || pageInfo.page_title || pageInfo.title || '';
        const coverUrl = extractVideoCoverUrl(mi, pageInfo.page_pic ? { large: { url: pageInfo.page_pic } } : null);
        const vItem = getOrCreateVideoItem(targetPost, oid, 0, title, coverUrl);
        extractTracksFromMediaInfo(mi, vItem.tracks, source);
        if (pageInfo.video_sources || status.video_sources) {
          extractTracksFromMediaInfo({ video_sources: pageInfo.video_sources || status.video_sources }, vItem.tracks, source);
        }
        if (vItem.tracks.length) foundAny = true;
      }
    }

    return foundAny;
  };

  const ingestPlayinfoComponent = (comp, source) => {
    if (!comp || typeof comp !== 'object') return;
    const oid = String(comp.oid || extractFidFromUrl(comp.h5_url) || '').trim();
    if (!oid) return;
    if (!cache.videoByOid.has(oid)) {
      cache.videoByOid.set(oid, {
        oid,
        mid: String(comp.mid || ''),
        title: String(comp.title || ''),
        author: String(comp.nickname || comp.author || ''),
        uid: String(comp.author_id || comp.user_id || ''),
        createdAt: String(comp.date || comp.created_at || ''),
        coverUrl: normalizeUrl(comp.cover_image || ''),
        tracks: [],
      });
    }
    const entry = cache.videoByOid.get(oid);
    if (comp.title && !entry.title) entry.title = String(comp.title);
    if ((comp.nickname || comp.author) && !entry.author) entry.author = String(comp.nickname || comp.author);
    if ((comp.author_id || comp.user_id) && !entry.uid) entry.uid = String(comp.author_id || comp.user_id);
    if ((comp.date || comp.created_at) && !entry.createdAt) entry.createdAt = String(comp.date || comp.created_at);
    if (comp.cover_image && !entry.coverUrl) entry.coverUrl = normalizeUrl(comp.cover_image);
    extractTracksFromMediaInfo(comp, entry.tracks, `${source}/TVComponent`);
    sortVideoTracks(entry.tracks);

    const linkedMid = cache.oidToMid.get(oid) || (comp.mid ? String(comp.mid) : '');
    if (linkedMid) {
      const post = getOrCreatePost(linkedMid);
      if (post) {
        const vItem = getOrCreateVideoItem(post, oid, 0, entry.title, entry.coverUrl);
        entry.tracks.forEach((t) => addVideoTrack(vItem.tracks, { ...t }));
        sortVideoTracks(vItem.tracks);
      }
    }
  };

  // 被動收集相簿牆 (/ajax/profile/getImageWall) 的 pid -> mid 關聯
  const ingestImageWallList = (list) => {
    if (!Array.isArray(list)) return;
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const pid = String(item.pid || '').trim();
      const mid = String(item.mid || item.idstr || '').trim();
      if (pid && /^\d{10,}$/.test(mid)) {
        cache.pidToMid.set(pid, mid);
      }
    }
  };

  const ingestStatusObject = (status, source) => {
    if (!status || typeof status !== 'object') return;
    const rawMid = status.idstr ?? status.mid ?? status.id;
    const midStr = rawMid != null && /^\d{10,}$/.test(String(rawMid)) ? String(rawMid) : '';
    const code =
      typeof status.mblogid === 'string' && status.mblogid
        ? status.mblogid
        : typeof status.bid === 'string' && status.bid
        ? status.bid
        : '';
    if (!midStr && !code) return;

    const post = getOrCreatePost(midStr, code);
    if (!post) return;

    if (status.user && typeof status.user === 'object') {
      if (status.user.idstr || status.user.id) post.uid = String(status.user.idstr || status.user.id);
      if (status.user.screen_name) post.author = String(status.user.screen_name);
    }
    if (status.created_at) post.createdAt = String(status.created_at);

    const vis = parseVisibility(status);
    if (vis.type !== 'unknown') post.visibility = vis;

    const ownFound = extractMediaFromStatusInto(status, post, source);

    if (status.retweeted_status && typeof status.retweeted_status === 'object') {
      const rt = status.retweeted_status;
      ingestStatusObject(rt, `${source}/RT`);
      if (!ownFound) {
        const rtUser = rt.user || {};
        const rtFound = extractMediaFromStatusInto(rt, post, `${source}/RT`);
        if (rtFound) {
          post.isRepost = true;
          post.mediaOwnerUid = String(rtUser.idstr || rtUser.id || '');
          post.mediaOwnerName = String(rtUser.screen_name || '');
          post.mediaOriginMid = String(rt.idstr || rt.mid || rt.id || '');
          post.mediaOriginCode = String(rt.mblogid || rt.bid || '');
          post.mediaOriginCreatedAt = String(rt.created_at || '');
        }
      }
    }

    for (const vItem of post.videoItems) {
      if (vItem.oid && cache.videoByOid.has(vItem.oid)) {
        const tvEntry = cache.videoByOid.get(vItem.oid);
        tvEntry.tracks.forEach((t) => addVideoTrack(vItem.tracks, { ...t }));
      }
      sortVideoTracks(vItem.tracks);
    }
  };

  const walk = (node, source, seen = new WeakSet(), depth = 0) => {
    if (!node || typeof node !== 'object' || depth > 14 || seen.has(node)) return;
    seen.add(node);

    if (Array.isArray(node)) {
      if (node.length && node[0] && typeof node[0] === 'object' && node[0].pid && node[0].mid && !node[0].user) {
        ingestImageWallList(node);
        return;
      }
      for (const item of node) walk(item, source, seen, depth + 1);
      return;
    }

    if (node.Component_Play_Playinfo && typeof node.Component_Play_Playinfo === 'object') {
      ingestPlayinfoComponent(node.Component_Play_Playinfo, source);
    }
    if (node.video_detail_vo && typeof node.video_detail_vo === 'object') {
      ingestStatusObject(node.video_detail_vo, source);
    }

    const looksLikeStatus =
      (typeof node.mblogid === 'string' || typeof node.bid === 'string' || /^\d{14,22}$/.test(String(node.idstr || node.mid || ''))) &&
      (node.pic_infos || node.pic_ids || node.pics || node.mix_media_info || node.page_info || node.retweeted_status || node.live_photo || node.user);

    if (looksLikeStatus) {
      ingestStatusObject(node, source);
      return;
    }

    for (const [k, val] of Object.entries(node)) {
      if (k === 'comments' || k === 'hot_comments' || k === 'root_comments') continue;
      if (val && typeof val === 'object') walk(val, source, seen, depth + 1);
    }
  };

  const hasMediaHint = (txt) =>
    Boolean(
      txt &&
        (txt.includes('"pic_infos"') ||
          txt.includes('"mix_media_info"') ||
          txt.includes('"playback_list"') ||
          txt.includes('"media_info"') ||
          txt.includes('"Component_Play_Playinfo"') ||
          txt.includes('"mp4_hd_url"') ||
          txt.includes('"stream_url_hd"') ||
          txt.includes('"stream_url"') ||
          txt.includes('"video_detail_vo"') ||
          txt.includes('"live_photo"') ||
          txt.includes('"mblogid"') ||
          (txt.includes('"pid"') && txt.includes('"mid"')))
    );

  const ingestObject = (obj, source) => {
    if (!obj || typeof obj !== 'object') return;
    walk(obj, source);
    scheduleUiUpdate();
  };

  const ingestText = (txt, source) => {
    if (!hasMediaHint(txt)) return;
    try {
      ingestObject(JSON.parse(txt), source);
    } catch {}
  };

  // ====== 純被動旁聽微博自身的 fetch / XHR 回應 + 播放器 DOM 兜底 ======
  const isWeiboApi = (u) => {
    const s = String(u || '');
    if (!s) return false;
    if (/\/ajax\/(?:log|message|side\/hotSearch|feed\/unreadcount)/i.test(s)) return false;
    return /\/ajax\/|\/tv\/api\/component|\/statuses\/show|\/api\/container\/getIndex|\/wblive\/room\/show_pc_live/i.test(s);
  };

  const hookNetworkPassive = () => {
    const origFetch = pageWin.fetch;
    if (typeof origFetch === 'function') {
      pageWin.fetch = function (...args) {
        const p = origFetch.apply(this, args);
        try {
          const req = args[0];
          const url = typeof req === 'string' ? req : req?.url || '';
          if (isWeiboApi(url)) {
            p.then((res) => {
              if (!res || !res.ok) return;
              res.clone().text().then((txt) => ingestText(txt, 'Fetch')).catch(() => {});
            }).catch(() => {});
          }
        } catch {}
        return p;
      };
    }

    const XHR = pageWin.XMLHttpRequest;
    if (XHR?.prototype) {
      const origOpen = XHR.prototype.open;
      const origSend = XHR.prototype.send;
      XHR.prototype.open = function (method, url, ...rest) {
        this.__wbTrackUrl = typeof url === 'string' ? url : String(url || '');
        return origOpen.call(this, method, url, ...rest);
      };
      XHR.prototype.send = function (...args) {
        if (isWeiboApi(this.__wbTrackUrl)) {
          this.addEventListener('load', () => {
            try {
              if (this.status < 200 || this.status >= 300) return;
              if (this.responseType === 'json') ingestObject(this.response, 'XHR');
              else if (!this.responseType || this.responseType === 'text') ingestText(this.responseText, 'XHR');
            } catch {}
          });
        }
        return origSend.apply(this, args);
      };
    }
  };
  if (!IS_BG_VIEWER_TAB) hookNetworkPassive();

  // ====== 動態瀑布牆卡片純被動偵測（首頁／個人主頁／分組・搜尋頁免放大）======
  // 微博使用 vue-recycle-scroller 虛擬捲動，<article> 節點會被回收重複利用，
  // 因此切勿在 DOM 節點上快取舊貼文 ID，每次偵測都必須即時從 DOM 解析。
  let hoveredFeedCard = null;
  let lastFeedCardSig = '';

  const isElementVisibleInViewport = (el) => {
    if (!el || !el.isConnected) return null;
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    const rect = el.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    if (rect.bottom <= 0 || rect.top >= vh || rect.right <= 0 || rect.left >= vw) return null;
    const st = getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return null;
    const scrollerItem = el.closest?.('.vue-recycle-scroller__item-view');
    if (scrollerItem && scrollerItem !== el) {
      const ost = getComputedStyle(scrollerItem);
      if (ost.display === 'none' || ost.visibility === 'hidden' || Number(ost.opacity) === 0) return null;
    }
    return rect;
  };

  const parseArticleMeta = (articleEl) => {
    const meta = {
      uid: '', code: '', mid: '', author: '', createdAt: '',
      origUid: '', origCode: '', origMid: '', origAuthor: '', origCreatedAt: '',
      oid: '', isRepost: false,
    };
    if (!articleEl) return meta;

    const linkMetaFromScope = (scope) => {
      const out = { uid: '', code: '', mid: '' };
      if (!scope) return out;
      for (const a of scope.querySelectorAll('a[href]')) {
        const hrefs = [a.getAttribute?.('href') || '', a.href || ''];
        for (const href of hrefs) {
          if (!href || href.includes('/u/')) continue;
          const sm = href.match(/weibo\.com\/(\d{5,})\/([A-Za-z0-9]{6,25})(?:[/?#]|$)/);
          if (sm) {
            out.uid = sm[1];
            out.code = sm[2];
            out.mid = /^\d{12,}$/.test(out.code) ? out.code : cache.codeToMid.get(out.code) || mblogidToMid(out.code);
            return out;
          }
          const dm = href.match(/\/(?:detail|status)\/(\d{12,})/);
          if (dm) {
            out.mid = dm[1];
            out.code = midToMblogid(out.mid);
            return out;
          }
        }
      }
      return out;
    };

    const authorMetaFromScope = (scope) => {
      const out = { uid: '', author: '' };
      if (!scope) return out;
      const ariaEl = scope.querySelector('a[aria-label]');
      if (ariaEl) {
        out.author = (ariaEl.getAttribute?.('aria-label') || ariaEl.textContent || '').trim();
        const hm = (ariaEl.getAttribute?.('href') || ariaEl.href || '').match(/\/u\/(\d{5,})/);
        if (hm) out.uid = hm[1];
        const uc = (ariaEl.getAttribute?.('usercard') || '').trim();
        if (!out.uid && /^\d{5,}$/.test(uc)) out.uid = uc;
      }
      if (!out.uid) {
        for (const sel of ['a[usercard]', 'a[href*="/u/"]']) {
          const el = scope.querySelector(sel);
          if (!el) continue;
          const hm = (el.getAttribute?.('href') || el.href || '').match(/\/u\/(\d{5,})/);
          if (hm) { out.uid = hm[1]; break; }
          const uc = (el.getAttribute?.('usercard') || '').trim();
          if (/^\d{5,}$/.test(uc)) { out.uid = uc; break; }
        }
      }
      if (!out.author) {
        const nameEl = scope.querySelector('a[href*="/u/"]');
        if (nameEl) {
          const t = (nameEl.getAttribute?.('aria-label') || nameEl.textContent || '').trim();
          if (t && t.length <= 40) out.author = t;
        }
      }
      return out;
    };

    const createdAtFromScope = (scope) => {
      if (!scope) return '';
      for (const a of scope.querySelectorAll('a[title]')) {
        const t = (a.getAttribute?.('title') || '').trim();
        if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}/.test(t)) return t;
      }
      return '';
    };

    const header = articleEl.querySelector('header') || articleEl;
    const mainLink = linkMetaFromScope(header);
    meta.uid = mainLink.uid;
    meta.code = mainLink.code;
    meta.mid = mainLink.mid;
    const mainAuthor = authorMetaFromScope(header);
    meta.author = mainAuthor.author;
    if (!meta.uid && mainAuthor.uid) meta.uid = mainAuthor.uid;
    meta.createdAt = createdAtFromScope(header);

    // 僅在明確的轉發區塊內解析原博資訊，避免誤抓底部轉發按鈕或內文提及
    const retweetEl = articleEl.querySelector('.retweet, .wbpro-feed-reText');
    if (retweetEl) {
      meta.isRepost = true;
      const origLink = linkMetaFromScope(retweetEl);
      const origAuthor = authorMetaFromScope(retweetEl);
      meta.origUid = origLink.uid || origAuthor.uid;
      meta.origCode = origLink.code;
      meta.origMid = origLink.mid;
      meta.origAuthor = origAuthor.author;
      meta.origCreatedAt = createdAtFromScope(retweetEl);
    }

    for (const a of articleEl.querySelectorAll('a[href*="/tv/show/1034:"], a[href*="video.weibo.com/show?fid=1034:"]')) {
      const oid = extractFidFromUrl(a.getAttribute?.('href') || a.href || '');
      if (oid) {
        meta.oid = oid;
        break;
      }
    }
    return meta;
  };

  const extractFeedCardInfo = (articleEl) => {
    if (!articleEl) return null;
    const meta = parseArticleMeta(articleEl);
    const { mid, code, oid, origMid, origCode } = meta;
    const makeSig = (photos = []) => mid || code || oid || origMid || photos[0]?.pid || '';

    let matchedPost = null;
    const midCandidates = [
      mid,
      code ? cache.codeToMid.get(code) : '',
      origMid,
      origCode ? cache.codeToMid.get(origCode) : '',
    ];
    for (const candMid of midCandidates) {
      if (candMid && cache.postsByMid.has(candMid)) {
        matchedPost = cache.postsByMid.get(candMid);
        break;
      }
    }
    const videoByOidHit = oid ? cache.videoByOid.get(oid) || null : null;
    let passiveHit = null;
    for (const key of [mid, code, oid, origMid, origCode]) {
      if (key && cache.passiveVideoUrls.has(key)) {
        const arr = cache.passiveVideoUrls.get(key);
        if (arr?.length) {
          passiveHit = arr;
          break;
        }
      }
    }
    const matchedHasMedia = Boolean(
      matchedPost &&
      (matchedPost.photos?.length ||
        matchedPost.liveVideos?.length ||
        matchedPost.videoItems?.some((v) => v.tracks.length > 0))
    );
    if (matchedHasMedia || videoByOidHit || passiveHit) {
      return {
        articleEl,
        ...meta,
        matchedPost,
        domPhotos: [],
        domLiveVideos: [],
        domVideoTracks: [],
        hasDomVideoShell: Boolean(videoByOidHit || passiveHit),
        sig: makeSig(),
      };
    }

    const inExcludedZone = (el) =>
      Boolean(el?.closest?.('header, footer') || el?.closest?.(`#${PANEL_ROOT_ID}`));

    const domPhotos = [];
    const seenPhotoKeys = new Set();
    for (const img of articleEl.querySelectorAll('.picture img, .woo-picture-main img, .wbpro-feed-content img, .retweet img')) {
      if (inExcludedZone(img)) continue;
      const rawSrc = img.currentSrc || img.src || img.getAttribute?.('data-src') || '';
      const normSrc = normalizeUrl(rawSrc);
      if (!normSrc) continue;
      let host = '';
      try {
        host = new URL(normSrc).hostname.toLowerCase();
      } catch {
        continue;
      }
      if (!/(^|\.)sinaimg\.cn$/i.test(host) && !/(^|\.)sina\.cn$/i.test(host)) continue;
      if (isAvatarOrNonContentImg(normSrc)) continue;
      const rect = img.getBoundingClientRect?.();
      const w = Number(img.naturalWidth) || Number(rect?.width) || 0;
      const h = Number(img.naturalHeight) || Number(rect?.height) || 0;
      if (Math.max(w, h) > 0 && Math.max(w, h) <= 32) continue;
      const largeUrl = toLargeUrl(normSrc);
      if (!largeUrl || !/^https:\/\//i.test(largeUrl)) continue;
      const pid = pidFromImageUrl(largeUrl);
      const dedupKey = pid || urlPathname(largeUrl);
      if (dedupKey && seenPhotoKeys.has(dedupKey)) continue;
      if (dedupKey) seenPhotoKeys.add(dedupKey);
      const ext = guessImageExt(largeUrl);
      const isGif = ext === 'gif';
      const ratio = w > 0 && h > 0 ? h / w : 0;
      domPhotos.push({
        pid,
        slideIndex: domPhotos.length + 1,
        url: largeUrl,
        oslargeUrl: isGif ? '' : toOslargeUrl(largeUrl),
        hdApiUrl: !isGif && pid ? `https://weibo.com/ajax/common/download?pid=${encodeURIComponent(pid)}` : '',
        width: w,
        height: h,
        ext,
        isGif,
        isLive: false,
        isLong: ratio >= 2.2 || (w > 0 && h > 0 && w / h >= 2.8),
        aspectRatio: ratio ? Number(ratio.toFixed(2)) : 0,
      });
    }

    const domLiveVideos = [];
    const seenLiveUrls = new Set();
    for (const a of articleEl.querySelectorAll('a[href*="livephoto="]')) {
      if (inExcludedZone(a)) continue;
      const rawUrl = normalizeUrl(a.getAttribute?.('href') || a.href || '');
      if (!rawUrl || !isValidLivePhotoUrl(rawUrl)) continue;
      if (seenLiveUrls.has(rawUrl)) continue;
      seenLiveUrls.add(rawUrl);
      const unwrapped = unwrapLivePhotoUrl(rawUrl);
      const fallbackUrls = unwrapped && unwrapped !== rawUrl && isValidLivePhotoUrl(unwrapped) ? [unwrapped] : [];
      const holder = a.closest?.('.woo-picture-main, .picture') || articleEl;
      const nearImg = holder?.querySelector?.('img');
      domLiveVideos.push({
        pid: nearImg ? pidFromImageUrl(normalizeUrl(nearImg.currentSrc || nearImg.src || '')) : '',
        slideIndex: domLiveVideos.length + 1,
        url: rawUrl,
        fallbackUrl: fallbackUrls[0] || '',
        fallbackUrls,
        ext: guessVideoExt(rawUrl, 'mov'),
        isHd: false,
        source: 'DOM/livephoto',
      });
    }

    const domVideoTracks = [];
    const seenVideoUrls = new Set();
    for (const videoEl of articleEl.querySelectorAll('video')) {
      if (inExcludedZone(videoEl)) continue;
      if (videoEl.closest?.('.woo-picture-main, .picture')) continue;
      const raw = videoEl.currentSrc || videoEl.src || videoEl.querySelector?.('source[src]')?.src || '';
      const url = normalizeUrl(raw);
      if (!url || /livephoto=/i.test(url) || !isDirectVideoUrl(url)) continue;
      if (seenVideoUrls.has(url)) continue;
      seenVideoUrls.add(url);
      const dims = parseTemplateDims(url);
      domVideoTracks.push({
        url,
        width: Number(videoEl.videoWidth) || dims.width || 0,
        height: Number(videoEl.videoHeight) || dims.height || 0,
        qualityIndex: qualityScoreFromText(url) || Math.min(Number(videoEl.videoWidth) || dims.width || 0, Number(videoEl.videoHeight) || dims.height || 0),
        bitrateKbps: 0,
        fps: detectFps(0, url),
        codec: detectCodec(url),
        hdrKind: detectHdrKind(url),
        label: '播放器直連',
        mime: isHlsUrl(url) ? 'application/x-mpegURL' : 'video/mp4',
        isHls: isHlsUrl(url),
        ext: guessVideoExt(url, 'mp4'),
        source: 'DOM/Video',
      });
    }
    sortVideoTracks(domVideoTracks);

    const hasDomVideoShell = Boolean(
      domVideoTracks.length || oid || articleEl.querySelector('.video-js, .wbpv-tech')
    );

    if (!domPhotos.length && !domLiveVideos.length && !domVideoTracks.length && !hasDomVideoShell) {
      return null;
    }
    return {
      articleEl,
      ...meta,
      matchedPost,
      domPhotos,
      domLiveVideos,
      domVideoTracks,
      hasDomVideoShell,
      sig: makeSig(domPhotos),
    };
  };

  const detectActiveFeedCard = () => {
    try {
      if (hoveredFeedCard && isElementVisibleInViewport(hoveredFeedCard)) {
        const hit = extractFeedCardInfo(hoveredFeedCard);
        if (hit) return hit;
      }
      const vh = window.innerHeight || 720;
      const focusY = vh * 0.38;
      let best = null;
      let bestScore = Infinity;
      for (const el of document.querySelectorAll('article')) {
        if (el.closest?.(`#${PANEL_ROOT_ID}`)) continue;
        const rect = isElementVisibleInViewport(el);
        if (!rect) continue;
        const info = extractFeedCardInfo(el);
        if (!info) continue;
        let dist = Math.abs((rect.top + rect.bottom) / 2 - focusY);
        if (rect.top <= focusY && focusY <= rect.bottom) dist *= 0.35;
        if (dist < bestScore) {
          bestScore = dist;
          best = info;
        }
      }
      return best;
    } catch {
      return null;
    }
  };

  // 被動兜底：監聽目前頁面 <video> 載入直連（僅作為無 API 軌道時備援，零額外請求）
  const recordPassiveVideoFromElement = (videoEl) => {
    if (!videoEl || videoEl.tagName !== 'VIDEO') return;
    const raw = videoEl.currentSrc || videoEl.src || videoEl.querySelector('source[src]')?.src || '';
    // 排除 Live Photo 懸停預覽影片，避免汙染一般影片快取
    if (videoEl.closest('.woo-picture-main, .picture') || /livephoto=/i.test(raw)) return;
    const url = normalizeUrl(raw);
    if (!url || !isDirectVideoUrl(url)) return;
    const pageId = getPageIdentity();
    let key = '';
    if (pageId.kind === 'status' || pageId.kind === 'tv') {
      key = pageId.mid || pageId.code || pageId.oid;
    } else {
      const art = videoEl.closest?.('article');
      if (!art) return;
      const meta = parseArticleMeta(art);
      key = meta.mid || meta.code || meta.oid || meta.origMid || meta.origCode;
    }
    if (!key) return;
    const arr = cache.passiveVideoUrls.get(key) || [];
    const dims = parseTemplateDims(url);
    addVideoTrack(arr, {
      url,
      width: Number(videoEl.videoWidth) || dims.width || 0,
      height: Number(videoEl.videoHeight) || dims.height || 0,
      qualityIndex: qualityScoreFromText(url) || Math.min(Number(videoEl.videoWidth) || dims.width || 0, Number(videoEl.videoHeight) || dims.height || 0),
      bitrateKbps: 0,
      fps: detectFps(0, url),
      codec: detectCodec(url),
      hdrKind: detectHdrKind(url),
      label: '播放器直連',
      mime: isHlsUrl(url) ? 'application/x-mpegURL' : 'video/mp4',
      isHls: isHlsUrl(url),
      ext: guessVideoExt(url, 'mp4'),
      source: 'DOM/Video',
    });
    sortVideoTracks(arr);
    cache.passiveVideoUrls.set(key, arr);
    scheduleUiUpdate();
  };

  // 被動掃描頁面內嵌 <script>（針對直開詳情頁 SSR 資料）
  const scanInlineScriptsOnce = () => {
    try {
      for (const s of document.scripts) {
        const txt = s.textContent || '';
        if (txt.length > 50 && txt.length < 5000000 && hasMediaHint(txt)) {
          const m = txt.match(/\$render_data\s*=\s*(\[[\s\S]*?\])\s*\[0\]/);
          if (m) ingestText(m[1], 'InlineSSR');
          else if (txt.trim().startsWith('{')) ingestText(txt, 'InlineJSON');
        }
      }
    } catch {}
  };

  // ====== 目前頁面解析、相簿大圖燈箱偵測與 DOM 備援資訊 ======
  const getPageIdentity = () => {
    const path = location.pathname;
    // 1. https://weibo.com/1234567890/ExampleCode
    let m = path.match(/^\/(\d{5,})\/([A-Za-z0-9]{6,25})(?:\/|$)/);
    if (m) {
      const uid = m[1];
      const code = m[2];
      const mid = /^\d{12,}$/.test(code) ? code : cache.codeToMid.get(code) || mblogidToMid(code);
      return { kind: 'status', uid, code, mid, oid: '' };
    }
    // 2. https://weibo.com/detail/5000000000000000 or /status/xxx (含 m.weibo.cn)
    m = path.match(/^\/(?:detail|status)\/([A-Za-z0-9]{6,25})(?:\/|$)/i);
    if (m) {
      const raw = m[1];
      const isNum = /^\d{12,}$/.test(raw);
      const mid = isNum ? raw : cache.codeToMid.get(raw) || mblogidToMid(raw);
      const code = isNum ? midToMblogid(raw) : raw;
      return { kind: 'status', uid: '', code, mid, oid: '' };
    }
    // 3. https://weibo.com/tv/show/1034:xxx or https://video.weibo.com/show?fid=1034:xxx
    m = path.match(/^\/tv\/show\/(1034:[A-Za-z0-9_-]+)/i);
    if (m) {
      const oid = m[1];
      const mid = cache.oidToMid.get(oid) || '';
      return { kind: 'tv', uid: '', code: mid ? midToMblogid(mid) : '', mid, oid };
    }
    if (/video\.weibo\.com$/i.test(location.hostname)) {
      const fid = new URLSearchParams(location.search).get('fid') || '';
      if (/^1034:[A-Za-z0-9_-]+$/i.test(fid)) {
        const mid = cache.oidToMid.get(fid) || '';
        return { kind: 'tv', uid: '', code: mid ? midToMblogid(mid) : '', mid, oid: fid };
      }
    }
    const profileM = path.match(/^\/u\/(\d{5,})/);
    return { kind: 'other', uid: profileM ? profileM[1] : '', code: '', mid: '', oid: '' };
  };

  const getProfileAuthorFromDom = () => {
    try {
      const nameEl = document.querySelector('[class*="ProfileHeader_name"], .woo-nickname, header a[aria-label]');
      const t = (nameEl?.getAttribute?.('aria-label') || nameEl?.textContent || '').trim();
      if (t && t.length <= 40) return t;
      const m = (document.title || '').match(/^(.+?)(?:的微博|的主页)/);
      if (m) return m[1].trim();
    } catch {}
    return '';
  };

  // 相簿頁／動態頁點開大圖燈箱偵測（不對相簿縮圖注入按鈕，點開大圖才彈出面板到前景）
  const detectActiveLightbox = () => {
    try {
      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 720;
      const imgs = document.querySelectorAll('img[src*="sinaimg.cn"], img[src*="sina.cn"]');
      let best = null;
      let bestArea = 0;

      for (const img of imgs) {
        if (!img.src || isAvatarOrNonContentImg(img.src)) continue;
        if (img.closest(`#${PANEL_ROOT_ID}`)) continue;

        const rect = img.getBoundingClientRect();
        if (rect.width < 180 || rect.height < 180) continue;
        if (rect.bottom <= 0 || rect.top >= vh || rect.right <= 0 || rect.left >= vw) continue;

        // 確認位於前景燈箱／對話框／全螢幕預覽層
        let overlayEl = img.closest(
          '[role="dialog"], .woo-modal-main, .woo-dialog-main, .pswp, [class*="modal"], [class*="Modal"], [class*="viewer"], [class*="Viewer"], [class*="preview"], [class*="Preview"], [class*="lightbox"], [class*="Lightbox"]'
        );
        if (!overlayEl) {
          let p = img.parentElement;
          for (let depth = 0; p && depth < 8; depth++, p = p.parentElement) {
            const st = getComputedStyle(p);
            if (st.position === 'fixed' && st.display !== 'none' && st.visibility !== 'hidden') {
              const pr = p.getBoundingClientRect();
              if (pr.width >= vw * 0.4 && pr.height >= vh * 0.4) {
                overlayEl = p;
                break;
              }
            }
          }
        }
        if (!overlayEl) continue;
        const ost = getComputedStyle(overlayEl);
        if (ost.display === 'none' || ost.visibility === 'hidden' || Number(ost.opacity) === 0) continue;

        const area = rect.width * rect.height;
        if (area > bestArea) {
          bestArea = area;
          best = { img, overlayEl };
        }
      }

      if (!best) return null;

      const src = normalizeUrl(best.img.currentSrc || best.img.src);
      const pid = pidFromImageUrl(src);
      let mid = (pid && cache.pidToMid.get(pid)) || '';
      let uid = '';
      let code = '';

      // 嘗試從燈箱內的原文連結提取 uid/code/mid
      const links = best.overlayEl.querySelectorAll('a[href]');
      for (const a of links) {
        const href = a.href || '';
        const sm = href.match(/weibo\.com\/(\d{5,})\/([A-Za-z0-9]{6,25})(?:[/?#]|$)/);
        if (sm && !href.includes('/u/')) {
          uid = sm[1];
          code = sm[2];
          mid = mid || mblogidToMid(code);
          break;
        }
        const dm = href.match(/\/(?:detail|status)\/(\d{12,})/);
        if (dm) {
          mid = dm[1];
          code = code || midToMblogid(mid);
          break;
        }
      }

      return {
        src,
        pid,
        mid,
        uid,
        code: code || (mid ? midToMblogid(mid) : ''),
        width: Number(best.img.naturalWidth) || 0,
        height: Number(best.img.naturalHeight) || 0,
      };
    } catch {
      return null;
    }
  };

  const getDomFallbackInfo = (pageId) => {
    const info = { author: '', uid: pageId.uid || '', mid: pageId.mid || '', visLabel: '', createdAt: '' };
    if (pageId.kind !== 'status') return info;
    try {
      const ta = document.querySelector('textarea[id^="comment-textarea-"]');
      if (ta) {
        const tm = ta.id.match(/comment-textarea-(\d{12,})/);
        if (tm && !info.mid) info.mid = tm[1];
      }
      const article = document.querySelector('article');
      if (article) {
        const headerLink = article.querySelector('header a[aria-label]');
        if (headerLink) {
          info.author = headerLink.getAttribute('aria-label') || '';
          const hm = (headerLink.getAttribute('href') || '').match(/\/u\/(\d{5,})/);
          if (hm && !info.uid) info.uid = hm[1];
        }
        const visEl = article.querySelector('span[class*="_title_"]');
        if (visEl) info.visLabel = (visEl.textContent || '').trim();
        const timeLinks = article.querySelectorAll('header a[title], .from a[title]');
        for (const tl of timeLinks) {
          const tt = (tl.getAttribute('title') || '').trim();
          if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}/.test(tt)) {
            info.createdAt = tt;
            break;
          }
        }
      }
    } catch {}
    return info;
  };

  const getCleanUrl = (pageId, post, lightbox = null, feedCard = null) => {
    if (pageId.kind === 'tv' && pageId.oid) return `https://weibo.com/tv/show/${pageId.oid}`;
    const uid = post?.mediaOwnerUid || feedCard?.origUid || post?.uid || feedCard?.uid || lightbox?.uid || pageId.uid;
    const code = post?.mediaOriginCode || feedCard?.origCode || post?.code || feedCard?.code || lightbox?.code || pageId.code;
    const mid = post?.mediaOriginMid || feedCard?.origMid || post?.mid || feedCard?.mid || lightbox?.mid || pageId.mid;
    if (uid && code) return `https://weibo.com/${uid}/${code}`;
    if (mid && /^\d{10,}$/.test(mid)) return `https://weibo.com/detail/${mid}`;
    if (code) return `https://weibo.com/detail/${code}`;
    if (feedCard?.oid) return `https://weibo.com/tv/show/${feedCard.oid}`;
    return `${location.origin}${location.pathname}`;
  };

  const getCurrentMediaBundle = () => {
    const pageId = getPageIdentity();
    let post = null;
    let lightbox = null;
    let isLightbox = false;
    let feedCard = null;
    let isFeedCard = false;

    if (pageId.kind === 'status') {
      if (pageId.mid && cache.postsByMid.has(pageId.mid)) {
        post = cache.postsByMid.get(pageId.mid);
      } else if (pageId.code && cache.codeToMid.has(pageId.code)) {
        post = cache.postsByMid.get(cache.codeToMid.get(pageId.code)) || null;
      }
    } else if (pageId.kind === 'tv') {
      if (pageId.mid && cache.postsByMid.has(pageId.mid)) {
        post = cache.postsByMid.get(pageId.mid);
      } else if (pageId.oid && cache.videoByOid.has(pageId.oid)) {
        const tv = cache.videoByOid.get(pageId.oid);
        post = {
          mid: tv.mid || pageId.oid,
          code: pageId.oid.replace(/^1034:/, ''),
          uid: tv.uid,
          author: tv.author,
          mediaOwnerUid: tv.uid,
          mediaOwnerName: tv.author,
          mediaOriginMid: '',
          mediaOriginCode: '',
          mediaOriginCreatedAt: '',
          isRepost: false,
          visibility: { type: 'public', label: '公開' },
          isVipOnly: false,
          createdAt: tv.createdAt || '',
          photos: [],
          liveVideos: [],
          videoItems: [{ oid: tv.oid, slideIndex: 0, title: tv.title, coverUrl: tv.coverUrl || '', tracks: tv.tracks }],
        };
      }
    } else {
      // 相簿頁／主頁／搜尋頁：Priority 1 燈箱；Priority 2 動態瀑布牆卡片
      lightbox = detectActiveLightbox();
      if (lightbox) {
        isLightbox = true;
        if (lightbox.mid && cache.postsByMid.has(lightbox.mid)) {
          post = cache.postsByMid.get(lightbox.mid);
        } else if (lightbox.code && cache.codeToMid.has(lightbox.code)) {
          post = cache.postsByMid.get(cache.codeToMid.get(lightbox.code)) || null;
        }
      }
      if (!lightbox) {
        feedCard = detectActiveFeedCard();
        if (feedCard) {
          isFeedCard = true;
          const feedMidCandidates = [
            feedCard.mid,
            feedCard.code ? cache.codeToMid.get(feedCard.code) : '',
            feedCard.origMid,
            feedCard.origCode ? cache.codeToMid.get(feedCard.origCode) : '',
          ];
          for (const candMid of feedMidCandidates) {
            if (candMid && cache.postsByMid.has(candMid)) {
              post = cache.postsByMid.get(candMid);
              break;
            }
          }
          if (!post && feedCard.matchedPost && (
            feedCard.matchedPost.photos?.length ||
            feedCard.matchedPost.liveVideos?.length ||
            feedCard.matchedPost.videoItems?.some((v) => v.tracks.length > 0)
          )) {
            post = feedCard.matchedPost;
          }
          if (!post && feedCard.oid && cache.videoByOid.has(feedCard.oid)) {
            const tv = cache.videoByOid.get(feedCard.oid);
            post = {
              mid: tv.mid || feedCard.oid,
              code: feedCard.oid.replace(/^1034:/, ''),
              uid: tv.uid,
              author: tv.author,
              mediaOwnerUid: tv.uid,
              mediaOwnerName: tv.author,
              mediaOriginMid: '',
              mediaOriginCode: '',
              mediaOriginCreatedAt: '',
              isRepost: false,
              visibility: { type: 'public', label: '公開' },
              isVipOnly: false,
              createdAt: tv.createdAt || '',
              photos: [],
              liveVideos: [],
              videoItems: [{ oid: tv.oid, slideIndex: 0, title: tv.title, coverUrl: tv.coverUrl || '', tracks: tv.tracks }],
            };
          }
        }
      }
    }

    if (post) {
      for (const vItem of post.videoItems) {
        if (vItem.oid && cache.videoByOid.has(vItem.oid)) {
          cache.videoByOid.get(vItem.oid).tracks.forEach((t) => addVideoTrack(vItem.tracks, { ...t }));
        }
        sortVideoTracks(vItem.tracks);
      }
    }

    const domFb = getDomFallbackInfo(pageId);
    const author =
      post?.mediaOwnerName ||
      post?.author ||
      feedCard?.origAuthor ||
      feedCard?.author ||
      domFb.author ||
      (isLightbox ? getProfileAuthorFromDom() : '') ||
      '';
    const uid = post?.mediaOwnerUid || post?.uid || lightbox?.uid || feedCard?.origUid || feedCard?.uid || domFb.uid || '';
    const code =
      post?.mediaOriginCode ||
      post?.code ||
      lightbox?.code ||
      feedCard?.origCode ||
      feedCard?.code ||
      pageId.code ||
      (pageId.oid ? pageId.oid.replace(/^1034:/, '') : '') ||
      (feedCard?.oid ? feedCard.oid.replace(/^1034:/, '') : '') ||
      (lightbox?.pid ? lightbox.pid.slice(0, 12) : '');
    const createdAt = post?.mediaOriginCreatedAt || post?.createdAt || feedCard?.origCreatedAt || feedCard?.createdAt || domFb.createdAt || '';

    let photos = post?.photos || [];
    let liveVideos = post?.liveVideos || [];
    let videoItems = (post?.videoItems || []).filter((v) => v.tracks.length > 0);

    // 若處於相簿大圖燈箱且原博尚未進快取，以燈箱大圖建立即時單圖 Bundle
    if (isLightbox && !photos.length && lightbox?.src) {
      const largeUrl = toLargeUrl(lightbox.src);
      const ext = guessImageExt(largeUrl);
      const isGif = ext === 'gif';
      const ratio = lightbox.width > 0 && lightbox.height > 0 ? lightbox.height / lightbox.width : 0;
      photos = [
        {
          pid: lightbox.pid,
          slideIndex: 1,
          url: largeUrl,
          oslargeUrl: isGif ? '' : toOslargeUrl(largeUrl),
          hdApiUrl: !isGif && lightbox.pid ? `https://weibo.com/ajax/common/download?pid=${encodeURIComponent(lightbox.pid)}` : '',
          width: lightbox.width,
          height: lightbox.height,
          ext,
          isGif,
          isLive: false,
          isLong: ratio >= 2.2 || (lightbox.width > 0 && lightbox.height > 0 && lightbox.width / lightbox.height >= 2.8),
          aspectRatio: ratio ? Number(ratio.toFixed(2)) : 0,
        },
      ];
    }

    // 動態卡片 DOM 備援媒體（僅當 API 快取未命中完整貼文時掛上）
    if (isFeedCard && !post) {
      photos = feedCard.domPhotos || [];
      liveVideos = feedCard.domLiveVideos || [];
      if (feedCard.domVideoTracks?.length) {
        videoItems = [{ oid: feedCard.oid || '', slideIndex: 0, title: '', coverUrl: '', tracks: feedCard.domVideoTracks }];
      }
    }

    // 播放器 DOM 被動影片兜底（僅當 API 未抓到任何影片軌時掛上）
    if (!videoItems.length && (pageId.kind === 'status' || pageId.kind === 'tv' || isFeedCard)) {
      const pKey = pageId.mid || pageId.code || pageId.oid || feedCard?.mid || feedCard?.code || feedCard?.oid || feedCard?.origMid || feedCard?.origCode || '';
      let domTracks = pKey ? cache.passiveVideoUrls.get(pKey) : null;
      if (!domTracks?.length) {
        for (const candKey of [feedCard?.mid, feedCard?.code, feedCard?.oid, feedCard?.origMid, feedCard?.origCode]) {
          if (candKey && cache.passiveVideoUrls.has(candKey)) {
            const arr = cache.passiveVideoUrls.get(candKey);
            if (arr?.length) {
              domTracks = arr;
              break;
            }
          }
        }
      }
      if (domTracks?.length) {
        videoItems = [{ oid: pageId.oid || feedCard?.oid || '', slideIndex: 0, title: '', coverUrl: '', tracks: domTracks }];
      }
    }

    const totalCached = cache.postsByMid.size + cache.videoByOid.size;

    return {
      pageId,
      post,
      domFb,
      lightbox,
      isLightbox,
      feedCard,
      isFeedCard,
      lightboxMid: lightbox?.mid || '',
      author,
      uid,
      code,
      createdAt,
      photos,
      liveVideos,
      videoItems,
      totalCached,
    };
  };

  // ====== 手動單次 API 查詢（附冷卻、單篇去重與自動熔斷）======
  const isRestrictedRedirect = (url) => {
    try {
      const u = new URL(url, location.origin);
      return (
        /(?:passport\.weibo\.com|login\.sina\.com)/i.test(u.hostname) ||
        /^\/(?:login|visitor|security|captcha)/i.test(u.pathname)
      );
    } catch {
      return false;
    }
  };

  const hasRestrictionSignal = (obj) => {
    if (!obj || typeof obj !== 'object') return false;
    if (obj.ok === -100) return true;
    const msg = `${obj.msg || ''} ${obj.message || ''} ${obj.error || ''}`.toLowerCase();
    return /login|登入|登录|验证|驗證|频繁|頻繁|风控|風控|limit|captcha/i.test(msg);
  };

  const tripApiBreaker = (reason) => {
    apiState.blocked = true;
    apiState.blockReason = reason;
    updateUi();
    showToast(`⛔ 熔斷保護觸發（${reason}）：本次已停用手動查 API，請先確認微博登入狀態且勿重試`, true, 9000);
  };

  const gmFetchJson = (method, url, body = null, headers = {}) =>
    new Promise((resolve, reject) => {
      if (typeof GM_xmlhttpRequest !== 'function') {
        reject(new Error('不支援 GM_xmlhttpRequest'));
        return;
      }
      GM_xmlhttpRequest({
        method,
        url,
        data: body,
        headers: { ...WB_MEDIA_HEADERS, 'X-Requested-With': 'XMLHttpRequest', ...headers },
        timeout: 15000,
        onload: (res) => resolve({ status: res.status, url: res.finalUrl || url, text: res.responseText || '' }),
        onerror: () => reject(new Error('網路錯誤')),
        ontimeout: () => reject(new Error('連線逾時')),
      });
    });

  const safeApiRequest = async (method, url, body = null, extraHeaders = {}) => {
    const xsrf = getCookie('XSRF-TOKEN');
    const headers = { 'X-Requested-With': 'XMLHttpRequest', ...extraHeaders };
    if (xsrf) headers['X-XSRF-TOKEN'] = xsrf;
    const sameOrigin = new URL(url, location.origin).origin === location.origin;

    if (sameOrigin && rawFetch) {
      const res = await rawFetch(url, { method, credentials: 'include', headers, body });
      return { status: res.status, url: res.url || url, text: await res.text() };
    }
    return gmFetchJson(method, url, body, headers);
  };

  const handleManualApiLookup = async () => {
    if (apiState.blocked) {
      showToast(`⛔ API 查詢已熔斷（${apiState.blockReason}），請確認帳號正常後再重新整理頁面`, true, 7000);
      return;
    }
    if (apiState.busy) return;

    const { pageId, post, videoItems, lightbox, feedCard } = getCurrentMediaBundle();
    const targetStatusId =
      pageId.kind === 'status'
        ? pageId.code || pageId.mid
        : lightbox?.code || lightbox?.mid || feedCard?.code || feedCard?.mid || '';

    const feedOid = feedCard?.oid && !apiState.queriedOids.has(feedCard.oid) ? feedCard.oid : '';
    const unqueriedOid =
      pageId.kind === 'tv' && pageId.oid && !apiState.queriedOids.has(pageId.oid)
        ? pageId.oid
        : videoItems.map((v) => v.oid).find((oid) => oid && !apiState.queriedOids.has(oid)) || feedOid || '';

    if (pageId.kind === 'other' && !targetStatusId && !unqueriedOid) {
      showToast('請先點進單篇微博詳情頁、影片專頁，或相簿燈箱有對應原博時再點「⚠️ 查API」', true);
      return;
    }

    const needStatusFetch =
      Boolean(targetStatusId) && !post && !apiState.queriedStatuses.has(targetStatusId);

    if (!needStatusFetch && !unqueriedOid) {
      showToast(`本篇 [${targetStatusId || pageId.oid}] 已查過 API，直接點下載按鈕即可`);
      return;
    }

    const elapsed = Date.now() - apiState.lastAt;
    if (elapsed < apiState.cooldownMs) {
      const waitSec = Math.ceil((apiState.cooldownMs - elapsed) / 1000);
      showToast(`冷卻保護中：請等 ${waitSec} 秒再查詢（避免高頻請求）`, true);
      return;
    }

    apiState.busy = true;
    apiState.lastAt = Date.now();
    updateUi();

    try {
      let res;
      let mode = '';
      if (needStatusFetch) {
        mode = 'status';
        const url = `https://weibo.com/ajax/statuses/show?id=${encodeURIComponent(targetStatusId)}&locale=zh-CN&isGetLongText=true`;
        res = await safeApiRequest('GET', url);
      } else {
        mode = 'tv';
        const url = `https://weibo.com/tv/api/component?page=${encodeURIComponent('/tv/show/' + unqueriedOid)}`;
        const body = 'data=' + encodeURIComponent(JSON.stringify({ Component_Play_Playinfo: { oid: unqueriedOid } }));
        res = await safeApiRequest('POST', url, body, {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        });
      }

      if ([401, 403, 414, 418, 429].includes(res.status)) {
        tripApiBreaker(`HTTP ${res.status}`);
        return;
      }
      if (res.url && isRestrictedRedirect(res.url)) {
        tripApiBreaker('被導向登入或訪客驗證頁');
        return;
      }

      let obj;
      try {
        obj = JSON.parse(res.text);
      } catch {
        if (/passport|login|visitor|captcha/i.test(res.text.slice(0, 1500))) {
          tripApiBreaker('回傳非 JSON 驗證頁');
        } else {
          showToast(`API 回傳非預期格式（HTTP ${res.status}），未重試`, true);
        }
        return;
      }

      if (hasRestrictionSignal(obj)) {
        tripApiBreaker('JSON 含登入或風控訊號');
        return;
      }

      if (mode === 'status') {
        apiState.queriedStatuses.add(targetStatusId);
        if (obj.ok === 0) {
          showToast(`API 回應無權查看或貼文不存在：${obj.message || obj.msg || 'ok=0'}`, true, 6000);
          return;
        }
        ingestObject(obj, 'ManualStatusAPI');
      } else {
        apiState.queriedOids.add(unqueriedOid);
        ingestObject(obj, 'ManualTvAPI');
      }

      updateUi();
      const updated = getCurrentMediaBundle();
      const topV = updated.videoItems[0]?.tracks[0];
      if (mode === 'tv' && topV) {
        const tag = topV.hdrKind ? `★${topV.hdrKind} ` : '';
        showToast(`✓ 高清介面查詢完成！最高：${tag}${formatTrackShort(topV)}`, false, 6000);
      } else if (updated.videoItems.length || updated.photos.length || updated.liveVideos.length) {
        showToast(`✓ API 查詢完成！偵測到 ${getCompositionInfo(updated).text}`, false, 5500);
      } else {
        showToast('✓ API 已回應，本篇無可下載媒體', true, 5000);
      }
    } catch (err) {
      showToast(`API 查詢失敗：${err?.message || err}`, true, 5500);
    } finally {
      apiState.busy = false;
      updateUi();
    }
  };

  // ====== 組成描述、畫質顯示與下載建議 ======
  const formatTrackShort = (t) => {
    if (!t) return '';
    const res = t.width && t.height ? `${t.width}x${t.height}` : t.label || (t.qualityIndex ? `${t.qualityIndex}p` : 'MP4');
    const br = t.bitrateKbps ? ` ${t.bitrateKbps}k` : '';
    const fps = t.fps && t.fps >= 45 ? ` ${t.fps}fps` : '';
    const codec = t.codec ? ` ${t.codec}` : '';
    const hls = t.isHls ? ' [HLS]' : '';
    return `${res}${br}${fps}${codec}${hls}`;
  };

  const getCompositionInfo = ({ photos, liveVideos, videoItems }) => {
    const vCount = videoItems.length;
    const pCount = photos.length;
    const lCount = liveVideos.length;
    const longCount = photos.filter((p) => p.isLong).length;
    const gifCount = photos.filter((p) => p.isGif).length;

    const textParts = [];
    const shortParts = [];
    if (vCount > 0) {
      textParts.push(`${vCount} 支影片`);
      shortParts.push(`🎬${vCount}片`);
    }
    if (pCount > 0) {
      const extras = [];
      if (lCount > 0) extras.push(`含${lCount}Live`);
      if (longCount > 0) extras.push(`${longCount}長圖`);
      if (gifCount > 0) extras.push(`${gifCount}GIF`);
      textParts.push(`${pCount} 張原圖${extras.length ? `（${extras.join('·')}）` : ''}`);
      shortParts.push(`🖼️${pCount}圖${lCount ? `+${lCount}Live` : ''}`);
    } else if (lCount > 0) {
      textParts.push(`${lCount} 部 Live 短片`);
      shortParts.push(`🎞️${lCount}Live`);
    }
    return {
      vCount, pCount, lCount, longCount, gifCount,
      isMixed: vCount > 0 && (pCount > 0 || lCount > 0),
      text: textParts.join(' + '),
      short: shortParts.join('+'),
    };
  };

  const getRecommendation = (bundle) => {
    const { post, uid, author, videoItems, photos, isLightbox } = bundle;
    const comp = getCompositionInfo(bundle);
    const vis = post?.visibility || { type: 'unknown', label: '' };
    const key = normalizeAccountKey(uid, author);
    const map = loadAccountMap();
    const rec = key ? map[key] : null;
    const label = author ? `@${author}` : uid ? `UID:${uid}` : '';

    if (isLightbox && !post) {
      return {
        mode: 'direct',
        recordKey: '',
        reason: bundle.lightboxMid
          ? '已偵測相簿燈箱大圖 → 可直接另存此張，或點「⚠️ 查原博」展開原博全部原圖／Live'
          : '已偵測相簿燈箱大圖 → 直接點下方「💾 另存此原圖」即可儲存原圖',
        comp,
      };
    }

    if (bundle.isFeedCard && !post) {
      return {
        mode: 'direct',
        recordKey: '',
        reason: '已從動態卡片擷取 DOM 媒體，可直接下載或手動點「⚠️ 查API」取得完整多圖／Live／高畫質影片',
        comp,
      };
    }

    if (vis.type !== 'public' && vis.type !== 'unknown') {
      return {
        mode: 'direct',
        recordKey: '',
        reason: `${vis.label || '非公開'}貼文（必鎖登入）→ 直接用瀏覽器一鍵另存`,
        comp,
      };
    }

    if (rec?.status === 'ok') {
      return {
        mode: 'verified_ok',
        recordKey: key,
        reason: `${label} 上次外部工具成功（${fmtShortTime(rec.lastOkAt)}｜${rec.okCount}次）｜本頁亦支援直接另存`,
        comp,
      };
    }

    const topV = videoItems[0]?.tracks[0];
    if (topV?.isHls) {
      return {
        mode: 'hls',
        recordKey: '',
        reason: '偵測到 HLS 串流 (.m3u8) → 建議點「複製FFmpeg指令」下載',
        comp,
      };
    }

    if (videoItems.length) {
      const q = topV?.hdrKind ? `${topV.hdrKind} ` : '';
      return {
        mode: 'direct',
        recordKey: '',
        reason: `已偵測單檔影音 (${q}${formatTrackShort(topV)}) → 直接點「⬇ 另存影片」即可免轉檔存檔`,
        comp,
      };
    }

    if (photos.length >= PHOTO_RECOMMEND_THRESHOLD) {
      return {
        mode: 'photo_batch',
        recordKey: '',
        reason: `共 ${photos.length} 張原圖（達 ${PHOTO_RECOMMEND_THRESHOLD}+ 張）→ 推薦點下方「⭐ 另存全部照片」`,
        comp,
      };
    }

    return {
      mode: 'direct',
      recordKey: '',
      reason: comp.lCount
        ? `含 ${comp.pCount} 張原圖與 ${comp.lCount} 部 Live 短片 → 可分別或一鍵另存`
        : `共 ${comp.pCount} 張原圖 → 可點「🖼️ 背景開原圖」或「💾 另存全部照片」`,
      comp,
    };
  };

  // ====== 瀏覽器直接另存引擎（GM_download 優先 + V+ 標頭 + 硬超時破快取重試 + 完整性驗證 + Blob 自動降級）======
  const fmtBytes = (bytes) => {
    const n = Number(bytes) || 0;
    if (n <= 0) return '';
    if (n < 1024) return `${Math.round(n)} B`;
    if (n < 100 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    if (n < 1048576) return `${Math.round(n / 1024)} KB`;
    if (n < 10 * 1048576) return `${(n / 1048576).toFixed(2)} MB`;
    if (n < 100 * 1048576) return `${(n / 1048576).toFixed(1)} MB`;
    if (n < 1073741824) return `${Math.round(n / 1048576)} MB`;
    return `${(n / 1073741824).toFixed(2)} GB`;
  };

  const fmtByteProgress = (loaded, total) => {
    const l = Math.max(0, Number(loaded) || 0);
    const t = Math.max(0, Number(total) || 0);
    if (t > 0) {
      if (t >= 1073741824) return `${(l / 1073741824).toFixed(2)}/${(t / 1073741824).toFixed(2)} GB`;
      if (t >= 100 * 1048576) return `${Math.round(l / 1048576)}/${Math.round(t / 1048576)} MB`;
      if (t >= 1048576) return `${(l / 1048576).toFixed(1)}/${(t / 1048576).toFixed(1)} MB`;
      if (t >= 100 * 1024) return `${Math.round(l / 1024)}/${Math.round(t / 1024)} KB`;
      if (t >= 1024) return `${(l / 1024).toFixed(1)}/${(t / 1024).toFixed(1)} KB`;
      return `${Math.round(l)}/${Math.round(t)} B`;
    }
    return l > 0 ? `已接收 ${fmtBytes(l)}` : '連線中...';
  };

  const fmtSpeed = (bytesPerSec) => {
    const bps = Number(bytesPerSec) || 0;
    if (!Number.isFinite(bps) || bps <= 0) return '';
    if (bps < 1024) return `${Math.round(bps)} B/s`;
    if (bps < 100 * 1024) return `${(bps / 1024).toFixed(1)} KB/s`;
    if (bps < 1048576) return `${Math.round(bps / 1024)} KB/s`;
    if (bps < 10 * 1048576) return `${(bps / 1048576).toFixed(2)} MB/s`;
    return `${(bps / 1048576).toFixed(1)} MB/s`;
  };

  const fmtElapsed = (ms) => {
    const sec = Math.max(0, Number(ms) || 0) / 1000;
    if (sec < 10) return `${sec.toFixed(1)}s`;
    if (sec < 60) return `${Math.round(sec)}s`;
    const m = Math.floor(sec / 60);
    const s = Math.round(sec % 60);
    return s > 0 ? `${m}m${s}s` : `${m}m`;
  };

  const createSpeedEstimator = (windowMs = 1500) => {
    let startedAt = Date.now();
    let lastLoaded = 0;
    let samples = [{ t: startedAt, bytes: 0 }];
    const reset = (now = Date.now()) => {
      startedAt = now;
      lastLoaded = 0;
      samples = [{ t: now, bytes: 0 }];
    };
    const update = (loaded, total = 0, now = Date.now()) => {
      const l = Math.max(0, Number(loaded) || 0);
      const t = Math.max(0, Number(total) || 0);
      if (l < lastLoaded) reset(now);
      lastLoaded = l;
      samples.push({ t: now, bytes: l });
      while (samples.length > 2 && now - samples[1].t > windowMs) samples.shift();
      const anchor = samples[0];
      const dtMs = now - anchor.t;
      const dBytes = l - anchor.bytes;
      let speedBps = 0;
      if (dtMs >= 120 && dBytes > 0) speedBps = (dBytes * 1000) / dtMs;
      else if (t > 0 && l >= t && l > 0) speedBps = (l * 1000) / Math.max(now - startedAt, 100);
      const pct = t > 0 ? Math.min(100, Math.round((l / t) * 100)) : null;
      return {
        pct,
        sizeText: fmtByteProgress(l, t),
        speedBps,
        speedText: fmtSpeed(speedBps),
        elapsedMs: Math.max(0, now - startedAt),
      };
    };
    return { reset, update };
  };

  const isImageBlobValid = async (blob) => {
    if (!blob || blob.size < 256) return false;
    const type = String(blob.type || '').toLowerCase();
    if (type.includes('text/html') || type.includes('application/json') || type.includes('text/plain')) {
      return false;
    }
    try {
      const buf = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
      if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true; // JPEG
      if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return true; // PNG
      if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) return true; // GIF
      if (buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46) return true; // WEBP/RIFF
      if (buf[0] === 0x42 && buf[1] === 0x4d) return true; // BMP
      if (buf[4] === 0x66 && buf[5] === 0x74 && buf[6] === 0x79 && buf[7] === 0x70) return true; // HEIC/AVIF
      const head = String.fromCharCode(...buf.slice(0, 6)).trim().toLowerCase();
      if (head.startsWith('<') || head.startsWith('{')) return false;
      return type.startsWith('image/');
    } catch {
      return type.startsWith('image/');
    }
  };

  const fetchBlobOnce = (url, timeoutMs = 45000, onProgress = null) =>
    new Promise((resolve, reject) => {
      if (typeof GM_xmlhttpRequest !== 'function') {
        reject(new Error('腳本管理器未啟用 GM_xmlhttpRequest'));
        return;
      }
      let settled = false;
      let req = null;
      const done = (fn, arg) => {
        if (settled) return;
        settled = true;
        clearTimeout(hardTimer);
        fn(arg);
      };
      // 硬超時防護：避免部分瀏覽器擴充在大型 blob 傳輸停滯時不觸發 ontimeout
      const hardTimer = setTimeout(() => {
        try { req?.abort?.(); } catch {}
        done(reject, Object.assign(new Error('連線逾時 (hard)'), { retryable: true }));
      }, timeoutMs + 5000);

      try {
        req = GM_xmlhttpRequest({
          method: 'GET',
          url,
          responseType: 'blob',
          headers: WB_MEDIA_HEADERS,
          timeout: timeoutMs,
          onprogress: (e) => {
            if (onProgress && e && typeof e.loaded === 'number') onProgress(e.loaded, e.total || 0);
          },
          onload: (res) => {
            if (res.status < 200 || res.status >= 300 || !res.response) {
              const retryable = res.status >= 500 || res.status === 0 || res.status === 408 || res.status === 429;
              done(reject, Object.assign(new Error(`HTTP ${res.status}`), { status: res.status, retryable }));
              return;
            }
            const blob = res.response;
            if (!blob || blob.size === 0) {
              done(reject, Object.assign(new Error('CDN 回傳空檔 (0B)'), { retryable: true }));
              return;
            }
            const mLen = String(res.responseHeaders || '').match(/^content-length:\s*(\d+)/im);
            const want = mLen ? Number(mLen[1]) : 0;
            if (want > 0 && blob.size > 0 && blob.size < want) {
              done(reject, Object.assign(new Error(`下載不完整 (${blob.size}/${want})`), { retryable: true }));
              return;
            }
            if (onProgress && blob.size > 0) {
              try { onProgress(blob.size, want || blob.size); } catch {}
            }
            done(resolve, { blob, finalUrl: res.finalUrl || url, status: res.status });
          },
          onerror: () => done(reject, Object.assign(new Error('網路錯誤'), { retryable: true })),
          ontimeout: () => done(reject, Object.assign(new Error('連線逾時'), { retryable: true })),
        });
      } catch (e) {
        done(reject, e);
      }
    });

  // 首次走原鏈；若遇 CDN 負快取空檔／截斷／暫時抖動，或手動重試時，自動附單調 download_timestamp 重試破快取
  const fetchBlobWithReferer = async (url, timeoutMs = 45000, onProgress = null, maxAttempts = 3, forceBustFirst = false) => {
    let lastErr = new Error('下載失敗');
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const targetUrl = attempt === 1 && !forceBustFirst ? url : appendCacheBuster(url);
      try {
        return await fetchBlobOnce(targetUrl, timeoutMs, onProgress);
      } catch (e) {
        lastErr = e;
        if (!e?.retryable || attempt >= maxAttempts) break;
        await sleep(500);
      }
    }
    throw lastErr;
  };

  const saveBlobViaAnchor = (blob, filename) => {
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    // 保留 <a> 節點 2 秒讓瀏覽器確實建立下載任務；大檔 Blob 留足 5 分鐘避免寫盤中途遭截斷
    setTimeout(() => { if (a.parentNode) a.parentNode.removeChild(a); }, 2000);
    const revokeMs = blob && blob.size >= 5 * 1024 * 1024 ? 300000 : 120000;
    setTimeout(() => { try { URL.revokeObjectURL(objUrl); } catch {} }, revokeMs);
  };

  const saveBlobSmart = (blob, filename) =>
    new Promise((resolve) => {
      if (MEDIA_SAVE_AS_DIALOG && typeof GM_download === 'function' && blob.size < 8 * 1024 * 1024) {
        const objUrl = URL.createObjectURL(blob);
        let settled = false;
        const done = (ok) => {
          if (settled) return;
          settled = true;
          setTimeout(() => { try { URL.revokeObjectURL(objUrl); } catch {} }, 30000);
          if (!ok) saveBlobViaAnchor(blob, filename);
          resolve();
        };
        try {
          const ret = GM_download({
            url: objUrl,
            name: filename,
            saveAs: true,
            onload: () => done(true),
            onerror: () => done(false),
            ontimeout: () => done(false),
          });
          if (ret === false) done(false);
        } catch {
          done(false);
        }
        return;
      }
      saveBlobViaAnchor(blob, filename);
      resolve();
    });

  const downloadUrlViaGM = (url, filename, timeoutMs = 180000, onProgress = null) =>
    new Promise((resolve, reject) => {
      if (typeof GM_download !== 'function') {
        reject(new Error('未啟用 GM_download'));
        return;
      }
      let settled = false;
      let lastLoaded = 0;
      let lastTotal = 0;
      const done = (fn, arg) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        fn(arg);
      };
      const timer = setTimeout(() => done(reject, new Error('GM_download 逾時')), timeoutMs);
      try {
        const ret = GM_download({
          url,
          name: filename,
          saveAs: MEDIA_SAVE_AS_DIALOG,
          conflictAction: 'uniquify',
          headers: WB_MEDIA_HEADERS,
          onprogress: (e) => {
            if (e && typeof e.loaded === 'number') {
              lastLoaded = e.loaded;
              lastTotal = e.total || 0;
              if (onProgress) onProgress(lastLoaded, lastTotal);
            }
          },
          onload: () => {
            if (lastTotal > 0 && lastLoaded > 0 && lastLoaded < lastTotal) {
              done(reject, new Error(`位元組不完整 (${lastLoaded}/${lastTotal})`));
              return;
            }
            done(resolve, { size: lastLoaded || lastTotal || 0 });
          },
          onerror: (err) => {
            const code = err?.error || err?.details || 'GM_download 失敗';
            done(reject, new Error(code));
          },
          ontimeout: () => done(reject, new Error('GM_download 逾時')),
        });
        if (ret === false) done(reject, new Error('GM_download rejected'));
      } catch (e) {
        done(reject, e);
      }
    });

  const getPhotoCandidateUrls = (ph) => {
    const mode = getPhotoMode();
    let list;
    if (ph.isGif) list = [ph.url];
    else if (mode === 'hd_api') list = [ph.hdApiUrl, ph.url, ph.oslargeUrl];
    else if (mode === 'oslarge') list = [ph.oslargeUrl, ph.url, ph.hdApiUrl];
    else list = [ph.url, ph.oslargeUrl, ph.hdApiUrl]; // 'largest' 預設：無損原圖優先，備援 oslarge / 官方下載端點
    return [...new Set(list.filter(Boolean))];
  };

  const fetchVerifiedPhotoBlobFromUrls = async (
    urls,
    { timeoutMs = 25000, onProgress = null, forceBustFirst = false } = {}
  ) => {
    const cleanUrls = [...new Set((urls || []).filter(Boolean))];
    let lastErr = new Error('無可用圖片網址');
    for (const u of cleanUrls) {
      try {
        const { blob } = await fetchBlobWithReferer(u, timeoutMs, onProgress, 3, forceBustFirst);
        if (await isImageBlobValid(blob)) return { blob, usedUrl: u };
        lastErr = new Error('回傳非圖片格式（已自動降級重試）');
      } catch (e) {
        lastErr = e;
      }
    }
    throw lastErr;
  };

  const fetchVerifiedPhotoBlob = async (ph, opts = {}) =>
    fetchVerifiedPhotoBlobFromUrls(getPhotoCandidateUrls(ph), opts);

  const downloadOnePhoto = async (ph, filename, opts = {}) => {
    if (typeof GM_xmlhttpRequest === 'function') {
      const { blob } = await fetchVerifiedPhotoBlob(ph, opts);
      await saveBlobSmart(blob, filename);
      return { size: blob?.size || 0 };
    }
    const targetUrl = opts?.forceBustFirst ? appendCacheBuster(ph.url) : ph.url;
    return downloadUrlViaGM(targetUrl, filename, 30000, opts?.onProgress || null);
  };

  // preferBlob = true 用於 Live Photo（.mov 常被 Tampermonkey 預設下載白名單擋掉）
  const downloadOneVideoWithFallback = async (
    primaryUrl,
    fallbackUrl,
    filename,
    onProgress = null,
    preferBlob = false,
    forceBustFirst = false
  ) => {
    const fallbacks = Array.isArray(fallbackUrl) ? fallbackUrl : [fallbackUrl];
    const candidates = [...new Set([primaryUrl, ...fallbacks].filter(Boolean))];
    let lastErr = new Error('下載失敗');
    const tryBlob = async (url) => {
      const { blob } = await fetchBlobWithReferer(url, 180000, onProgress, 3, forceBustFirst);
      if (blob.size < 1024 || String(blob.type || '').includes('text/html')) {
        throw new Error('回傳非有效影片檔');
      }
      saveBlobViaAnchor(blob, filename);
      return { size: blob?.size || 0 };
    };
    for (const url of candidates) {
      const gmUrl = forceBustFirst ? appendCacheBuster(url) : url;
      if (preferBlob && typeof GM_xmlhttpRequest === 'function') {
        try {
          return await tryBlob(url);
        } catch (e) {
          lastErr = e;
          if (e?.status === 404) continue;
        }
        try { return await downloadUrlViaGM(gmUrl, filename, 120000, onProgress); } catch (e) { lastErr = e; }
      } else {
        try { return await downloadUrlViaGM(gmUrl, filename, 240000, onProgress); } catch (e) { lastErr = e; }
        try { return await tryBlob(url); } catch (e) { lastErr = e; }
      }
    }
    throw lastErr;
  };

  // ====== 操作處理：影片、選畫質、圖片、Live Photo、全部另存 ======
  const chooseVideoItem = (videoItems, code) => {
    if (!videoItems.length) return null;
    if (videoItems.length === 1) {
      const only = videoItems[0];
      return { chosen: only, suffix: only.slideIndex ? `_p${only.slideIndex}` : '' };
    }
    const listText = videoItems
      .map((item, i) => {
        const top = item.tracks[0];
        const slideTag = item.slideIndex ? `第${item.slideIndex}格` : `#${i + 1}`;
        const hdrTag = top?.hdrKind ? `★${top.hdrKind} ` : '';
        return `${i + 1}. [${code || item.oid || 'video'}｜${slideTag}] ${hdrTag}${formatTrackShort(top)}`;
      })
      .join('\n');
    const ans = prompt(`偵測到多支影片，請輸入編號（1-${videoItems.length}）：\n\n${listText}`, '1');
    if (ans === null) return null;
    const idx = Math.max(0, Math.min(videoItems.length - 1, (parseInt(ans, 10) || 1) - 1));
    const chosen = videoItems[idx];
    const suffix = chosen.slideIndex ? `_p${chosen.slideIndex}` : `_${idx + 1}`;
    return { chosen, suffix };
  };

  const handleVideoDownload = async (pickQuality = false) => {
    if (downloadBusy) {
      showToast('下載進行中，請稍候...', true);
      return;
    }
    const bundle = getCurrentMediaBundle();
    const { videoItems, author, code, createdAt } = bundle;
    if (!videoItems.length) {
      showToast('本頁沒有一般影片軌道（若為純圖／Live 圖請用下方照片／Live 按鈕）', true);
      return;
    }

    const picked = chooseVideoItem(videoItems, code);
    if (!picked) return;
    const { chosen, suffix } = picked;

    let track = chosen.tracks[0];
    if (pickQuality && chosen.tracks.length > 1) {
      const qList = chosen.tracks
        .map((t, i) => `${i + 1}. [${t.hdrKind || 'SDR'}] ${formatTrackShort(t)} (${t.source})`)
        .join('\n');
      const ans = prompt(`請選擇要下載的影片畫質（1-${chosen.tracks.length}）：\n\n${qList}`, '1');
      if (ans === null) return;
      const qIdx = Math.max(0, Math.min(chosen.tracks.length - 1, (parseInt(ans, 10) || 1) - 1));
      track = chosen.tracks[qIdx];
    }

    if (track.isHls) {
      const outFile = buildMediaFilename(author, code || chosen.oid || 'video', suffix, 'mp4', createdAt);
      const outArg = psPathQuote(`${OUT_DIR.replace(/[\\/]+$/, '')}\\${outFile}`);
      const cmd = `ffmpeg -referer 'https://weibo.com/' -i ${psQuote(track.url)} -c copy ${outArg}`;
      copyText(cmd);
      showToast(`✓ 此軌為 HLS (.m3u8)，已複製 PowerShell FFmpeg 下載指令 (${outFile})`, false, 6000);
      return;
    }

    const ext = track.ext === 'm3u8' ? 'mp4' : track.ext || 'mp4';
    const filename = buildMediaFilename(author, code || chosen.oid || 'video', suffix, ext, createdAt);
    const fallbackTrack = chosen.tracks.find((t) => !t.isHls && t.url !== track.url);

    const ownerKey = getPostOwnerKey(bundle);
    const itemStartAt = Date.now();
    downloadBusy = true;
    updateUi();
    const reporter = createDownloadStatusReporter({
      ownerKey,
      titleText: `⏳ 正在下載影片：${filename} (${formatTrackShort(track)})`,
      initialMeta: '連線中...',
    });

    try {
      const dlRes = await downloadOneVideoWithFallback(
        track.url,
        fallbackTrack?.url || '',
        filename,
        reporter.onProgress,
        false
      );
      reporter.stop();
      markBundleDownloaded(bundle, '影片', 1);
      const totalSize = Number(dlRes?.size) || 0;
      const elapsedMs = Math.max(1, Date.now() - itemStartAt);
      const summaryMeta = [
        totalSize > 0 ? `共 ${fmtBytes(totalSize)}` : '',
        `耗時 ${fmtElapsed(elapsedMs)}`,
        totalSize > 0 ? `均速 ${fmtSpeed(totalSize / (elapsedMs / 1000))}` : '',
      ].filter(Boolean).join(' · ');
      showToast(`✓ 影片下載完成：${filename}`, false, 0, {
        sticky: true,
        allowClose: true,
        ownerKey,
        meta: summaryMeta,
        metaColor: '#86efac',
        progressPct: 100,
        barColor: '#22c55e',
      });
    } catch (e) {
      reporter.stop();
      const videoTask = {
        kind: 'video',
        label: chosen.slideIndex ? `影片p${chosen.slideIndex}` : '影片',
        filename,
        track,
        fallbackUrl: fallbackTrack?.url || '',
        urls: [...new Set([track.url, fallbackTrack?.url].filter(Boolean))],
        error: e?.message || String(e),
      };
      showBatchFailureToast({
        bundle,
        batchTitle: '影片',
        unitLabel: '支',
        downloadedKind: '影片',
        okCount: 0,
        failedTasks: [videoTask],
        isRetry: false,
        summaryMeta: `耗時 ${fmtElapsed(Date.now() - itemStartAt)}`,
      });
    } finally {
      reporter.stop();
      downloadBusy = false;
      updateUi();
    }
  };

  const handleCopyFfmpegCommand = () => {
    if (downloadBusy) {
      showToast('下載進行中，請稍候...', true);
      return;
    }
    const bundle = getCurrentMediaBundle();
    const { videoItems, author, code, createdAt } = bundle;
    if (!videoItems.length) {
      showToast('本頁沒有可用的 HLS 影片軌道', true);
      return;
    }
    const picked = chooseVideoItem(videoItems, code);
    if (!picked) return;
    const { chosen, suffix } = picked;
    const track = chosen.tracks.find((t) => t.isHls) || null;
    if (!track) {
      showToast('本頁影片可直接由瀏覽器下載，請使用「⬇ 另存影片」', true);
      return;
    }
    const outFile = buildMediaFilename(author, code || chosen.oid || 'video', suffix, 'mp4', createdAt);
    const outArg = psPathQuote(`${OUT_DIR.replace(/[\\/]+$/, '')}\\${outFile}`);
    const cmd = `ffmpeg -referer 'https://weibo.com/' -i ${psQuote(track.url)} -c copy ${outArg}`;
    copyText(cmd);
    showToast(`✓ 已複製 PowerShell FFmpeg 下載指令 (${outFile})`, false, 6000);
  };

  const buildViewerBridgeBaseUrl = () => {
    if (/video\.weibo\.com$/i.test(location.hostname)) {
      return `${location.origin}${location.pathname}${location.search}`;
    }
    return `${location.origin}${location.pathname || '/'}`;
  };

  const encodeViewerPayload = (task) => {
    const urls = [...new Set((task?.urls || []).filter((u) => typeof u === 'string' && /^https:\/\//i.test(u)))];
    const payload = {
      v: 1,
      k: task?.kind || 'photo',
      l: task?.label || '',
      f: task?.filename || 'weibo_media',
      u: urls,
      w: Number(task?.width) || 0,
      h: Number(task?.height) || 0,
    };
    return `${buildViewerBridgeBaseUrl()}${VIEWER_HASH_PREFIX}${encodeURIComponent(JSON.stringify(payload))}`;
  };

  const decodeViewerPayload = (hashStr) => {
    try {
      const rawHash = String(hashStr || '');
      if (!rawHash.startsWith(VIEWER_HASH_PREFIX)) return null;
      const jsonStr = decodeURIComponent(rawHash.slice(VIEWER_HASH_PREFIX.length));
      const parsed = JSON.parse(jsonStr);
      if (!parsed || typeof parsed !== 'object') return null;
      const urls = Array.isArray(parsed.u)
        ? parsed.u.filter((u) => typeof u === 'string' && /^https:\/\//i.test(u))
        : [];
      if (!urls.length) return null;
      return {
        v: Number(parsed.v) || 1,
        k: String(parsed.k || 'photo'),
        l: String(parsed.l || ''),
        f: String(parsed.f || 'weibo_media'),
        u: [...new Set(urls)],
        w: Number(parsed.w) || 0,
        h: Number(parsed.h) || 0,
      };
    } catch {
      return null;
    }
  };

  const getViewerSourceTag = (usedUrl, kind) => {
    if (!usedUrl) return '';
    if (kind === 'photo') {
      if (/\/oslarge\//i.test(usedUrl)) return 'oslarge去水印';
      if (/\/ajax\/common\/download/i.test(usedUrl)) return '官方端點';
      return '原圖';
    }
    return kind === 'live' ? 'Live短片' : '影片';
  };

  const runBackgroundMediaViewer = () => {
    const init = () => {
      const root = document.documentElement;
      if (!root) return false;
      try { window.stop(); } catch {}

      while (root.firstChild) root.removeChild(root.firstChild);

      const viewerHead = document.createElement('head');
      viewerHead.setAttribute('data-wb-viewer', '1');
      const metaCharset = document.createElement('meta');
      metaCharset.setAttribute('charset', 'utf-8');
      const viewerTitle = document.createElement('title');
      viewerHead.append(metaCharset, viewerTitle);

      const viewerBody = makeEl('body', {
        margin: '0', padding: '0', minHeight: '100vh', width: '100%',
        background: '#0f1014', color: '#f4f4f6',
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'auto',
      });
      viewerBody.setAttribute('data-wb-viewer', '1');
      root.append(viewerHead, viewerBody);

      let currentTitleText = '微博原圖檢視器';
      const setViewerTitle = (t) => {
        currentTitleText = String(t || '微博原圖檢視器');
        viewerTitle.textContent = currentTitleText;
        try { document.title = currentTitleText; } catch {}
      };
      setViewerTitle(currentTitleText);

      const cleanupStrayNodes = () => {
        try {
          for (const child of Array.from(root.childNodes)) {
            if (child !== viewerHead && child !== viewerBody && child.getAttribute?.('data-wb-viewer') !== '1') {
              root.removeChild(child);
            }
          }
          if (document.title !== currentTitleText) document.title = currentTitleText;
        } catch {}
      };

      try {
        const obs = new MutationObserver(() => cleanupStrayNodes());
        obs.observe(root, { childList: true });
        setTimeout(() => { try { obs.disconnect(); } catch {} }, 10000);
        document.addEventListener('DOMContentLoaded', cleanupStrayNodes, { once: true });
      } catch {}

      const stage = makeEl('div', {
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        minHeight: '100vh', width: '100%', boxSizing: 'border-box',
      });
      viewerBody.appendChild(stage);

      const payload = decodeViewerPayload(location.hash);
      if (!payload) {
        const errBox = makeEl('div', {
          maxWidth: '520px', padding: '20px 24px', borderRadius: '12px',
          background: 'rgba(24, 24, 30, 0.95)', border: '1px solid rgba(255,255,255,0.16)',
          display: 'flex', flexDirection: 'column', gap: '10px', textAlign: 'center',
        });
        errBox.append(
          makeEl('div', { fontSize: '15px', fontWeight: '700', color: '#ffd166' }, '⚠️ 檢視連結解析失敗'),
          makeEl('div', { fontSize: '12px', color: '#c9c9d1' }, '網址 hash 缺少有效的媒體資訊，請回到原微博貼文重新點選開啟。')
        );
        stage.appendChild(errBox);
        setViewerTitle('⚠️ 檢視連結無效');
        return true;
      }

      let currentBlobUrl = '';
      let loadedBlob = null;
      let activeUsedUrl = payload.u[0] || '';
      let activeImgEl = null;
      let isZoomOriginal = false;
      let toolbarHidden = false;
      let loadSeq = 0;

      const revokeCurrentBlob = () => {
        if (currentBlobUrl) {
          try { URL.revokeObjectURL(currentBlobUrl); } catch {}
          currentBlobUrl = '';
        }
        loadedBlob = null;
      };
      window.addEventListener('pagehide', revokeCurrentBlob);
      window.addEventListener('beforeunload', revokeCurrentBlob);

      const toolbar = makeEl('div', {
        position: 'fixed', top: '12px', right: '12px', zIndex: '2147483647',
        display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap',
        padding: '6px 10px', borderRadius: '10px',
        background: 'rgba(20, 20, 26, 0.88)', backdropFilter: 'blur(8px)',
        border: '1px solid rgba(255,255,255,0.18)', boxShadow: '0 4px 16px rgba(0,0,0,0.45)',
        fontSize: '12px', opacity: '0.38', transition: 'opacity 0.16s ease',
      });
      toolbar.addEventListener('mouseenter', () => { toolbar.style.opacity = '1'; });
      toolbar.addEventListener('mouseleave', () => { toolbar.style.opacity = '0.38'; });

      const statusSpan = makeEl('span', { color: '#d4d4dc', fontSize: '11px', marginRight: '2px' }, payload.l || '準備中');
      const saveBtn = makeBtn(payload.k === 'photo' ? '💾 另存原圖' : '💾 另存影片', '#2b593f', () => {
        if (loadedBlob) saveBlobSmart(loadedBlob, payload.f);
      });
      saveBtn.style.display = 'none';
      saveBtn.title = `存為 ${payload.f} (快捷鍵 Ctrl+S)`;

      const zoomBtn = makeBtn('🔍 1:1', '#3a3a46', () => applyZoom(!isZoomOriginal));
      zoomBtn.style.display = 'none';
      zoomBtn.title = '切換視窗適應 / 1:1 原始像素（亦可直接點擊圖片）';

      const copyUrlBtn = makeBtn('🔗 複製連結', '#3a3a46', () => {
        copyText(activeUsedUrl || payload.u[0] || '');
        const prev = copyUrlBtn.textContent;
        copyUrlBtn.textContent = '✓ 已複製';
        setTimeout(() => { copyUrlBtn.textContent = prev; }, 1400);
      });

      const reloadBtn = makeBtn('🔄 重載', '#8a4b08', () => loadMedia(true));
      reloadBtn.title = '附帶時間戳重新向圖床／CDN 請求原檔';

      const restorePill = makeBtn('🛠️', 'rgba(20, 20, 26, 0.72)', () => {
        toolbarHidden = false;
        toolbar.style.display = 'flex';
        restorePill.style.display = 'none';
      });
      Object.assign(restorePill.style, {
        position: 'fixed', top: '12px', right: '12px', zIndex: '2147483647',
        display: 'none', padding: '4px 7px', opacity: '0.45',
      });
      restorePill.title = '顯示工具列 (快捷鍵 H)';

      const hideBtn = makeBtn('✕', 'transparent', () => {
        toolbarHidden = true;
        toolbar.style.display = 'none';
        restorePill.style.display = 'inline-block';
      });
      Object.assign(hideBtn.style, { padding: '2px 6px', border: 'none', color: '#aaa' });
      hideBtn.title = '隱藏工具列 (快捷鍵 H)';

      toolbar.append(statusSpan, saveBtn, zoomBtn, copyUrlBtn, reloadBtn, hideBtn);
      viewerBody.append(toolbar, restorePill);

      const applyZoom = (originalMode) => {
        isZoomOriginal = Boolean(originalMode);
        if (!activeImgEl) return;
        if (isZoomOriginal) {
          activeImgEl.style.maxWidth = 'none';
          activeImgEl.style.maxHeight = 'none';
          activeImgEl.style.margin = 'auto';
          activeImgEl.style.cursor = 'zoom-out';
          zoomBtn.textContent = '📐 適應';
        } else {
          activeImgEl.style.maxWidth = '100vw';
          activeImgEl.style.maxHeight = '100vh';
          activeImgEl.style.margin = 'auto';
          activeImgEl.style.cursor = 'zoom-in';
          zoomBtn.textContent = '🔍 1:1';
        }
      };

      document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && loadedBlob) {
          e.preventDefault();
          saveBlobSmart(loadedBlob, payload.f);
        } else if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'h') {
          toolbarHidden = !toolbarHidden;
          toolbar.style.display = toolbarHidden ? 'none' : 'flex';
          restorePill.style.display = toolbarHidden ? 'inline-block' : 'none';
        }
      });

      const openDirectWithSameOriginReferer = (url) => {
        const a = document.createElement('a');
        a.href = url;
        a.referrerPolicy = 'origin';
        a.style.display = 'none';
        viewerBody.appendChild(a);
        a.click();
        setTimeout(() => { if (a.parentNode) a.parentNode.removeChild(a); }, 1000);
      };

      const renderLoading = (kindLabel) => {
        while (stage.firstChild) stage.removeChild(stage.firstChild);
        const card = makeEl('div', {
          maxWidth: '520px', padding: '18px 22px', borderRadius: '12px',
          background: 'rgba(24, 24, 30, 0.92)', border: '1px solid rgba(255,255,255,0.14)',
          display: 'flex', flexDirection: 'column', gap: '8px', textAlign: 'center',
        });
        const heading = makeEl('div', { fontSize: '14px', fontWeight: '700', color: '#7dd3fc' },
          `⏳ 正在載入${kindLabel}${payload.l ? ` (${payload.l})` : ''}...`);
        const fileEl = makeEl('div', { fontSize: '12px', color: '#c9c9d1', wordBreak: 'break-all' }, payload.f);
        const progEl = makeEl('div', { fontSize: '11px', color: '#8a8a98' }, '已附帶微博 Referer 繞過圖床防盜鏈');
        card.append(heading, fileEl, progEl);
        stage.appendChild(card);
        return progEl;
      };

      const renderError = (kindLabel, errMsg) => {
        while (stage.firstChild) stage.removeChild(stage.firstChild);
        const card = makeEl('div', {
          maxWidth: '560px', margin: '16px', padding: '18px 22px', borderRadius: '12px',
          background: 'rgba(28, 22, 24, 0.96)', border: '1px solid rgba(235, 87, 87, 0.45)',
          display: 'flex', flexDirection: 'column', gap: '10px',
        });
        const titleEl = makeEl('div', { fontSize: '14px', fontWeight: '700', color: '#ffd166' },
          `⚠️ 無法在背景載入${kindLabel}${payload.l ? ` (${payload.l})` : ''}`);
        const fileEl = makeEl('div', { fontSize: '12px', color: '#d4d4dc', wordBreak: 'break-all' }, payload.f);
        const errEl = makeEl('div', { fontSize: '12px', color: '#ff9c9c', wordBreak: 'break-word' }, `錯誤原因：${errMsg || '未知錯誤'}`);

        const btnBar = makeEl('div', { display: 'flex', gap: '6px', flexWrap: 'wrap', paddingTop: '2px' });
        const retryBtn = makeBtn('🔄 重試載入', '#b45309', () => loadMedia(true));
        const directBtn = makeBtn('🌐 嘗試同源 Referer 直開', '#1f6f8b', () => openDirectWithSameOriginReferer(payload.u[0]));
        const copyBtn = makeBtn('🔗 複製原圖連結', '#3a3a46', () => {
          copyText(payload.u[0]);
          copyBtn.textContent = '✓ 已複製';
          setTimeout(() => { copyBtn.textContent = '🔗 複製原圖連結'; }, 1400);
        });
        btnBar.append(retryBtn, directBtn, copyBtn);

        const linkList = makeEl('div', {
          display: 'flex', flexDirection: 'column', gap: '4px', paddingTop: '6px',
          borderTop: '1px solid rgba(255,255,255,0.1)', fontSize: '11px',
        });
        linkList.appendChild(makeEl('div', { color: '#9ca3af' }, '候選直連網址（點擊以同源 Referer 導向）：'));
        for (const u of payload.u) {
          const a = makeEl('a', { color: '#7dd3fc', wordBreak: 'break-all', textDecoration: 'underline' }, u);
          a.href = u;
          a.referrerPolicy = 'origin';
          linkList.appendChild(a);
        }

        card.append(titleEl, fileEl, errEl, btnBar, linkList);
        stage.appendChild(card);
        statusSpan.textContent = `${payload.l ? payload.l + ' · ' : ''}載入失敗`;
        setViewerTitle(`⚠️ 載入失敗 - ${payload.f}`);
      };

      const loadMedia = async (forceBustFirst = false) => {
        const seq = ++loadSeq;
        revokeCurrentBlob();
        activeImgEl = null;
        isZoomOriginal = false;
        saveBtn.style.display = 'none';
        zoomBtn.style.display = 'none';

        if (payload.k === 'hls') {
          while (stage.firstChild) stage.removeChild(stage.firstChild);
          const card = makeEl('div', {
            maxWidth: '560px', margin: '16px', padding: '18px 22px', borderRadius: '12px',
            background: 'rgba(24, 24, 30, 0.94)', border: '1px solid rgba(56, 189, 248, 0.4)',
            display: 'flex', flexDirection: 'column', gap: '10px',
          });
          const outArg = psPathQuote(`${OUT_DIR.replace(/[\\/]+$/, '')}\\${payload.f}`);
          const cmd = `ffmpeg -referer 'https://weibo.com/' -i ${psQuote(payload.u[0])} -c copy ${outArg}`;
          card.append(
            makeEl('div', { fontSize: '14px', fontWeight: '700', color: '#7dd3fc' }, `🎬 此項目為 HLS (.m3u8) 串流${payload.l ? ` (${payload.l})` : ''}`),
            makeEl('div', { fontSize: '12px', color: '#d4d4dc', wordBreak: 'break-all' }, payload.f),
            makeEl('div', { fontSize: '11px', color: '#9ca3af', wordBreak: 'break-all' }, payload.u[0])
          );
          const bar = makeEl('div', { display: 'flex', gap: '6px', flexWrap: 'wrap' });
          const ffBtn = makeBtn('📋 複製 FFmpeg 指令', '#0095f6', () => {
            copyText(cmd);
            ffBtn.textContent = '✓ 已複製 FFmpeg';
            setTimeout(() => { ffBtn.textContent = '📋 複製 FFmpeg 指令'; }, 1400);
          });
          const urlBtn = makeBtn('🔗 複製串流連結', '#3a3a46', () => {
            copyText(payload.u[0]);
            urlBtn.textContent = '✓ 已複製';
            setTimeout(() => { urlBtn.textContent = '🔗 複製串流連結'; }, 1400);
          });
          bar.append(ffBtn, urlBtn);
          card.appendChild(bar);
          stage.appendChild(card);
          statusSpan.textContent = `${payload.l ? payload.l + ' · ' : ''}HLS 串流`;
          setViewerTitle(`🎬 ${payload.f}`);
          return;
        }

        const kindLabel = payload.k === 'photo' ? '原圖' : payload.k === 'live' ? 'Live 短片' : '影片';
        setViewerTitle(`⏳ ${payload.f}`);
        statusSpan.textContent = `${payload.l ? payload.l + ' · ' : ''}載入中...`;
        const progEl = renderLoading(kindLabel);
        const viewerSpeedEst = createSpeedEstimator(1500);
        const onProgress = (loaded, total) => {
          if (seq !== loadSeq) return;
          const st = viewerSpeedEst.update(loaded, total);
          const pctPrefix = st.pct !== null ? `${st.pct}% · ` : '';
          const speedSuffix = st.speedText ? ` · ${st.speedText}` : '';
          progEl.textContent = `載入中 ${pctPrefix}${st.sizeText}${speedSuffix}`;
        };

        try {
          if (payload.k === 'photo') {
            const { blob, usedUrl } = await fetchVerifiedPhotoBlobFromUrls(payload.u, {
              timeoutMs: 30000,
              onProgress,
              forceBustFirst,
            });
            if (seq !== loadSeq) return;
            loadedBlob = blob;
            activeUsedUrl = usedUrl;
            currentBlobUrl = URL.createObjectURL(blob);

            const img = document.createElement('img');
            img.alt = payload.f;
            img.src = currentBlobUrl;
            Object.assign(img.style, {
              display: 'block', margin: 'auto', objectFit: 'contain',
              maxWidth: '100vw', maxHeight: '100vh', cursor: 'zoom-in',
            });
            img.addEventListener('click', () => applyZoom(!isZoomOriginal));
            activeImgEl = img;

            const srcTag = getViewerSourceTag(usedUrl, 'photo');
            const sizeText = fmtBytes(blob.size);
            const refreshMeta = (w, h) => {
              const dimText = w && h ? `${w}×${h}` : '';
              statusSpan.textContent = [payload.l, dimText, sizeText, srcTag].filter(Boolean).join(' · ');
              setViewerTitle(dimText ? `${payload.f} (${dimText})` : payload.f);
            };
            refreshMeta(payload.w, payload.h);
            img.addEventListener('load', () => refreshMeta(img.naturalWidth || payload.w, img.naturalHeight || payload.h));

            while (stage.firstChild) stage.removeChild(stage.firstChild);
            stage.appendChild(img);
            saveBtn.style.display = 'inline-block';
            zoomBtn.style.display = 'inline-block';
          } else {
            let fetched = null;
            let lastErr = new Error('影片載入失敗');
            for (const u of payload.u) {
              try {
                const res = await fetchBlobWithReferer(u, 180000, onProgress, 3, forceBustFirst);
                if (!res?.blob || res.blob.size < 1024 || String(res.blob.type || '').includes('text/html')) {
                  throw new Error('回傳非有效影片檔');
                }
                fetched = { blob: res.blob, usedUrl: u };
                break;
              } catch (e) {
                lastErr = e;
              }
            }
            if (!fetched) throw lastErr;
            if (seq !== loadSeq) return;

            loadedBlob = fetched.blob;
            activeUsedUrl = fetched.usedUrl;
            currentBlobUrl = URL.createObjectURL(fetched.blob);

            const video = document.createElement('video');
            video.controls = true;
            video.autoplay = true;
            video.muted = true;
            video.loop = true;
            video.playsInline = true;
            video.src = currentBlobUrl;
            Object.assign(video.style, {
              display: 'block', margin: 'auto', maxWidth: '100vw', maxHeight: '100vh', outline: 'none',
            });

            const srcTag = getViewerSourceTag(fetched.usedUrl, payload.k);
            const sizeText = fmtBytes(fetched.blob.size);
            const refreshMeta = (w, h) => {
              const dimText = w && h ? `${w}×${h}` : '';
              statusSpan.textContent = [payload.l, dimText, sizeText, srcTag].filter(Boolean).join(' · ');
              setViewerTitle(dimText ? `${payload.f} (${dimText})` : payload.f);
            };
            refreshMeta(payload.w, payload.h);
            video.addEventListener('loadedmetadata', () => {
              refreshMeta(video.videoWidth || payload.w, video.videoHeight || payload.h);
            });

            while (stage.firstChild) stage.removeChild(stage.firstChild);
            stage.appendChild(video);
            saveBtn.style.display = 'inline-block';
          }
        } catch (err) {
          if (seq !== loadSeq) return;
          renderError(kindLabel, err?.message || String(err));
        }
      };

      loadMedia(false);
      return true;
    };

    if (!init()) {
      const obs = new MutationObserver(() => {
        if (init()) {
          try { obs.disconnect(); } catch {}
        }
      });
      obs.observe(document, { childList: true });
    }
  };

  const buildPhotoTasks = (bundle, fallbackCode = 'photo') => {
    const { photos, videoItems, author, code, createdAt } = bundle;
    return photos.map((ph, i) => {
      const slideNo = ph.slideIndex || i + 1;
      const needIdx = photos.length > 1 || videoItems.length > 0 || (ph.slideIndex || 0) > 1;
      const suffix = needIdx ? `_p${slideNo}` : '';
      return {
        kind: 'photo',
        label: `p${slideNo}`,
        filename: buildMediaFilename(author, code || fallbackCode, suffix, ph.ext || 'jpg', createdAt),
        photo: ph,
        urls: getPhotoCandidateUrls(ph),
        width: ph.width || 0,
        height: ph.height || 0,
      };
    });
  };

  const buildLiveTasks = (bundle, fallbackCode = 'live') => {
    const { liveVideos, author, code, createdAt } = bundle;
    return liveVideos.map((lv, i) => {
      const slideNo = lv.slideIndex || i + 1;
      const idxTag = lv.slideIndex ? `_p${lv.slideIndex}` : liveVideos.length > 1 ? `_p${i + 1}` : '';
      return {
        kind: 'live',
        label: `p${slideNo} Live`,
        filename: buildMediaFilename(author, code || fallbackCode, `${idxTag}_live`, lv.ext || 'mov', createdAt),
        live: lv,
        urls: collectLiveUrls(lv),
      };
    });
  };

  const buildVideoTasks = (bundle) => {
    const { videoItems, author, code, createdAt } = bundle;
    return videoItems.map((item, i) => {
      const track = item.tracks.find((t) => !t.isHls) || null;
      const fb = track ? item.tracks.find((t) => !t.isHls && t.url !== track.url) : null;
      const hlsTrack = !track ? item.tracks[0] || null : null;
      const label = item.slideIndex
        ? `影片p${item.slideIndex}`
        : videoItems.length > 1
        ? `影片#${i + 1}`
        : '影片';
      const suffix = item.slideIndex ? `_p${item.slideIndex}` : videoItems.length > 1 ? `_${i + 1}` : '';
      const ext = track ? (track.ext === 'm3u8' ? 'mp4' : track.ext || 'mp4') : 'mp4';
      const urls = track
        ? [...new Set([track.url, fb?.url].filter(Boolean))]
        : hlsTrack?.url
        ? [hlsTrack.url]
        : [];
      return {
        kind: track ? 'video' : 'hls',
        label,
        filename: buildMediaFilename(author, code || item.oid || 'video', suffix, ext, createdAt),
        track,
        fallbackUrl: fb?.url || '',
        urls,
        width: track?.width || 0,
        height: track?.height || 0,
        errorReason: track ? '' : '僅有 HLS 串流 (.m3u8)',
      };
    });
  };

  const formatFailedItemsSummary = (failedTasks) => {
    const labels = failedTasks.map((t) => t.label);
    const detailTitle = failedTasks.map((t) => `${t.label}：${t.error || '失敗'}`).join('\n');
    const summaryText =
      failedTasks.length === 1 && failedTasks[0].error
        ? `${failedTasks[0].label}｜${failedTasks[0].error}`
        : labels.join('、');
    return { labelsText: labels.join('、'), summaryText, detailTitle };
  };

  const createDownloadStatusReporter = ({
    ownerKey = '',
    titleText = '',
    initialMeta = '連線中...',
    barColor = '#38bdf8',
  } = {}) => {
    const startedAt = Date.now();
    let lastProgressAt = startedAt;
    let lastRenderAt = 0;
    let lastLoaded = 0;
    let lastTotal = 0;
    let stopped = false;
    const estimator = createSpeedEstimator(1500);

    showToast(titleText, false, 0, {
      sticky: true,
      allowClose: false,
      ownerKey,
      meta: initialMeta,
      metaColor: '#9dd9ff',
      progressPct: 0,
      barColor,
    });

    const timer = setInterval(() => {
      if (stopped) return;
      const now = Date.now();
      const idleMs = now - lastProgressAt;
      if (idleMs < 1500) return;
      if (lastLoaded === 0) {
        updateToastProgress({
          meta: `等待 CDN 回應 (${Math.round((now - startedAt) / 1000)}s)...`,
          metaColor: '#fde68a',
        });
      } else {
        const pct = lastTotal > 0 ? Math.min(100, Math.round((lastLoaded / lastTotal) * 100)) : null;
        const pctPrefix = pct !== null ? `${pct}% · ` : '';
        updateToastProgress({
          meta: `${pctPrefix}${fmtByteProgress(lastLoaded, lastTotal)} · 0 KB/s (等待 CDN ${Math.round(idleMs / 1000)}s)`,
          metaColor: '#fde68a',
        });
      }
    }, 500);

    const onProgress = (loaded, total = 0) => {
      if (stopped) return;
      const now = Date.now();
      const hadBytes = lastLoaded > 0;
      lastProgressAt = now;
      lastLoaded = Math.max(0, Number(loaded) || 0);
      lastTotal = Math.max(0, Number(total) || 0);
      const st = estimator.update(lastLoaded, lastTotal, now);
      const isComplete = lastTotal > 0 && lastLoaded >= lastTotal;
      if (hadBytes && !isComplete && now - lastRenderAt < 120) return;
      lastRenderAt = now;

      const pctPrefix = st.pct !== null ? `${st.pct}% · ` : '';
      const speedSuffix = st.speedText ? ` · ${st.speedText}` : '';
      updateToastProgress({
        meta: `${pctPrefix}${st.sizeText}${speedSuffix}`,
        metaColor: '#9dd9ff',
        progressPct: st.pct !== null ? st.pct : (lastLoaded > 0 ? 50 : 0),
        barColor,
      });
    };

    const stop = () => {
      if (stopped) return;
      stopped = true;
      clearInterval(timer);
    };

    return { onProgress, stop };
  };

  const showBatchFailureToast = ({
    bundle,
    batchTitle,
    unitLabel,
    downloadedKind,
    okCount,
    failedTasks,
    isRetry = false,
    summaryMeta = '',
  }) => {
    const ownerKey = getPostOwnerKey(bundle);
    const { labelsText, summaryText, detailTitle } = formatFailedItemsSummary(failedTasks);
    const prefix = isRetry
      ? okCount > 0
        ? `⚠️ 重試失敗項目：成功 ${okCount} ${unitLabel}、仍失敗 ${failedTasks.length} ${unitLabel}`
        : `⚠️ 重試失敗項目：仍失敗 ${failedTasks.length} ${unitLabel}`
      : okCount > 0
      ? `⚠️ ${batchTitle}另存完成：成功 ${okCount} ${unitLabel}、失敗 ${failedTasks.length} ${unitLabel}`
      : `⚠️ ${batchTitle}另存失敗：失敗 ${failedTasks.length} ${unitLabel}`;
    const msg = `${prefix}（失敗項目：${summaryText}）`;

    const buildActions = () => [
      {
        label: `🔄 僅重試失敗項目 (${failedTasks.length})`,
        bg: '#b45309',
        title: `僅重試失敗項目：${labelsText}`,
        onClick: () =>
          runBatchDownloadTasks({
            bundle,
            tasks: failedTasks,
            batchTitle,
            unitLabel,
            downloadedKind,
            isRetry: true,
          }),
      },
      {
        label: `🖼️ 僅在新背景頁面開啟失敗項目 (${failedTasks.length})`,
        bg: '#1f6f8b',
        title: `僅在新背景頁面開啟失敗項目：${labelsText}`,
        onClick: async () => {
          const res = await openMediaItemsInBackgroundTabs(failedTasks, { sourceLabel: '失敗項目' });
          if (res?.skipped) return;
          const afterMsg =
            res.failedOpenTasks.length === 0
              ? `✓ 已於新背景分頁開啟 ${res.opened} 個失敗項目（${labelsText}）`
              : `⚠️ 已於背景開啟 ${res.opened} 個、遭阻擋 ${res.failedOpenTasks.length} 個（失敗項目：${labelsText}）`;
          showToast(afterMsg, res.failedOpenTasks.length > 0, 0, {
            sticky: true,
            allowClose: true,
            ownerKey,
            title: detailTitle,
            meta: summaryMeta,
            metaColor: res.failedOpenTasks.length > 0 ? '#fde68a' : '#86efac',
            actions: buildActions(),
          });
        },
      },
    ];

    showToast(msg, true, 0, {
      sticky: true,
      allowClose: true,
      ownerKey,
      title: detailTitle,
      meta: summaryMeta,
      metaColor: '#fde68a',
      progressPct: 100,
      barColor: '#f59e0b',
      actions: buildActions(),
    });
  };

  const executeOneBatchTask = async (task, { forceBustFirst = false, onProgress = null } = {}) => {
    if (task.kind === 'photo') {
      return downloadOnePhoto(task.photo, task.filename, { forceBustFirst, onProgress });
    }
    if (task.kind === 'live') {
      return downloadOneVideoWithFallback(
        task.live.url,
        task.live.fallbackUrls?.length ? task.live.fallbackUrls : task.live.fallbackUrl,
        task.filename,
        onProgress,
        true,
        forceBustFirst
      );
    }
    if (task.kind === 'video' && task.track) {
      return downloadOneVideoWithFallback(
        task.track.url,
        task.fallbackUrl || '',
        task.filename,
        onProgress,
        false,
        forceBustFirst
      );
    }
    throw new Error(task.errorReason || '不支援直接另存（僅有 HLS 串流）');
  };

  const runBatchDownloadTasks = async ({
    bundle,
    tasks,
    batchTitle,
    unitLabel,
    downloadedKind,
    isRetry = false,
  }) => {
    if (downloadBusy) {
      showToast('批次下載進行中，請稍候...', true);
      return;
    }
    if (!tasks || !tasks.length) return;

    const ownerKey = getPostOwnerKey(bundle);
    const batchStartAt = Date.now();
    downloadBusy = true;
    updateUi();
    const okTasks = [];
    const failedTasks = [];
    let lastSavedName = '';
    let totalBytesSaved = 0;

    try {
      for (let i = 0; i < tasks.length; i++) {
        const task = tasks[i];
        const progressPrefix = isRetry ? '重試失敗項目' : `正在另存${batchTitle}`;
        const reporter = createDownloadStatusReporter({
          ownerKey,
          titleText: `⏳ ${progressPrefix} (${i + 1}/${tasks.length}) [${task.label}]：${task.filename}`,
          initialMeta: '連線中...',
        });
        try {
          const res = await executeOneBatchTask(task, {
            forceBustFirst: isRetry,
            onProgress: reporter.onProgress,
          });
          totalBytesSaved += Number(res?.size) || 0;
          okTasks.push(task);
          lastSavedName = task.filename;
        } catch (err) {
          failedTasks.push({
            ...task,
            error: err?.message || String(err || '下載失敗'),
          });
        } finally {
          reporter.stop();
        }
        if (i < tasks.length - 1) {
          await sleep(task.kind === 'photo' ? 220 : task.kind === 'live' ? 260 : 300);
        }
      }

      if (okTasks.length > 0) markBundleDownloaded(bundle, downloadedKind, okTasks.length);
      const elapsedMs = Math.max(1, Date.now() - batchStartAt);
      const summaryMeta = [
        totalBytesSaved > 0 ? `共 ${fmtBytes(totalBytesSaved)}` : '',
        `耗時 ${fmtElapsed(elapsedMs)}`,
        totalBytesSaved > 0 ? `均速 ${fmtSpeed(totalBytesSaved / (elapsedMs / 1000))}` : '',
      ].filter(Boolean).join(' · ');

      if (failedTasks.length === 0) {
        const successMsg = isRetry
          ? `✓ 已完成重試並另存全部 ${okTasks.length} ${unitLabel}失敗項目！（末檔：${lastSavedName}）`
          : `✓ 已完成另存全部 ${okTasks.length} ${unitLabel}${batchTitle}！（末檔：${lastSavedName}）`;
        showToast(successMsg, false, 0, {
          sticky: true,
          allowClose: true,
          ownerKey,
          meta: summaryMeta,
          metaColor: '#86efac',
          progressPct: 100,
          barColor: '#22c55e',
        });
      } else {
        showBatchFailureToast({
          bundle,
          batchTitle,
          unitLabel,
          downloadedKind,
          okCount: okTasks.length,
          failedTasks,
          isRetry,
          summaryMeta,
        });
      }
    } finally {
      downloadBusy = false;
      updateUi();
    }
  };

  let openTabBusy = false;
  const openMediaItemsInBackgroundTabs = async (tasks, { sourceLabel = '原圖' } = {}) => {
    if (!tasks || !tasks.length) return { opened: 0, failedOpenTasks: [] };
    if (openTabBusy) {
      showToast('正在開啟背景分頁，請稍候...', true);
      return { opened: 0, failedOpenTasks: [], skipped: true };
    }
    openTabBusy = true;
    const hasGmTab = typeof GM_openInTab === 'function';
    let opened = 0;
    const failedOpenTasks = [];

    try {
      showToast(`🖼️ 正在於背景依序開啟 ${tasks.length} 個${sourceLabel}分頁...`, false, 15000);
      for (let i = tasks.length - 1; i >= 0; i--) {
        const task = tasks[i];
        const viewerUrl = encodeViewerPayload(task);
        let ok = false;
        if (hasGmTab) {
          try {
            GM_openInTab(viewerUrl, { active: false, insert: true, setParent: true });
            ok = true;
          } catch {}
        }
        if (!ok) {
          try {
            const win = window.open(viewerUrl, '_blank');
            if (win) ok = true;
          } catch {}
        }
        if (ok) opened++;
        else failedOpenTasks.push(task);
        if (i > 0) await sleep(140);
      }
      failedOpenTasks.reverse();
      return { opened, failedOpenTasks };
    } finally {
      openTabBusy = false;
    }
  };

  const handleOpenAllPhotos = async () => {
    const bundle = getCurrentMediaBundle();
    if (!bundle.photos.length) {
      showToast('本頁未偵測到照片原圖（可按 F5 重整或點「⚠️ 查API」）', true);
      return;
    }
    const tasks = buildPhotoTasks(bundle);
    const res = await openMediaItemsInBackgroundTabs(tasks, { sourceLabel: '原圖' });
    if (res?.skipped) return;
    if (res.failedOpenTasks.length === 0) {
      showToast(`✓ 已於背景開啟 ${res.opened} 張原圖檢視分頁（同源載入自動附帶 Referer，支援 Firefox / Chrome）`, false, 5500);
    } else {
      const blockedLabels = res.failedOpenTasks.map((t) => t.label).join('、');
      showToast(
        `⚠️ 已開啟 ${res.opened} 張、遭阻擋 ${res.failedOpenTasks.length} 張（${blockedLabels}；請允許彈出視窗或啟用 GM_openInTab）`,
        true,
        7500
      );
    }
  };

  const handleDownloadAllPhotos = async () => {
    if (downloadBusy) {
      showToast('批次下載進行中，請稍候...', true);
      return;
    }
    const bundle = getCurrentMediaBundle();
    if (!bundle.photos.length) {
      showToast('本頁未偵測到照片原圖', true);
      return;
    }
    await runBatchDownloadTasks({
      bundle,
      tasks: buildPhotoTasks(bundle, 'photo'),
      batchTitle: '照片',
      unitLabel: '張',
      downloadedKind: '照片',
      isRetry: false,
    });
  };

  const handleDownloadAllLiveVideos = async () => {
    if (downloadBusy) {
      showToast('批次下載進行中，請稍候...', true);
      return;
    }
    const bundle = getCurrentMediaBundle();
    if (!bundle.liveVideos.length) {
      showToast('本頁未偵測到 Live Photo 動態短片', true);
      return;
    }
    await runBatchDownloadTasks({
      bundle,
      tasks: buildLiveTasks(bundle, 'live'),
      batchTitle: 'Live 短片',
      unitLabel: '部',
      downloadedKind: 'Live短片',
      isRetry: false,
    });
  };

  const handleDownloadEverything = async () => {
    if (downloadBusy) {
      showToast('批次下載進行中，請稍候...', true);
      return;
    }
    const bundle = getCurrentMediaBundle();
    const tasks = [
      ...buildPhotoTasks(bundle, 'media'),
      ...buildLiveTasks(bundle, 'media'),
      ...buildVideoTasks(bundle),
    ];
    if (!tasks.length) {
      showToast('本頁尚未偵測到可下載媒體', true);
      return;
    }
    await runBatchDownloadTasks({
      bundle,
      tasks,
      batchTitle: '全部媒體',
      unitLabel: '個',
      downloadedKind: '全部媒體',
      isRetry: false,
    });
  };

  // ====== 網址複製與帳號／已下載紀錄管理 ======
  const handleUrlCopy = () => {
    const { pageId, post, lightbox, feedCard, uid, author } = getCurrentMediaBundle();
    const url = getCleanUrl(pageId, post, lightbox, feedCard);
    copyText(url);

    const visType = post?.visibility?.type || 'unknown';
    const isPrivate = visType !== 'public' && visType !== 'unknown';
    const code = feedCard?.code || pageId.code || post?.code || lightbox?.code || '';
    if (code && !isPrivate) {
      lastUrlCopy.code = code;
      lastUrlCopy.uid = uid;
      lastUrlCopy.name = author;
      lastUrlCopy.at = Date.now();
      updateUi();
    }
    showToast(`✓ 已複製乾淨網址（給外部 yt-dlp / gallery-dl）：${url}`);
  };

  const handleMarkExternalSuccess = () => {
    const { pageId, post, lightbox, feedCard, uid, author } = getCurrentMediaBundle();
    const visType = post?.visibility?.type || 'unknown';
    if (visType !== 'public' && visType !== 'unknown') {
      showToast('此貼文為非公開／受限貼文，不需記錄外部未登入成功', true);
      return;
    }
    const targetUid = uid || lastUrlCopy.uid;
    const targetName = author || lastUrlCopy.name;
    const code = feedCard?.code || pageId.code || post?.code || lightbox?.code || '';
    if (!targetUid && !targetName) {
      showToast('本頁未偵測到博主帳號資訊，無法記錄', true);
      return;
    }
    const rec = markExternalOkAccount(targetUid, targetName, code);
    if (lastUrlCopy.code === code) lastUrlCopy.code = '';
    updateUi();
    showToast(`✅ 已記錄 @${targetName || targetUid} 外部工具成功（${fmtTime(rec?.lastOkAt)}）`);
  };

  const getAuthorSpaceInfo = (bundle) => {
    let uid = String(bundle?.uid || '').trim();
    let author = String(bundle?.author || '').trim();
    if (!/^\d{5,}$/.test(uid)) uid = '';

    // 非燈箱／非動態卡片時，依序嘗試頁面本身的個人主頁 uid 與安全 DOM 備援
    if (!uid && !bundle?.isLightbox && !bundle?.isFeedCard) {
      const pageUid = String(bundle?.pageId?.uid || '').trim();
      if (/^\d{5,}$/.test(pageUid)) uid = pageUid;
    }
    if (!uid && !bundle?.isLightbox && !bundle?.isFeedCard) {
      const selectors = [
        '[class*="ProfileHeader"] a[href*="/u/"]',
        'article header a[href*="/u/"]',
        'article header a[usercard]',
      ];
      for (const sel of selectors) {
        const el = document.querySelector(sel);
        if (!el) continue;
        if (el.closest?.(`#${PANEL_ROOT_ID}`)) continue;
        if (el.closest?.('[class*="comment"], [class*="Comment"]')) continue;
        const hm = (el.getAttribute?.('href') || el.href || '').match(/\/u\/(\d{5,})/);
        if (hm) {
          uid = hm[1];
          if (!author) {
            const t = (el.getAttribute?.('aria-label') || el.textContent || '').trim();
            if (t && t.length <= 40) author = t;
          }
          break;
        }
        const uc = (el.getAttribute?.('usercard') || '').trim();
        if (/^\d{5,}$/.test(uc)) {
          uid = uc;
          if (!author) {
            const t = (el.getAttribute?.('aria-label') || el.textContent || '').trim();
            if (t && t.length <= 40) author = t;
          }
          break;
        }
      }
    }

    return {
      uid,
      author,
      url: uid ? `https://weibo.com/u/${uid}` : '',
    };
  };

  const handleCopyAuthorSpaceUrl = () => {
    const bundle = getCurrentMediaBundle();
    const { author, url } = getAuthorSpaceInfo(bundle);
    if (!url) {
      showToast('本頁尚未偵測到博主 UID（請先對準動態卡片或進入貼文／主頁）', true);
      return;
    }
    copyText(url);
    showToast(`✓ 已複製作者空間乾淨網址${author ? ` (@${author})` : ''}：${url}`);
  };

  const handleClearCurrentDownloaded = () => {
    const bundle = getCurrentMediaBundle();
    const removed = clearBundleDownloaded(bundle);
    updateUi();
    showToast(removed ? '✓ 已清除本篇的「已下載」標記' : '本篇目前沒有已下載標記');
  };

  const handleManageDownloadedRecords = () => {
    const map = loadDownloadedMap();
    const entries = Object.entries(map);
    if (!entries.length) {
      showToast('目前沒有任何本機「已下載」紀錄');
      return;
    }
    const preview = entries
      .sort((a, b) => (b[1].at || 0) - (a[1].at || 0))
      .slice(0, 25)
      .map(([k, r], i) => `${i + 1}. ${r.author ? `@${r.author} ` : ''}[${r.code || k}] ${r.kind}×${r.count} (${fmtTime(r.at)})`)
      .join('\n');
    const tail = entries.length > 25 ? `\n...（另有 ${entries.length - 25} 筆較舊紀錄）` : '';
    if (confirm(`本機「已下載」紀錄（共 ${entries.length} 篇，顯示最近 25 篇）：\n\n${preview}${tail}\n\n按「確定」清空全部已下載紀錄，按「取消」保留。`)) {
      saveDownloadedMap({});
      updateUi();
      showToast('✓ 已清空所有本機「已下載」紀錄');
    }
  };

  const handleExportRecords = () => {
    const map = loadAccountMap();
    const accounts = {};
    for (const [k, r] of Object.entries(map)) {
      if (!r || r.status !== 'ok') continue;
      accounts[k] = {
        uid: String(r.uid || ''), name: String(r.name || ''), status: 'ok',
        okCount: Number(r.okCount) || 0, lastOkAt: Number(r.lastOkAt) || 0,
        lastOkCode: String(r.lastOkCode || ''), updatedAt: Number(r.updatedAt) || 0,
      };
    }
    const count = Object.keys(accounts).length;
    if (!count) {
      showToast('目前沒有任何帳號紀錄可匯出', true);
      return;
    }
    const payload = {
      schema: 'weibo-passive-helper-records-v2',
      exportedAt: new Date().toISOString(),
      accounts,
    };
    copyText(JSON.stringify(payload, null, 2));
    showToast(`✓ 已將 ${count} 筆微博帳號紀錄（含時間戳 JSON）複製到剪貼簿`);
  };

  const handleImportRecords = () => {
    const raw = prompt('請貼上先前匯出的 JSON 紀錄（會依較新時間戳自動合併）：');
    if (!raw || !raw.trim()) return;
    try {
      const parsed = JSON.parse(raw);
      const incoming = parsed?.accounts && typeof parsed.accounts === 'object' ? parsed.accounts : parsed;
      if (!incoming || typeof incoming !== 'object') throw new Error('格式錯誤');
      const current = loadAccountMap();
      let mergedCount = 0;
      for (const [k, rec] of Object.entries(incoming)) {
        if (!k || !rec || rec.status !== 'ok') continue;
        const prev = current[k];
        const inUpdated = Number(rec.updatedAt) || Number(rec.lastOkAt) || 0;
        const prevUpdated = prev?.updatedAt || 0;
        if (!prev || inUpdated >= prevUpdated) {
          current[k] = {
            uid: String(rec.uid || prev?.uid || ''),
            name: String(rec.name || prev?.name || ''),
            status: 'ok',
            okCount: Math.max(Number(rec.okCount) || 0, prev?.okCount || 0),
            lastOkAt: Math.max(Number(rec.lastOkAt) || 0, prev?.lastOkAt || 0),
            lastOkCode: (Number(rec.lastOkAt) || 0) >= (prev?.lastOkAt || 0) ? String(rec.lastOkCode || '') : (prev?.lastOkCode || ''),
            updatedAt: Math.max(inUpdated, prevUpdated) || Date.now(),
          };
          mergedCount++;
        }
      }
      saveAccountMap(current);
      updateUi();
      showToast(`✓ 已成功匯入／合併 ${mergedCount} 筆帳號紀錄`);
    } catch (e) {
      showToast(`匯入失敗：JSON 格式不正確（${e?.message || e}）`, true);
    }
  };

  const handleManageRecords = () => {
    const map = loadAccountMap();
    const entries = Object.entries(map).filter(([, r]) => r && r.status === 'ok');
    if (!entries.length) {
      showToast('目前沒有任何本機帳號紀錄');
      return;
    }
    const text = entries
      .sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0))
      .map(([k, r], i) => {
        const label = r.name ? `@${r.name}${r.uid ? `(${r.uid})` : ''}` : k;
        const oPart = r.lastOkAt ? `成功:${r.okCount}次(${fmtTime(r.lastOkAt)})` : '';
        return `${i + 1}. ${label} [✅外部成功] ${oPart}`;
      })
      .join('\n');
    if (confirm(`本機微博帳號狀態紀錄（共 ${entries.length} 個）：\n\n${text}\n\n按「確定」清空全部紀錄，按「取消」保留。`)) {
      saveAccountMap({});
      updateUi();
      showToast('✓ 已清空所有本機帳號紀錄');
    }
  };

  const handleCyclePhotoMode = () => {
    const cur = getPhotoMode();
    const next = PHOTO_MODES[(PHOTO_MODES.indexOf(cur) + 1) % PHOTO_MODES.length];
    setPhotoMode(next);
    updateUi();
    showToast(`✓ 原圖下載策略已切換：${PHOTO_MODE_LABELS[next]}`, false, 5500);
  };

  const handleToggleRightClick = () => {
    const next = !getUnlockRightClick();
    setUnlockRightClick(next);
    showToast(next ? '🔓 已啟用解除圖片／影片右鍵限制' : '🔒 已停用右鍵解鎖（恢復微博預設）');
  };

  const handleDumpToClipboard = () => {
    const bundle = getCurrentMediaBundle();
    const { pageId, post, lightbox, feedCard, author, uid, code, createdAt, photos, liveVideos, videoItems, totalCached } = bundle;
    if (!photos.length && !liveVideos.length && !videoItems.length) {
      showToast('本頁尚未偵測到任何媒體（可按 F5 重整或點「⚠️ 查API」）', true);
      return;
    }

    const lines = [];
    const comp = getCompositionInfo(bundle);
    const dlRec = getDownloadedRecord(bundle);
    lines.push('=== 微博媒體偵測報告 ===');
    lines.push(`頁面網址: ${location.href}`);
    lines.push(`乾淨網址: ${getCleanUrl(pageId, post, lightbox, feedCard)}`);
    lines.push(`貼文短碼: ${code || '-'} (mid=${post?.mid || feedCard?.mid || lightbox?.mid || pageId.mid || '-'})`);
    lines.push(`發文日期: ${createdAt ? `${fmtDateCompact(createdAt)} (${createdAt})` : '(未知)'}`);
    lines.push(`作者帳號: ${author ? '@' + author : '(未知)'}${uid ? ` (UID: ${uid})` : ''}${post?.isRepost ? ` [轉發原博：@${post.mediaOwnerName}]` : ''}`);
    if (uid) lines.push(`作者空間: https://weibo.com/u/${uid}`);
    lines.push(`可見範圍: ${post?.visibility?.label || '未知'}`);
    lines.push(`已下載過: ${dlRec ? `是 (${dlRec.kind}×${dlRec.count} @ ${fmtTime(dlRec.at)})` : '否'}`);
    lines.push(`貼文組成: ${comp.text}`);
    lines.push(`原圖模式: ${PHOTO_MODE_LABELS[getPhotoMode()]}`);
    lines.push(`快取總數: ${totalCached} 篇`);
    lines.push('');

    if (videoItems.length) {
      videoItems.forEach((item, idx) => {
        const slideNote = item.slideIndex ? `第${item.slideIndex}格` : `#${idx + 1}`;
        lines.push(`--- [影片 ${slideNote}｜oid=${item.oid || '-'}] (${item.tracks.length} 條清晰度) ---`);
        if (item.coverUrl) lines.push(`  封面原圖: ${item.coverUrl}`);
        item.tracks.forEach((t, ti) => {
          lines.push(`  V${ti + 1}. [${t.hdrKind || 'SDR'}] ${formatTrackShort(t)} | (${t.source})`);
          lines.push(`      ${t.url}`);
        });
        lines.push('');
      });
    }

    if (photos.length) {
      lines.push(`[圖片原圖 (${photos.length} 張)]`);
      photos.forEach((ph, i) => {
        const tags = [];
        if (ph.isLive) tags.push('Live圖');
        if (ph.isLong) tags.push(`長圖 1:${ph.aspectRatio}`);
        if (ph.isGif) tags.push('GIF');
        const suffix = photos.length > 1 || videoItems.length > 0 || (ph.slideIndex || 0) > 1 ? `_p${ph.slideIndex || i + 1}` : '';
        const fname = buildMediaFilename(author, code || 'photo', suffix, ph.ext || 'jpg', createdAt);
        lines.push(`  I${i + 1}. [第${ph.slideIndex || i + 1}張] ${ph.width || '?'}x${ph.height || '?'}${tags.length ? ` (${tags.join('·')})` : ''} → ${fname}`);
        lines.push(`      API最大原圖 : ${ph.url}`);
        if (ph.oslargeUrl) lines.push(`      無水印oslarge: ${ph.oslargeUrl}`);
        if (ph.hdApiUrl) lines.push(`      官方原圖端點 : ${ph.hdApiUrl}`);
      });
      lines.push('');
    }

    if (liveVideos.length) {
      lines.push(`[Live Photo 動態短片 (${liveVideos.length} 部)]`);
      liveVideos.forEach((lv, i) => {
        const idxTag = lv.slideIndex ? `_p${lv.slideIndex}` : liveVideos.length > 1 ? `_p${i + 1}` : '';
        const fname = buildMediaFilename(author, code || 'live', `${idxTag}_live`, lv.ext || 'mov', createdAt);
        lines.push(`  L${i + 1}. [第${lv.slideIndex || i + 1}張Live${lv.isHd ? '·HD' : ''}] → ${fname}`);
        lines.push(`      ${lv.url}`);
        if (lv.fallbackUrl) lines.push(`      備援直連: ${lv.fallbackUrl}`);
      });
      lines.push('');
    }

    copyText(lines.join('\n'));
    const vTrackTotal = videoItems.reduce((s, x) => s + x.tracks.length, 0);
    showToast(`✓ 已複製格式報告（${vTrackTotal} 條影片流 + ${photos.length} 張原圖 + ${liveVideos.length} 部 Live 短片）`);
  };

  // ====== 頁面懸浮下載列（可拖放＋記憶位置＋已下載徽章＋相簿燈箱自動彈出前景＋100% Trusted Types 安全）======
  const ui = {
    root: null, panel: null, miniBtn: null,
    privBadge: null, dlBadge: null, badge: null,
    info: null, hint: null, hintText: null, unflagBtn: null,
    currentRecordKey: '',
    vidBtn: null, qualBtn: null, urlBtn: null, authorUrlBtn: null, ffmpegBtn: null, okBtn: null, apiBtn: null, btnRow: null,
    photoRow: null, openPhotosBtn: null, savePhotosBtn: null, saveLiveBtn: null, saveAllBtn: null,
    toast: null, toastMsg: null, toastMeta: null, toastBarWrap: null, toastBarFill: null,
    toastActions: null, toastTimer: null, stickyToastOwnerKey: '',
    userCollapsed: false, miniWasDragged: false,
  };

  const makeEl = (tag, styles = {}, text = '') => {
    const el = document.createElement(tag);
    Object.assign(el.style, styles);
    if (text) el.textContent = text;
    return el;
  };

  const makeBtn = (label, bg, onClick) => {
    const btn = makeEl('button', {
      background: bg, color: '#fff', border: '1px solid rgba(255,255,255,0.18)',
      borderRadius: '6px', padding: '5px 8px', fontSize: '12px', fontWeight: '600',
      cursor: 'pointer', lineHeight: '1.2', whiteSpace: 'nowrap',
    }, label);
    btn.type = 'button';
    btn.addEventListener('click', (e) => { e.stopPropagation(); onClick(); });
    return btn;
  };

  const clampAndApplyPos = (left, top) => {
    if (!ui.root) return;
    const rect = ui.root.getBoundingClientRect();
    const w = rect.width || 310;
    const h = rect.height || 100;
    const clampedL = Math.min(Math.max(8, left), Math.max(8, window.innerWidth - w - 8));
    const clampedT = Math.min(Math.max(8, top), Math.max(8, window.innerHeight - h - 8));
    ui.root.style.left = `${Math.round(clampedL)}px`;
    ui.root.style.top = `${Math.round(clampedT)}px`;
    ui.root.style.right = 'auto';
    return { left: clampedL, top: clampedT };
  };

  const applySavedPos = () => {
    if (!ui.root) return;
    const saved = loadSavedPos();
    if (saved) clampAndApplyPos(saved.left, saved.top);
    else {
      ui.root.style.left = 'auto';
      ui.root.style.right = '16px';
      ui.root.style.top = '68px';
    }
  };

  const resetPanelPos = () => {
    clearSavedPos();
    applySavedPos();
    showToast('✓ 已重置懸浮列位置至右上角');
  };

  const attachDrag = (handleEl, { isMini = false } = {}) => {
    handleEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      if (!isMini && e.target.closest('button')) return;
      const rect = ui.root.getBoundingClientRect();
      const startX = e.clientX;
      const startY = e.clientY;
      const origLeft = rect.left;
      const origTop = rect.top;
      let dragged = false;
      if (!isMini) handleEl.style.cursor = 'grabbing';
      const onMove = (ev) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        if (!dragged && Math.hypot(dx, dy) < 5) return;
        dragged = true;
        clampAndApplyPos(origLeft + dx, origTop + dy);
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        if (!isMini) handleEl.style.cursor = 'grab';
        if (dragged) {
          const finalRect = ui.root.getBoundingClientRect();
          savePos(finalRect.left, finalRect.top);
          if (isMini) {
            ui.miniWasDragged = true;
            setTimeout(() => { ui.miniWasDragged = false; }, 100);
          }
        }
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });
  };

  const getPostOwnerKey = (bundle) => {
    if (!bundle) return location.pathname;
    return (
      bundle.code ||
      bundle.post?.mid ||
      bundle.pageId?.mid ||
      bundle.pageId?.oid ||
      bundle.lightbox?.mid ||
      bundle.lightbox?.pid ||
      bundle.feedCard?.mid ||
      bundle.feedCard?.code ||
      bundle.feedCard?.oid ||
      location.pathname
    );
  };

  const hideToast = () => {
    clearTimeout(ui.toastTimer);
    ui.toastTimer = null;
    ui.stickyToastOwnerKey = '';
    if (ui.toast) ui.toast.style.display = 'none';
    if (ui.toastMsg) {
      ui.toastMsg.textContent = '';
      ui.toastMsg.removeAttribute('title');
    }
    if (ui.toastMeta) {
      ui.toastMeta.textContent = '';
      ui.toastMeta.style.display = 'none';
    }
    if (ui.toastBarWrap) ui.toastBarWrap.style.display = 'none';
    if (ui.toastBarFill) ui.toastBarFill.style.width = '0%';
    if (ui.toastActions) {
      while (ui.toastActions.firstChild) ui.toastActions.removeChild(ui.toastActions.firstChild);
      ui.toastActions.style.display = 'none';
    }
  };

  const updateToastProgress = ({ meta = '', metaColor = '', progressPct = null, barColor = '' } = {}) => {
    if (ui.toastMeta) {
      if (meta) {
        ui.toastMeta.textContent = meta;
        ui.toastMeta.style.display = 'block';
        if (metaColor) ui.toastMeta.style.color = metaColor;
      } else {
        ui.toastMeta.textContent = '';
        ui.toastMeta.style.display = 'none';
      }
    }
    if (ui.toastBarWrap && ui.toastBarFill) {
      if (typeof progressPct === 'number' && Number.isFinite(progressPct)) {
        const pct = Math.min(100, Math.max(0, Math.round(progressPct)));
        ui.toastBarWrap.style.display = 'block';
        ui.toastBarFill.style.width = `${pct}%`;
        if (barColor) ui.toastBarFill.style.background = barColor;
      }
    }
  };

  const showToast = (msg, isWarn = false, duration = 4500, options = null) => {
    if (!ui.toast || !ui.toastMsg || !ui.toastActions) { console.log('[Weibo Helper]', msg); return; }
    if (ui.panel && ui.panel.style.display === 'none') {
      ui.panel.style.display = 'flex';
      ui.miniBtn.style.display = 'none';
      applySavedPos();
    }
    clearTimeout(ui.toastTimer);
    ui.toastTimer = null;

    ui.toastMsg.textContent = msg;
    ui.toastMsg.style.color = isWarn ? '#ffd166' : '#7ef29d';
    if (options?.title) ui.toastMsg.title = String(options.title);
    else ui.toastMsg.removeAttribute('title');

    if (ui.toastMeta) {
      const metaText = typeof options?.meta === 'string' ? options.meta : '';
      ui.toastMeta.textContent = metaText;
      ui.toastMeta.style.display = metaText ? 'block' : 'none';
      ui.toastMeta.style.color = options?.metaColor || (isWarn ? '#fde68a' : '#9dd9ff');
    }

    if (ui.toastBarWrap && ui.toastBarFill) {
      if (typeof options?.progressPct === 'number' && Number.isFinite(options.progressPct)) {
        const pct = Math.min(100, Math.max(0, Math.round(options.progressPct)));
        ui.toastBarWrap.style.display = 'block';
        ui.toastBarFill.style.width = `${pct}%`;
        ui.toastBarFill.style.background = options?.barColor || (isWarn ? '#f59e0b' : '#38bdf8');
      } else {
        ui.toastBarWrap.style.display = 'none';
        ui.toastBarFill.style.width = '0%';
      }
    }

    while (ui.toastActions.firstChild) ui.toastActions.removeChild(ui.toastActions.firstChild);
    const actions = Array.isArray(options?.actions) ? options.actions : [];
    const sticky = Boolean(options?.sticky || duration === 0);
    const allowClose = options?.allowClose !== false;

    if (actions.length || (sticky && allowClose)) {
      for (const act of actions) {
        if (!act || !act.label || typeof act.onClick !== 'function') continue;
        const btn = makeBtn(act.label, act.bg || '#3a3a46', () => act.onClick());
        Object.assign(btn.style, { padding: '3px 7px', fontSize: '11px' });
        if (act.title) btn.title = act.title;
        ui.toastActions.appendChild(btn);
      }
      if (allowClose) {
        const closeBtn = makeBtn('✕', 'rgba(255,255,255,0.12)', () => hideToast());
        Object.assign(closeBtn.style, {
          padding: '3px 6px', fontSize: '11px', color: '#ccc', marginLeft: 'auto',
        });
        closeBtn.title = '關閉此提示';
        ui.toastActions.appendChild(closeBtn);
      }
      ui.toastActions.style.display = 'flex';
    } else {
      ui.toastActions.style.display = 'none';
    }

    ui.toast.style.display = 'flex';
    if (sticky) {
      ui.stickyToastOwnerKey = String(options?.ownerKey || '');
    } else {
      ui.stickyToastOwnerKey = '';
      ui.toastTimer = setTimeout(() => { hideToast(); }, duration);
    }

    const savedPos = loadSavedPos();
    if (savedPos) clampAndApplyPos(savedPos.left, savedPos.top);
  };

  const setCollapsed = (collapsed, manual = false) => {
    if (manual) ui.userCollapsed = collapsed;
    if (!ui.panel || !ui.miniBtn) return;
    ui.panel.style.display = collapsed ? 'none' : 'flex';
    ui.miniBtn.style.display = collapsed ? 'inline-flex' : 'none';
    const p = loadSavedPos();
    if (p) clampAndApplyPos(p.left, p.top);
  };

  const mountUi = () => {
    if (!document.body || (ui.root && document.body.contains(ui.root))) return;

    const root = makeEl('div', {
      position: 'fixed', top: '68px', right: '16px', zIndex: '2147483647',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif', userSelect: 'none',
    });
    root.id = PANEL_ROOT_ID;
    // 防止在相簿大圖燈箱前景點擊面板時誤關微博燈箱
    root.addEventListener('click', (e) => e.stopPropagation());
    root.addEventListener('mousedown', (e) => e.stopPropagation());

    const miniBtn = makeBtn('WB ⬇', 'rgba(24, 24, 30, 0.94)', () => {
      if (ui.miniWasDragged) return;
      setCollapsed(false, true);
    });
    Object.assign(miniBtn.style, {
      display: 'none',
      border: '1.5px solid #ff8200',
      color: '#ffb86c',
      boxShadow: '0 4px 14px rgba(255, 130, 0, 0.32)',
    });
    miniBtn.title = '點擊展開，按住可拖動位置';

    const panel = makeEl('div', {
      display: 'flex', flexDirection: 'column', gap: '6px',
      minWidth: '310px', maxWidth: '465px', padding: '8px 10px',
      background: 'rgba(20, 20, 26, 0.93)', backdropFilter: 'blur(8px)', color: '#f4f4f6',
      border: '1px solid rgba(255,255,255,0.16)', borderRadius: '10px',
      boxShadow: '0 6px 20px rgba(0,0,0,0.45)', fontSize: '12px',
    });

    const header = makeEl('div', {
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      gap: '6px', cursor: 'grab', paddingBottom: '2px',
    });
    header.title = '按住此標題列可拖動位置；雙擊重置回右上角';
    header.addEventListener('dblclick', (e) => {
      if (e.target.closest('button')) return;
      e.stopPropagation();
      resetPanelPos();
    });

    const titleWrap = makeEl('div', { display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' });
    const dragGrip = makeEl('span', { color: '#777', fontSize: '12px', letterSpacing: '-1px' }, '⋮⋮');
    const title = makeEl('span', { fontWeight: '700', letterSpacing: '0.2px', color: '#ff9f43' }, '微博下載');
    const privBadge = makeEl('span', {
      padding: '2px 5px', borderRadius: '4px', fontSize: '11px', fontWeight: '700',
      background: 'rgba(255,255,255,0.1)', color: '#bbb',
    }, '...');
    const dlBadge = makeEl('span', {
      display: 'none', padding: '2px 6px', borderRadius: '4px', fontSize: '11px', fontWeight: '700',
      background: 'rgba(34, 197, 94, 0.25)', color: '#86efac', border: '1px solid rgba(134, 239, 172, 0.45)',
      cursor: 'pointer',
    }, '✓ 已下載');
    dlBadge.addEventListener('click', (e) => {
      e.stopPropagation();
      if (confirm('要清除本篇的「✓ 已下載」標記嗎？')) handleClearCurrentDownloaded();
    });
    const badge = makeEl('span', {
      padding: '2px 6px', borderRadius: '4px', fontSize: '11px', fontWeight: '700',
      background: 'rgba(255,255,255,0.12)', color: '#ccc',
    }, '掃描中');
    titleWrap.append(dragGrip, title, privBadge, dlBadge, badge);

    const hideBtn = makeBtn('—', 'transparent', () => setCollapsed(true, true));
    Object.assign(hideBtn.style, { padding: '1px 6px', border: 'none', color: '#aaa' });
    header.append(titleWrap, hideBtn);

    const info = makeEl('div', {
      fontSize: '11px', color: '#c9c9d1', lineHeight: '1.35', wordBreak: 'break-all',
    }, '等待被動偵測微博媒體...');

    const hint = makeEl('div', {
      display: 'none', alignItems: 'center', justifyContent: 'space-between', gap: '6px',
      fontSize: '11px', lineHeight: '1.35', padding: '4px 6px', borderRadius: '5px',
      background: 'rgba(255,255,255,0.06)',
    });
    const hintText = makeEl('span', { flex: '1', wordBreak: 'break-word' });
    const unflagBtn = makeBtn('清除紀錄', 'rgba(255,255,255,0.12)', () => {
      if (!ui.currentRecordKey) return;
      removeAccountRecords([ui.currentRecordKey]);
      updateUi();
      showToast('✓ 已清除此博主的本機狀態紀錄');
    });
    Object.assign(unflagBtn.style, {
      display: 'none', padding: '2px 6px', fontSize: '10px', color: '#ddd',
      border: '1px solid rgba(255,255,255,0.28)',
    });
    unflagBtn.title = '忘記此博主的外部工具成功紀錄';
    hint.append(hintText, unflagBtn);

    const btnRow = makeEl('div', { display: 'flex', gap: '5px', flexWrap: 'wrap' });
    const vidBtn = makeBtn('⬇ 另存影片', '#ff8200', () => handleVideoDownload(false));
    vidBtn.title = '直接由瀏覽器下載最高畫質單檔影片（免 FFmpeg；僅直連可下載時顯示於照片列）';
    const qualBtn = makeBtn('🎛️ 畫質', '#3a3a46', () => handleVideoDownload(true));
    qualBtn.title = '手動選擇清晰度或編碼（如 4K / 1080p / HEVC / H.264）';
    const urlBtn = makeBtn('🔗 複製網址', '#3a3a46', handleUrlCopy);
    urlBtn.title = '複製乾淨微博連結，給外部 yt-dlp / gallery-dl 使用';
    const authorUrlBtn = makeBtn('👤 作者空間', '#3a3a46', handleCopyAuthorSpaceUrl);
    authorUrlBtn.title = '複製作者空間乾淨網址（https://weibo.com/u/...）';
    const ffmpegBtn = makeBtn('複製FFmpeg指令', '#0095f6', handleCopyFfmpegCommand);
    ffmpegBtn.title = 'HLS 備援：複製 PowerShell FFmpeg 下載指令';
    ffmpegBtn.style.display = 'none';
    const okBtn = makeBtn('✓ 外部OK', '#264032', handleMarkExternalSuccess);
    okBtn.title = '可選：外部工具下載成功後點一下，記錄此博主成功時間戳';
    const dumpBtn = makeBtn('📋 格式', '#3a3a46', handleDumpToClipboard);
    dumpBtn.title = '複製所有偵測到的影片流、封面原圖、原圖直連與 Live Photo 清單';
    const apiBtn = makeBtn('⚠️ 查API', '#8a4b08', handleManualApiLookup);
    apiBtn.title = '手動單次補查貼文 API 或影片高畫質 TV 介面（內建 5 秒冷卻與自動熔斷）';
    btnRow.append(urlBtn, authorUrlBtn, ffmpegBtn, vidBtn, qualBtn, okBtn, dumpBtn, apiBtn);

    const photoRow = makeEl('div', {
      display: 'none', gap: '5px', flexWrap: 'wrap',
      paddingTop: '4px', borderTop: '1px solid rgba(255,255,255,0.1)',
    });
    const openPhotosBtn = makeBtn('🖼️ 背景開原圖', '#2c5478', handleOpenAllPhotos);
    openPhotosBtn.title = '在背景分頁開啟所有原圖（透過同源檢視分頁繞過 403 防盜鏈，支援 Firefox / Chrome）';
    const savePhotosBtn = makeBtn('💾 另存全部照片', '#264032', handleDownloadAllPhotos);
    savePhotosBtn.title = '批次另存所有原圖（含長圖／GIF；檔名自動附發文日期）';
    const saveLiveBtn = makeBtn('🎞️ 另存 Live', '#5b3a8c', handleDownloadAllLiveVideos);
    saveLiveBtn.title = '批次另存所有 Live Photo 動態短片（.mov / .mp4）';
    const saveAllBtn = makeBtn('📦 全部另存', '#0e7490', handleDownloadEverything);
    saveAllBtn.title = '一次依序下載本篇所有照片、Live 短片與影片';
    photoRow.append(openPhotosBtn, savePhotosBtn, saveLiveBtn, saveAllBtn);

    const toast = makeEl('div', {
      display: 'none', flexDirection: 'column', gap: '5px',
      fontSize: '11px', lineHeight: '1.35',
      paddingTop: '5px', borderTop: '1px solid rgba(255,255,255,0.12)',
    });
    const toastMsg = makeEl('div', { wordBreak: 'break-word' });
    const toastMeta = makeEl('div', {
      display: 'none', fontSize: '10.5px', color: '#9dd9ff',
      fontVariantNumeric: 'tabular-nums', wordBreak: 'break-word',
    });
    const toastBarWrap = makeEl('div', {
      display: 'none', width: '100%', height: '3px', borderRadius: '2px',
      background: 'rgba(255,255,255,0.12)', overflow: 'hidden',
    });
    const toastBarFill = makeEl('div', {
      height: '100%', width: '0%', background: '#38bdf8', transition: 'width 0.12s linear',
    });
    toastBarWrap.appendChild(toastBarFill);
    const toastActions = makeEl('div', {
      display: 'none', gap: '5px', flexWrap: 'wrap', alignItems: 'center',
    });
    toast.append(toastMsg, toastMeta, toastBarWrap, toastActions);

    panel.append(header, info, hint, btnRow, photoRow, toast);
    root.append(miniBtn, panel);
    document.body.appendChild(root);

    Object.assign(ui, {
      root, panel, miniBtn, privBadge, dlBadge, badge, info, hint, hintText, unflagBtn,
      vidBtn, qualBtn, urlBtn, authorUrlBtn, ffmpegBtn, okBtn, apiBtn, btnRow, photoRow, openPhotosBtn, savePhotosBtn, saveLiveBtn, saveAllBtn,
      toast, toastMsg, toastMeta, toastBarWrap, toastBarFill, toastActions,
    });

    attachDrag(header, { isMini: false });
    attachDrag(miniBtn, { isMini: true });
    applySavedPos();
    updateUi();
  };

  const updatePhotoRow = ({ photos, liveVideos, videoItems, isLightbox, post }) => {
    const pCount = photos.length;
    const lCount = liveVideos.length;
    const vCount = videoItems.length;
    const topTrack = videoItems[0]?.tracks[0] || null;
    const hasDirectVideo = Boolean(topTrack && !topTrack.isHls);
    // 直連可下載影片時，將「另存影片」移至照片列「另存全部照片」之後；其餘情況隱藏
    if (ui.vidBtn && ui.photoRow && ui.saveLiveBtn) {
      if (hasDirectVideo) {
        ui.photoRow.insertBefore(ui.vidBtn, ui.saveLiveBtn);
        ui.vidBtn.style.display = 'inline-block';
      } else {
        ui.vidBtn.style.display = 'none';
      }
    }
    if (!pCount && !lCount && !hasDirectVideo) {
      ui.photoRow.style.display = 'none';
      return;
    }
    ui.photoRow.style.display = 'flex';
    const recommendBatchSave = pCount >= PHOTO_RECOMMEND_THRESHOLD;
    const singleLightboxLabel = isLightbox && !post && pCount === 1;

    if (pCount > 0) {
      ui.openPhotosBtn.style.display = 'inline-block';
      ui.savePhotosBtn.style.display = 'inline-block';
      ui.openPhotosBtn.textContent = singleLightboxLabel ? '🖼️ 背景開此原圖' : `🖼️ 背景開原圖 (${pCount}張)`;
      ui.openPhotosBtn.style.background = recommendBatchSave ? '#3a3a46' : '#1f6f8b';

      if (downloadBusy) {
        ui.savePhotosBtn.textContent = '⏳ 另存中...';
        ui.savePhotosBtn.disabled = true;
        ui.savePhotosBtn.style.opacity = '0.7';
        ui.savePhotosBtn.style.cursor = 'wait';
      } else {
        ui.savePhotosBtn.disabled = false;
        ui.savePhotosBtn.style.opacity = '1';
        ui.savePhotosBtn.style.cursor = 'pointer';
        if (recommendBatchSave) {
          ui.savePhotosBtn.textContent = `⭐ 另存全部照片 (${pCount}張)`;
          ui.savePhotosBtn.style.background = '#16a34a';
          ui.savePhotosBtn.style.border = '1px solid #86efac';
          ui.savePhotosBtn.style.boxShadow = '0 0 8px rgba(22, 163, 74, 0.55)';
        } else {
          ui.savePhotosBtn.textContent = singleLightboxLabel ? '💾 另存此原圖' : `💾 另存全部照片 (${pCount}張)`;
          ui.savePhotosBtn.style.background = '#2b593f';
          ui.savePhotosBtn.style.border = '1px solid rgba(255,255,255,0.18)';
          ui.savePhotosBtn.style.boxShadow = 'none';
        }
      }
    } else {
      ui.openPhotosBtn.style.display = 'none';
      ui.savePhotosBtn.style.display = 'none';
    }

    if (lCount > 0) {
      ui.saveLiveBtn.style.display = 'inline-block';
      ui.saveLiveBtn.textContent = downloadBusy ? '⏳ 下載中...' : `🎞️ 另存 Live (${lCount}部)`;
      ui.saveLiveBtn.disabled = downloadBusy;
      ui.saveLiveBtn.style.opacity = downloadBusy ? '0.7' : '1';
    } else {
      ui.saveLiveBtn.style.display = 'none';
    }

    const kindsCount = (pCount > 0 ? 1 : 0) + (lCount > 0 ? 1 : 0) + (vCount > 0 ? 1 : 0);
    if (kindsCount >= 2) {
      ui.saveAllBtn.style.display = 'inline-block';
      ui.saveAllBtn.textContent = downloadBusy ? '⏳ 處理中...' : `📦 全部另存 (${pCount + lCount + vCount})`;
      ui.saveAllBtn.disabled = downloadBusy;
      ui.saveAllBtn.style.opacity = downloadBusy ? '0.7' : '1';
    } else {
      ui.saveAllBtn.style.display = 'none';
    }
  };

  let lastLightboxActive = false;
  let lastLightboxSig = '';

  const updateUi = () => {
    if (!ui.root || !document.body?.contains(ui.root)) {
      mountUi();
      if (!ui.root) return;
    }

    const bundle = getCurrentMediaBundle();
    if (!downloadBusy && ui.stickyToastOwnerKey && getPostOwnerKey(bundle) !== ui.stickyToastOwnerKey) {
      hideToast();
    }
    const { pageId, post, domFb, lightbox, isLightbox, feedCard, isFeedCard, author, uid, code, createdAt, photos, liveVideos, videoItems } = bundle;
    const isMediaPage = pageId.kind === 'status' || pageId.kind === 'tv';
    const hasActiveSurface = isMediaPage || isLightbox || isFeedCard;

    // 相簿頁／動態頁點開大圖燈箱時自動彈出到前景，關閉燈箱後自動收合
    if (isLightbox && !lastLightboxActive) {
      ui.userCollapsed = false;
      setCollapsed(false, false);
    } else if (!isLightbox && lastLightboxActive && !isMediaPage && !isFeedCard && !ui.userCollapsed) {
      setCollapsed(true, false);
    } else if (!ui.userCollapsed) {
      setCollapsed(!hasActiveSurface, false);
    }
    lastLightboxActive = isLightbox;
    lastLightboxSig = isLightbox ? (lightbox?.src || '') : '';

    // 已下載過標記徽章
    const dlRec = getDownloadedRecord(bundle);
    if (dlRec) {
      ui.dlBadge.style.display = 'inline-block';
      ui.dlBadge.textContent = '✓ 已下載';
      ui.dlBadge.title = `已於 ${fmtTime(dlRec.at)} 下載（${dlRec.kind} ×${dlRec.count}）｜點擊可清除本篇已下載標記`;
    } else {
      ui.dlBadge.style.display = 'none';
    }

    // 手動查 API 按鈕狀態
    const targetStatusId =
      pageId.kind === 'status'
        ? pageId.code || pageId.mid
        : lightbox?.code || lightbox?.mid || feedCard?.code || feedCard?.mid || '';
    const feedOid = feedCard?.oid && !apiState.queriedOids.has(feedCard.oid) ? feedCard.oid : '';
    const unqueriedOid =
      pageId.kind === 'tv' && pageId.oid && !apiState.queriedOids.has(pageId.oid)
        ? pageId.oid
        : videoItems.map((v) => v.oid).find((oid) => oid && !apiState.queriedOids.has(oid)) || feedOid || '';
    const statusQueried = Boolean(targetStatusId && apiState.queriedStatuses.has(targetStatusId));

    if (apiState.blocked) {
      ui.apiBtn.textContent = '⛔ 已熔斷';
      ui.apiBtn.disabled = true;
      ui.apiBtn.style.background = '#5a1e1e';
      ui.apiBtn.style.opacity = '0.6';
      ui.apiBtn.style.cursor = 'not-allowed';
    } else if (apiState.busy) {
      ui.apiBtn.textContent = '⏳ 查詢中';
      ui.apiBtn.disabled = true;
      ui.apiBtn.style.background = '#8a4b08';
      ui.apiBtn.style.opacity = '0.8';
      ui.apiBtn.style.cursor = 'wait';
    } else if (post && unqueriedOid) {
      ui.apiBtn.textContent = '⚠️ 查4K/TV';
      ui.apiBtn.disabled = false;
      ui.apiBtn.style.background = '#8a4b08';
      ui.apiBtn.style.opacity = '1';
      ui.apiBtn.style.cursor = 'pointer';
    } else if ((statusQueried || post) && !unqueriedOid) {
      ui.apiBtn.textContent = '✓ 已就緒';
      ui.apiBtn.disabled = false;
      ui.apiBtn.style.background = '#2b593f';
      ui.apiBtn.style.opacity = '0.85';
      ui.apiBtn.style.cursor = 'pointer';
    } else {
      ui.apiBtn.textContent = isLightbox && targetStatusId ? '⚠️ 查原博' : '⚠️ 查API';
      ui.apiBtn.disabled = false;
      ui.apiBtn.style.background = '#8a4b08';
      ui.apiBtn.style.opacity = isMediaPage || Boolean(targetStatusId) ? '1' : '0.45';
      ui.apiBtn.style.cursor = 'pointer';
    }

    updatePhotoRow(bundle);

    // 帳號與可見範圍標籤
    const shortAuthor = author ? ` @${author.length > 14 ? author.slice(0, 14) + '…' : author}` : '';
    const vis = post?.visibility || { type: domFb.visLabel === '公开' ? 'public' : 'unknown', label: domFb.visLabel || '' };
    const isRestricted = vis.type !== 'public' && vis.type !== 'unknown';
    ui.privBadge.title = `${author ? '博主：@' + author : ''}${uid ? ` (UID:${uid})` : ''}${post?.isRepost ? `｜轉發自 @${post.mediaOwnerName}` : ''}`;

    if (isLightbox && !post) {
      ui.privBadge.textContent = `🖼️ 燈箱${shortAuthor}`;
      ui.privBadge.style.background = 'rgba(56, 189, 248, 0.22)';
      ui.privBadge.style.color = '#7dd3fc';
    } else if (isFeedCard && !post) {
      ui.privBadge.textContent = `📰 動態${shortAuthor}`;
      ui.privBadge.style.background = 'rgba(45, 212, 191, 0.2)';
      ui.privBadge.style.color = '#5eead4';
    } else if (isRestricted) {
      ui.privBadge.textContent = `🔒 ${vis.label || '受限'}${shortAuthor}`;
      ui.privBadge.style.background = 'rgba(235, 87, 87, 0.22)';
      ui.privBadge.style.color = '#ff9c9c';
    } else if (vis.type === 'public') {
      ui.privBadge.textContent = `🌐 公開${shortAuthor}`;
      ui.privBadge.style.background = 'rgba(46, 204, 113, 0.2)';
      ui.privBadge.style.color = '#7ef29d';
    } else {
      ui.privBadge.textContent = `—${shortAuthor}`;
      ui.privBadge.style.background = 'rgba(255,255,255,0.1)';
      ui.privBadge.style.color = '#aaa';
    }

    const hasMedia = videoItems.length > 0 || photos.length > 0 || liveVideos.length > 0;
    const justCopiedUrl = Boolean(code && lastUrlCopy.code === code);
    ui.okBtn.style.opacity = isRestricted || (!uid && !author) ? '0.4' : justCopiedUrl ? '1' : '0.78';
    ui.okBtn.style.border = justCopiedUrl ? '1px solid #7ef29d' : '1px solid rgba(255,255,255,0.18)';
    ui.okBtn.style.background = justCopiedUrl ? '#1f6f43' : '#264032';

    // 作者空間按鈕需在無媒體提前返回前更新，確保個人主頁／純文字貼文亦可複製
    if (ui.authorUrlBtn) {
      const authorSpace = getAuthorSpaceInfo(bundle);
      ui.authorUrlBtn.style.opacity = authorSpace.url ? '1' : '0.45';
      ui.authorUrlBtn.title = authorSpace.url
        ? `複製作者空間乾淨網址${authorSpace.author ? ` (@${authorSpace.author})` : ''}：${authorSpace.url}`
        : '本頁尚未偵測到博主 UID（請先對準動態卡片或進入貼文／主頁）';
    }
    const feedTag = isFeedCard && !post?.isRepost ? (!post ? ' [動態DOM]' : ' [動態]') : '';

    if (!hasMedia) {
      ui.vidBtn.textContent = '⬇ 另存影片';
      ui.vidBtn.style.background = '#3a3a46';
      ui.vidBtn.style.opacity = '0.45';
      ui.vidBtn.style.display = 'none';
      if (ui.ffmpegBtn) ui.ffmpegBtn.style.display = 'none';
      ui.qualBtn.style.opacity = '0.4';
      ui.badge.textContent = isFeedCard ? '動態待補抓' : post ? '純文字' : '待攔截';
      ui.badge.style.background = 'rgba(255,255,255,0.12)';
      ui.badge.style.color = '#aaa';
      ui.info.textContent = isMediaPage
        ? post
          ? `[${code || pageId.oid}] 此篇微博未包含圖片或影片`
          : `[${code || pageId.oid}] 尚未攔截到 API（請按 F5 重整或點「⚠️ 查API」補抓）`
        : isFeedCard
          ? '[動態] 已定位動態卡片殼層，請點「⚠️ 查API」補抓完整媒體，或將滑鼠移至／捲動至含圖影的動態卡片、點開大圖燈箱'
          : '請將滑鼠移至／捲動至含圖片／影片的動態卡片，或點開大圖燈箱，或進入單篇微博詳情頁';
      ui.hint.style.display = 'none';
      ui.unflagBtn.style.display = 'none';
      ui.currentRecordKey = '';
      return;
    }

    const rec = getRecommendation(bundle);
    const comp = rec.comp;
    const topV = videoItems[0]?.tracks[0] || null;
    const totalTrackOpts = videoItems.reduce((s, x) => s + x.tracks.length, 0);
    const dateBadge = fmtDateCompact(createdAt);
    const dateSuffix = dateBadge ? ` · ${dateBadge}` : '';

    if (topV) {
      const isHlsTop = Boolean(topV.isHls);
      if (ui.ffmpegBtn) ui.ffmpegBtn.style.display = isHlsTop ? 'inline-block' : 'none';
      ui.vidBtn.disabled = downloadBusy;
      ui.vidBtn.style.display = isHlsTop ? 'none' : 'inline-block';
      ui.vidBtn.style.opacity = downloadBusy ? '0.7' : '1';
      ui.vidBtn.textContent = downloadBusy ? '⏳ 下載中...' : '⬇ 另存影片';
      ui.vidBtn.style.background = '#e66a00';
      ui.qualBtn.style.opacity = totalTrackOpts > 1 ? '1' : '0.45';
      ui.qualBtn.style.background = totalTrackOpts > 1 ? '#4f46e5' : '#3a3a46';
      ui.qualBtn.textContent = `🎛️ 畫質 (${totalTrackOpts})`;

      const hdrPrefix = topV.hdrKind ? `★${topV.hdrKind} ` : '';
      const qLabel = topV.label || (topV.width && topV.height ? `${Math.min(topV.width, topV.height)}p` : 'MP4');
      ui.badge.textContent = `${hdrPrefix}${qLabel}${comp.short ? ` · ${comp.short}` : ''}`;
      ui.badge.style.background = topV.hdrKind ? 'rgba(255, 179, 0, 0.22)' : 'rgba(255, 130, 0, 0.24)';
      ui.badge.style.color = topV.hdrKind ? '#ffd166' : '#ffb86c';

      const repostTag = post?.isRepost ? ' [轉發原博]' : '';
      ui.info.textContent = `[${code || 'video'}${dateSuffix}${repostTag}${feedTag}] ${formatTrackShort(topV)}${comp.isMixed ? ` ｜ ${comp.text}` : ''}`;
    } else {
      if (ui.ffmpegBtn) ui.ffmpegBtn.style.display = 'none';
      ui.vidBtn.textContent = '⬇ 另存影片';
      ui.vidBtn.style.background = '#3a3a46';
      ui.vidBtn.style.opacity = '0.42';
      ui.vidBtn.style.display = 'none';
      ui.qualBtn.textContent = '🎛️ 畫質';
      ui.qualBtn.style.background = '#3a3a46';
      ui.qualBtn.style.opacity = '0.4';

      const firstPh = photos[0];
      const badgeExtra = [
        comp.lCount ? `${comp.lCount}Live` : '',
        comp.longCount ? `${comp.longCount}長圖` : '',
        comp.gifCount ? `${comp.gifCount}GIF` : '',
      ].filter(Boolean).join('·');
      ui.badge.textContent = `🖼️ ${comp.pCount}圖${badgeExtra ? ` (${badgeExtra})` : ''}`;
      ui.badge.style.background = 'rgba(22, 163, 74, 0.22)';
      ui.badge.style.color = '#86efac';

      const repostTag = post?.isRepost ? ' [轉發原博]' : isLightbox && !post ? ' [燈箱原圖]' : '';
      const modeTag = getPhotoMode() === 'oslarge' ? '去水印oslarge' : getPhotoMode() === 'hd_api' ? '官方端點' : 'API原畫質';
      ui.info.textContent = `[${code || 'photo'}${dateSuffix}${repostTag}${feedTag}] ${comp.text}（首張 ${firstPh?.width || '?'}x${firstPh?.height || '?'}｜${modeTag}）`;
    }

    ui.hint.style.display = 'flex';
    ui.currentRecordKey = rec.recordKey || '';
    if (rec.mode === 'verified_ok') {
      ui.hintText.textContent = `✅ ${rec.reason}`;
      ui.hintText.style.color = '#7ef29d';
      ui.hintText.style.background = 'rgba(46, 204, 113, 0.16)';
      ui.unflagBtn.style.display = 'inline-block';
    } else if (rec.mode === 'photo_batch') {
      ui.hintText.textContent = `💡 ${rec.reason}`;
      ui.hintText.style.color = '#86efac';
      ui.hintText.style.background = 'rgba(22, 163, 74, 0.18)';
      ui.unflagBtn.style.display = 'none';
    } else {
      ui.hintText.textContent = `💡 ${rec.reason}`;
      ui.hintText.style.color = '#8cd0ff';
      ui.hintText.style.background = 'rgba(0, 149, 246, 0.12)';
      ui.unflagBtn.style.display = 'none';
    }
  };

  // ====== 啟動、燈箱互動監聽、視窗縮放防出界與 SPA 監聽 ======
  let lastHref = location.href;
  const startWatch = () => {
    mountUi();
    scanInlineScriptsOnce();

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) updateUi();
    });
    window.addEventListener('resize', () => {
      const saved = loadSavedPos();
      if (saved) clampAndApplyPos(saved.left, saved.top);
    });
    // 點擊相簿圖片開關燈箱／按 Esc 或方向鍵切圖時立即反應
    document.addEventListener('click', () => {
      scheduleUiUpdate(140);
      setTimeout(updateUi, 450);
    }, true);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        scheduleUiUpdate(120);
      }
    }, true);
    // 播放器 DOM 被動影片兜底（零主動請求）
    document.addEventListener('play', (e) => recordPassiveVideoFromElement(e.target), true);
    document.addEventListener('loadedmetadata', (e) => recordPassiveVideoFromElement(e.target), true);
    // 動態瀑布牆懸停鎖定（面板內移動時維持鎖定，零主動請求）
    document.addEventListener('mouseover', (e) => {
      if (getPageIdentity().kind !== 'other' || downloadBusy) return;
      if (e.target?.closest?.(`#${PANEL_ROOT_ID}`)) return;
      const art = e.target?.closest?.('article');
      if (!art || art === hoveredFeedCard) return;
      if (extractFeedCardInfo(art) || !hoveredFeedCard || !isElementVisibleInViewport(hoveredFeedCard)) {
        hoveredFeedCard = art;
        scheduleUiUpdate(100);
      }
    }, true);
    window.addEventListener('scroll', () => {
      if (getPageIdentity().kind !== 'other') return;
      scheduleUiUpdate(160);
    }, { passive: true });

    setInterval(() => {
      if (!ui.root || !document.body?.contains(ui.root)) mountUi();
      if (location.href !== lastHref) {
        lastHref = location.href;
        hoveredFeedCard = null;
        lastFeedCardSig = '';
        updateUi();
      } else if (getPageIdentity().kind === 'other') {
        // 僅在非詳情頁低頻檢查燈箱開關、切圖與動態卡片簽名（避免重度 MutationObserver）
        const nowLb = detectActiveLightbox();
        const nowSig = nowLb ? (nowLb.src || '') : '';
        const feedSig = detectActiveFeedCard()?.sig || '';
        if (Boolean(nowLb) !== lastLightboxActive || nowSig !== lastLightboxSig || feedSig !== lastFeedCardSig) {
          lastFeedCardSig = feedSig;
          updateUi();
        }
      }
    }, 800);
  };

  if (IS_BG_VIEWER_TAB) {
    runBackgroundMediaViewer();
    return;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startWatch, { once: true });
  } else {
    startWatch();
  }

  GM_registerMenuCommand('⬇ 一鍵另存最高畫質影片', () => handleVideoDownload(false));
  GM_registerMenuCommand('🎛️ 手動選擇影片畫質另存', () => handleVideoDownload(true));
  GM_registerMenuCommand('💾 瀏覽器批次另存全部照片原圖', handleDownloadAllPhotos);
  GM_registerMenuCommand('🖼️ 背景分頁開啟全部照片原圖（繞防盜鏈）', handleOpenAllPhotos);
  GM_registerMenuCommand('🎞️ 批次另存全部 Live Photo 短片', handleDownloadAllLiveVideos);
  GM_registerMenuCommand('📦 一鍵另存本篇全部媒體（圖＋Live＋片）', handleDownloadEverything);
  GM_registerMenuCommand('🔗 複製乾淨微博網址', handleUrlCopy);
  GM_registerMenuCommand('👤 複製作者空間乾淨網址 (weibo.com/u/...)', handleCopyAuthorSpaceUrl);
  GM_registerMenuCommand('✅ 標記此博主外部工具下載成功', handleMarkExternalSuccess);
  GM_registerMenuCommand('📋 複製本頁媒體與格式報告', handleDumpToClipboard);
  GM_registerMenuCommand('⚠️ 手動單次補查貼文 / 4K 影片 API', handleManualApiLookup);
  GM_registerMenuCommand('🖼️ 切換原圖模式（API原畫質 / 無水印oslarge / 官方端點）', handleCyclePhotoMode);
  GM_registerMenuCommand('🔓 切換解除圖片／影片右鍵限制', handleToggleRightClick);
  GM_registerMenuCommand('↩️ 清除本篇「已下載」標記', handleClearCurrentDownloaded);
  GM_registerMenuCommand('🗂️ 檢視/清空本機「已下載」紀錄名單', handleManageDownloadedRecords);
  GM_registerMenuCommand('📤 匯出帳號紀錄 JSON (備份/分享)', handleExportRecords);
  GM_registerMenuCommand('📥 匯入並合併帳號紀錄 JSON', handleImportRecords);
  GM_registerMenuCommand('🧹 檢視/清空本機帳號紀錄名單', handleManageRecords);
  GM_registerMenuCommand('📐 重置懸浮列位置 (回右上角)', resetPanelPos);
})();
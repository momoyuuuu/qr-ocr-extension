/* 全局共享的默认设置与小工具函数（无模块依赖，可在 Service Worker / 扩展页 / 内容脚本中直接加载） */
(function (global) {
  'use strict';

  const DEFAULT_SETTINGS = Object.freeze({
    mode: 'auto',            // auto | qr | ocr
    ocrLangs: 'chi_sim+eng'  // Tesseract 语言包组合
  });

  const MODES = ['auto', 'qr', 'ocr'];

  const LANG_OPTIONS = [
    { value: 'chi_sim+eng', label: '中文 + 英文', short: '中英' },
    { value: 'chi_sim', label: '仅中文', short: '中文' },
    { value: 'eng', label: '仅英文', short: '英文' }
  ];

  function normalizeSettings(raw) {
    const s = raw || {};
    return {
      mode: MODES.indexOf(s.mode) >= 0 ? s.mode : DEFAULT_SETTINGS.mode,
      ocrLangs: LANG_OPTIONS.some(function (o) { return o.value === s.ocrLangs; })
        ? s.ocrLangs
        : DEFAULT_SETTINGS.ocrLangs
    };
  }

  function getSettings() {
    return new Promise(function (resolve) {
      try {
        chrome.storage.sync.get(DEFAULT_SETTINGS, function (items) {
          if (chrome.runtime.lastError) {
            resolve(Object.assign({}, DEFAULT_SETTINGS));
          } else {
            resolve(normalizeSettings(items));
          }
        });
      } catch (err) {
        resolve(Object.assign({}, DEFAULT_SETTINGS));
      }
    });
  }

  function saveSettings(patch) {
    return new Promise(function (resolve) {
      try {
        chrome.storage.sync.set(patch, function () {
          resolve(!chrome.runtime.lastError);
        });
      } catch (err) {
        resolve(false);
      }
    });
  }

  function langShortName(value) {
    const found = LANG_OPTIONS.find(function (o) { return o.value === value; });
    return found ? found.short : '中英';
  }

  /* ---------------- 链接提取 ---------------- */

  // RFC 3986 常见 ASCII URL 字符集（不含引号与中文，避免把中文正文吞进链接）
  const URL_CHARS = "[A-Za-z0-9\\-._~:\\/?#\\[\\]@!$&()*+,;=%]";

  const SCHEME_RE = new RegExp("(?<![A-Za-z0-9])https?:\\/\\/" + URL_CHARS + "+", "gi");
  const WWW_RE = new RegExp("(?<![\\w@.\\/-])www\\.[a-z0-9-]+(?:\\.[a-z0-9-]+)+(?::\\d{1,5})?(?:[\\/?#]" + URL_CHARS + "*)?", "gi");

  const TLDS = [
    'com', 'cn', 'net', 'org', 'io', 'gov', 'edu', 'co', 'ai', 'app', 'dev', 'me', 'info', 'biz', 'xyz',
    'top', 'vip', 'cc', 'tv', 'club', 'site', 'online', 'tech', 'store', 'shop', 'link', 'ink', 'live',
    'pro', 'work', 'asia', 'hk', 'tw', 'mo', 'uk', 'us', 'jp', 'de', 'fr', 'ru', 'au', 'ca', 'sg', 'eu',
    'mil', 'int', 'travel', 'wiki', 'news', 'blog', 'design', 'cloud', 'space', 'website', 'fun', 'icu',
    'ren', 'wang', 'xin', 'art', 'bot', 'chat', 'email', 'games', 'group', 'life', 'media', 'mobi', 'name',
    'plus', 'pub', 'run', 'show', 'social', 'studio', 'systems', 'team', 'today', 'tools', 'world', 'zone',
    'vip', 'ltd', 'wang', 'ink'
  ];
  const BARE_RE = new RegExp(
    "(?<![\\w@.\\/-])(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+(?:" + TLDS.join('|') + ")(?::\\d{1,5})?(?:[\\/?#]" + URL_CHARS + "*)?(?![\\w-])",
    'gi'
  );

  const TRAILING_CHARS = /[.,;:!?'"”’\]}>）》】」』，。；：！？、]+$/;

  function trimUrlTail(raw) {
    let s = raw;
    let guard = 0;
    while (s.length && guard < 20) {
      guard += 1;
      if (TRAILING_CHARS.test(s)) {
        s = s.slice(0, -1);
        continue;
      }
      if (s.endsWith(')')) {
        const opens = (s.match(/\(/g) || []).length;
        const closes = (s.match(/\)/g) || []).length;
        if (closes > opens) { s = s.slice(0, -1); continue; }
      }
      break;
    }
    return s;
  }

  /**
   * 从 OCR 文本中提取 http(s) / www / 裸域名链接，按出现顺序去重。
   * 返回 [{ index, display, url }]
   */
  function extractLinks(text) {
    if (!text) return [];
    const str = String(text);
    const found = [];
    const patterns = [SCHEME_RE, WWW_RE, BARE_RE];

    for (let p = 0; p < patterns.length; p += 1) {
      const re = patterns[p];
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(str)) !== null) {
        const raw = m[0];
        if (!raw) { re.lastIndex += 1; continue; }
        found.push({ raw: raw, index: m.index, hasScheme: /^https?:\/\//i.test(raw) });
      }
    }
    found.sort(function (a, b) { return a.index - b.index; });

    const ranges = [];
    const out = [];
    const seen = new Set();

    for (const item of found) {
      const display = trimUrlTail(item.raw);
      if (!display) continue;
      const start = item.index;
      const end = start + display.length;
      if (ranges.some(function (r) { return start < r.end && end > r.start; })) continue;

      let candidate = item.hasScheme ? display : 'https://' + display;
      let url;
      try {
        const u = new URL(candidate);
        if (u.protocol !== 'http:' && u.protocol !== 'https:') continue;
        url = u.href;
      } catch (err) {
        continue;
      }

      ranges.push({ start: start, end: end });
      if (seen.has(url)) continue;
      seen.add(url);
      out.push({ index: start, display: display, url: url });
    }

    return out.map(function (item, i) {
      return { index: i, display: item.display, url: item.url };
    });
  }

  /* ---------------- 二维码内容识别 ---------------- */

  function unescapeWifi(value) {
    return String(value).replace(/\\([\\;:,"])/g, '$1');
  }

  function parseWifi(raw) {
    const body = String(raw).replace(/^WIFI:/i, '');
    const parts = [];
    let current = '';
    let escaped = false;
    for (let i = 0; i < body.length; i += 1) {
      const ch = body[i];
      if (escaped) {
        current += '\\' + ch;
        escaped = false;
        continue;
      }
      if (ch === '\\') { escaped = true; continue; }
      if (ch === ';') { parts.push(current); current = ''; continue; }
      current += ch;
    }
    if (current) parts.push(current);

    const map = {};
    for (const part of parts) {
      if (!part) continue;
      const idx = part.indexOf(':');
      if (idx <= 0) continue;
      const key = part.slice(0, idx).trim().toUpperCase();
      const val = unescapeWifi(part.slice(idx + 1));
      if (key) map[key] = val;
    }

    const fields = [];
    if (map.S != null) fields.push({ key: 'S', label: '网络名称', value: map.S });
    if (map.P != null && map.P !== '') fields.push({ key: 'P', label: '密码', value: map.P });
    if (map.T != null) {
      const t = map.T.toUpperCase();
      let typeLabel = map.T;
      if (t === 'WPA') typeLabel = 'WPA/WPA2';
      else if (t === 'SAE') typeLabel = 'WPA3-SAE';
      else if (t === 'NOPASS') typeLabel = '无密码';
      fields.push({ key: 'T', label: '加密方式', value: typeLabel });
    }
    if (map.H != null && /^(true|1)$/i.test(map.H)) fields.push({ key: 'H', label: '隐藏网络', value: '是' });
    if (map.E != null) fields.push({ key: 'E', label: 'EAP 方式', value: map.E });
    return fields;
  }

  function classifyQR(raw) {
    const text = String(raw == null ? '' : raw).trim();
    const res = { kind: 'text', label: '文本', text: text, url: null, fields: null };

    if (/^https?:\/\//i.test(text)) {
      let valid = false;
      try { new URL(text); valid = true; } catch (err) { valid = false; }
      if (valid) {
        res.kind = 'url';
        res.label = '链接';
        res.url = text;
        return res;
      }
    }
    if (/^www\.[^\s]+$/i.test(text)) {
      res.kind = 'url';
      res.label = '链接';
      res.url = 'https://' + text;
      return res;
    }
    if (/^WIFI:/i.test(text)) {
      res.kind = 'wifi';
      res.label = 'WiFi';
      res.fields = parseWifi(text);
      return res;
    }
    if (/^(mailto:|MATMSG:)/i.test(text)) { res.kind = 'email'; res.label = '邮箱'; return res; }
    if (/^(tel|TEL):/i.test(text)) { res.kind = 'tel'; res.label = '电话'; return res; }
    if (/^smsto:/i.test(text)) { res.kind = 'sms'; res.label = '短信'; return res; }
    if (/^BEGIN:VCARD/i.test(text)) { res.kind = 'vcard'; res.label = '名片'; return res; }
    if (/^BEGIN:VEVENT/i.test(text)) { res.kind = 'event'; res.label = '日程'; return res; }
    if (/^BEGIN:VCALENDAR/i.test(text)) { res.kind = 'event'; res.label = '日程'; return res; }
    if (/^geo:/i.test(text)) { res.kind = 'geo'; res.label = '位置'; return res; }
    return res;
  }

  function isSafeHttpUrl(raw) {
    if (!raw) return false;
    try {
      const u = new URL(raw);
      return u.protocol === 'http:' || u.protocol === 'https:';
    } catch (err) {
      return false;
    }
  }

  global.QRUtils = {
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    MODES: MODES,
    LANG_OPTIONS: LANG_OPTIONS,
    normalizeSettings: normalizeSettings,
    getSettings: getSettings,
    saveSettings: saveSettings,
    langShortName: langShortName,
    extractLinks: extractLinks,
    classifyQR: classifyQR,
    parseWifi: parseWifi,
    isSafeHttpUrl: isSafeHttpUrl
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);

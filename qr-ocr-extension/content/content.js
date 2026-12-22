/* 内容脚本：框选浮层 + 结果面板（全部使用 Shadow DOM 隔离样式） */
(function () {
  'use strict';

  if (globalThis.__QR_OCR_CONTENT_LOADED__) return;
  globalThis.__QR_OCR_CONTENT_LOADED__ = true;

  const Utils = globalThis.QRUtils;
  if (!Utils) return;

  const Z_INDEX = 2147483647;
  const PANEL_WIDTH = 404;

  let overlayState = null;
  let currentJob = null;
  let toastTimer = null;

  /* ============================================================
   * 基础工具
   * ============================================================ */

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function sleep(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  // 等遮罩从画面上真正消失后再截图（两次 rAF 确保已有一帧完成绘制，并带超时兜底）
  function waitForPaint() {
    return new Promise(function (resolve) {
      let settled = false;
      const finish = function () {
        if (settled) return;
        settled = true;
        resolve();
      };
      try {
        requestAnimationFrame(function () { requestAnimationFrame(finish); });
      } catch (err) { /* ignore */ }
      setTimeout(finish, 160);
    });
  }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  // 页面处于全屏状态时，把浮层与面板挂到全屏元素内，避免被全屏内容遮住
  function uiMount() {
    return document.fullscreenElement || document.documentElement;
  }

  function sendRuntimeMessage(payload) {
    return new Promise(function (resolve) {
      try {
        const ret = chrome.runtime.sendMessage(payload);
        if (ret && typeof ret.then === 'function') {
          ret.then(function (res) { resolve(res || {}); }).catch(function (err) {
            resolve({ ok: false, error: (err && err.message) || '消息发送失败' });
          });
        } else {
          resolve(ret || {});
        }
      } catch (err) {
        resolve({ ok: false, error: '插件已更新，请刷新页面后重试' });
      }
    });
  }

  const BRAND_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8.6V5.9A1.9 1.9 0 0 1 5.9 4h2.7M15.4 4h2.7A1.9 1.9 0 0 1 20 5.9v2.7M20 15.4v2.7a1.9 1.9 0 0 1-1.9 1.9h-2.7M8.6 20H5.9A1.9 1.9 0 0 1 4 18.1v-2.7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><rect x="8.8" y="8.8" width="6.4" height="6.4" rx="1.6" fill="currentColor"/></svg>';

  const ICONS = {
    scan: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8.5V6a2 2 0 0 1 2-2h2.5M15.5 4H18a2 2 0 0 1 2 2v2.5M20 15.5V18a2 2 0 0 1-2 2h-2.5M8.5 20H6a2 2 0 0 1-2-2v-2.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M4.5 12h15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    gear: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M19.2 12a7.3 7.3 0 0 0-.1-1.2l2-1.5-1.9-3.3-2.3.9a7.2 7.2 0 0 0-2.1-1.2L14.4 3h-4.8l-.4 2.7a7.2 7.2 0 0 0-2.1 1.2l-2.3-.9-1.9 3.3 2 1.5a7.3 7.3 0 0 0 0 2.4l-2 1.5 1.9 3.3 2.3-.9a7.2 7.2 0 0 0 2.1 1.2l.4 2.7h4.8l.4-2.7a7.2 7.2 0 0 0 2.1-1.2l2.3.9 1.9-3.3-2-1.5c.1-.4.1-.8.1-1.2Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    qr: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1.4" fill="none" stroke="currentColor" stroke-width="1.8"/><rect x="14" y="3.5" width="6.5" height="6.5" rx="1.4" fill="none" stroke="currentColor" stroke-width="1.8"/><rect x="3.5" y="14" width="6.5" height="6.5" rx="1.4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M14 14h2.6v2.6H14zM18 18h2.5v2.5H18zM14 18.6h1.8M19 14h1.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    text: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 6h14M12 6v13M8.5 19h7" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
    copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8.5" y="8.5" width="11" height="11" rx="2.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M15.5 5.5A1.9 1.9 0 0 0 13.6 4H6.4A2.4 2.4 0 0 0 4 6.4v7.2a1.9 1.9 0 0 0 1.6 1.9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    external: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 5H19v5.5M19 5l-8 8M10 6.5H7A2 2 0 0 0 5 8.5V17a2 2 0 0 0 2 2h8.5a2 2 0 0 0 2-2v-3" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    link: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.2 13.8a4 4 0 0 0 5.7 0l2.6-2.6a4 4 0 0 0-5.7-5.7l-1.3 1.3" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><path d="M13.8 10.2a4 4 0 0 0-5.7 0l-2.6 2.6a4 4 0 0 0 5.7 5.7l1.3-1.3" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
    wifi: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5a12.2 12.2 0 0 1 16 0M7.2 13a7.6 7.6 0 0 1 9.6 0M10.2 16.4a3.1 3.1 0 0 1 3.6 0" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><circle cx="12" cy="19.3" r="1.2" fill="currentColor"/></svg>',
    info: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 11v5M12 7.8v.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12.5l4 4 9-9.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    empty: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M8.5 12h7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>'
  };

  /* ============================================================
   * 浮层样式
   * ============================================================ */

  const OVERLAY_CSS = `
    :host { all: initial; }
    *, *::before, *::after { box-sizing: border-box; }
    .ov-root {
      all: initial;
      position: fixed; inset: 0; z-index: 1; overflow: hidden;
      background: rgba(8, 10, 16, 0.26);
      cursor: crosshair;
      user-select: none; -webkit-user-select: none;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    .ov-root.dragging { background: transparent; }
    .ov-topbar {
      position: absolute; top: 16px; left: 50%; transform: translateX(-50%);
      display: flex; align-items: center; gap: 12px;
      max-width: calc(100vw - 24px);
      padding: 8px 10px 8px 12px;
      background: rgba(18, 20, 27, 0.95);
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 14px;
      box-shadow: 0 14px 40px rgba(0, 0, 0, 0.34), 0 2px 6px rgba(0, 0, 0, 0.22);
      color: #FFFFFF; white-space: nowrap; z-index: 6;
      pointer-events: auto;
      transition: opacity 0.15s ease;
    }
    .ov-root.dragging .ov-topbar { opacity: 0.28; }
    .ov-brand { display: flex; align-items: center; gap: 7px; flex: none; }
    .ov-brand svg { width: 20px; height: 20px; color: #C8F56A; display: block; }
    .ov-brand-name { font-size: 13px; font-weight: 700; letter-spacing: 0.3px; color: #FFFFFF; }
    .ov-divider { width: 1px; height: 16px; background: rgba(255, 255, 255, 0.14); flex: none; }
    .ov-hint { font-size: 12.5px; font-weight: 500; color: #B9C0CC; flex: 1; overflow: hidden; text-overflow: ellipsis; }
    .ov-modes { display: flex; align-items: center; gap: 2px; padding: 3px; background: rgba(255, 255, 255, 0.07); border-radius: 9px; flex: none; }
    .ov-mode {
      appearance: none; -webkit-appearance: none; border: 0; margin: 0;
      height: 26px; padding: 0 11px; border-radius: 7px;
      background: transparent; color: #C3C9D4;
      font-family: inherit; font-size: 12px; font-weight: 600; line-height: 26px;
      cursor: pointer; white-space: nowrap;
      transition: background 0.14s ease, color 0.14s ease;
    }
    .ov-mode:hover { color: #FFFFFF; background: rgba(255, 255, 255, 0.09); }
    .ov-mode.active { background: #C8F56A; color: #14161C; }
    .ov-mode.active:hover { background: #D4FA82; color: #14161C; }
    .ov-mode:focus-visible { outline: 2px solid #C8F56A; outline-offset: 1px; }
    .ov-esc { display: flex; align-items: center; gap: 6px; font-size: 12px; color: #AEB5C2; flex: none; padding-right: 2px; }
    .ov-esc kbd {
      display: inline-block; padding: 3px 6px; border-radius: 5px;
      border: 1px solid rgba(255, 255, 255, 0.2); background: rgba(255, 255, 255, 0.08);
      font-family: "SFMono-Regular", "SF Mono", ui-monospace, Menlo, Consolas, monospace;
      font-size: 10.5px; line-height: 1; color: #E6E9EF;
    }
    .ov-tip {
      position: absolute; bottom: 30px; left: 50%; transform: translateX(-50%);
      max-width: calc(100vw - 32px);
      padding: 9px 15px; border-radius: 999px;
      background: rgba(18, 20, 27, 0.92); color: #E9ECF2;
      border: 1px solid rgba(255, 255, 255, 0.1);
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.28);
      font-size: 12.5px; font-weight: 500; line-height: 1.45; white-space: nowrap;
      overflow: hidden; text-overflow: ellipsis; pointer-events: none; z-index: 5;
      transition: opacity 0.15s ease;
    }
    .ov-root.dragging .ov-tip { opacity: 0; }
    .ov-sel {
      position: absolute; z-index: 2; pointer-events: none;
      border: 1.5px solid #C8F56A;
      box-shadow: 0 0 0 1px rgba(10, 12, 18, 0.6), 0 0 0 100vmax rgba(8, 10, 16, 0.46);
    }
    .ov-sel[hidden] { display: none; }
    .ov-sel .c { position: absolute; width: 14px; height: 14px; border: 0 solid #C8F56A; }
    .ov-sel .tl { left: -2.5px; top: -2.5px; border-left-width: 3.5px; border-top-width: 3.5px; border-top-left-radius: 2px; }
    .ov-sel .tr { right: -2.5px; top: -2.5px; border-right-width: 3.5px; border-top-width: 3.5px; border-top-right-radius: 2px; }
    .ov-sel .bl { left: -2.5px; bottom: -2.5px; border-left-width: 3.5px; border-bottom-width: 3.5px; border-bottom-left-radius: 2px; }
    .ov-sel .br { right: -2.5px; bottom: -2.5px; border-right-width: 3.5px; border-bottom-width: 3.5px; border-bottom-right-radius: 2px; }
    .ov-dims {
      position: absolute; z-index: 3; pointer-events: none;
      padding: 5px 8px; border-radius: 6px;
      background: #14161C; color: #FFFFFF;
      box-shadow: 0 5px 14px rgba(0, 0, 0, 0.28);
      font-family: "SFMono-Regular", "SF Mono", ui-monospace, Menlo, Consolas, monospace;
      font-size: 11px; font-weight: 600; line-height: 1; white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }
    .ov-dims[hidden] { display: none; }
    @media (max-width: 760px) { .ov-hint { display: none; } }
    @media (max-width: 560px) { .ov-esc { display: none; } .ov-brand-name { display: none; } .ov-divider { display: none; } .ov-topbar { gap: 8px; } }
  `;

  /* ============================================================
   * 结果面板样式
   * ============================================================ */

  const PANEL_CSS = `
    :host { all: initial; }
    *, *::before, *::after { box-sizing: border-box; }
    @keyframes pnIn { from { opacity: 0; transform: translateY(8px) scale(0.985); } to { opacity: 1; transform: none; } }
    @keyframes pnSpin { to { transform: rotate(360deg); } }
    @keyframes pnPulse { 0%, 100% { opacity: 0.35; transform: scale(0.85); } 50% { opacity: 1; transform: scale(1); } }
    @keyframes pnShimmer { from { background-position: 200% 0; } to { background-position: -200% 0; } }
    .pn-root {
      --ink: #14161C; --muted: #6B7280; --line: #E6E8EF; --soft: #F5F6F9;
      --accent: #2F55F5; --accent-hover: #2345D8; --accent-soft: #EDF1FF;
      --lime: #C8F56A; --ok: #0E8A5F; --ok-soft: #E6F6EF; --err: #C9372C; --err-soft: #FDECEA;
      position: fixed; left: 0; top: 0; width: ${PANEL_WIDTH}px; max-width: calc(100vw - 24px);
      max-height: min(78vh, 680px);
      display: flex; flex-direction: column;
      background: #FFFFFF; color: var(--ink);
      border: 1px solid rgba(20, 22, 28, 0.08); border-radius: 16px;
      box-shadow: 0 24px 64px rgba(15, 18, 30, 0.24), 0 6px 18px rgba(15, 18, 30, 0.12), 0 0 0 1px rgba(20, 22, 28, 0.03);
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
      font-size: 13.5px; font-weight: 400; line-height: 1.55; text-align: left; letter-spacing: 0; word-spacing: 0;
      -webkit-font-smoothing: antialiased; overflow: hidden; pointer-events: auto; outline: none;
      animation: pnIn 0.2s cubic-bezier(0.2, 0.8, 0.2, 1);
    }
    .pn-root.dragging { user-select: none; -webkit-user-select: none; }
    button { font-family: inherit; }
    .pn-head {
      flex: none; display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding: 11px 10px 11px 13px;
      border-bottom: 1px solid var(--line);
      background: linear-gradient(180deg, #FFFFFF 0%, #FBFBFD 100%);
      cursor: grab;
    }
    .pn-root.dragging .pn-head { cursor: grabbing; }
    .pn-brand { display: flex; align-items: center; gap: 9px; min-width: 0; }
    .pn-logo {
      flex: none; width: 31px; height: 31px; border-radius: 9px; background: #14161C;
      display: inline-flex; align-items: center; justify-content: center; color: #C8F56A;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12), 0 2px 5px rgba(20, 22, 28, 0.22);
    }
    .pn-logo svg { width: 19px; height: 19px; display: block; }
    .pn-titles { min-width: 0; }
    .pn-title { font-size: 14px; font-weight: 700; line-height: 1.25; color: var(--ink); letter-spacing: 0.2px; white-space: nowrap; }
    .pn-sub { font-size: 11.5px; line-height: 1.35; color: var(--muted); margin-top: 2px; white-space: nowrap; font-variant-numeric: tabular-nums; }
    .pn-head-actions { display: flex; align-items: center; gap: 2px; flex: none; }
    .pn-btn {
      appearance: none; -webkit-appearance: none; border: 1px solid transparent; margin: 0;
      display: inline-flex; align-items: center; justify-content: center; gap: 6px;
      height: 32px; padding: 0 12px; border-radius: 9px;
      font-size: 12.5px; font-weight: 600; line-height: 1; white-space: nowrap; cursor: pointer;
      transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease, transform 0.08s ease, box-shadow 0.15s ease;
      user-select: none; -webkit-user-select: none;
    }
    .pn-btn svg { width: 14px; height: 14px; flex: none; display: block; }
    .pn-btn:active { transform: translateY(1px); }
    .pn-btn:focus-visible, .pn-icon-btn:focus-visible, .pn-tool-link:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .pn-btn-primary {
      background: var(--accent); color: #FFFFFF;
      box-shadow: 0 1px 2px rgba(47, 85, 245, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.16);
    }
    .pn-btn-primary:hover { background: var(--accent-hover); }
    .pn-btn-secondary { background: #FFFFFF; color: var(--ink); border-color: var(--line); box-shadow: 0 1px 1px rgba(20, 22, 28, 0.04); }
    .pn-btn-secondary:hover { background: var(--soft); border-color: #D3D7E2; }
    .pn-btn-ghost { background: transparent; color: var(--ink); height: 30px; padding: 0 9px 0 7px; font-weight: 600; }
    .pn-btn-ghost:hover { background: var(--soft); }
    .pn-icon-btn {
      appearance: none; -webkit-appearance: none; border: 0; margin: 0; padding: 0;
      width: 30px; height: 30px; flex: none; display: inline-flex; align-items: center; justify-content: center;
      border-radius: 8px; background: transparent; color: var(--muted); cursor: pointer;
      transition: background 0.15s ease, color 0.15s ease;
    }
    .pn-icon-btn:hover { background: var(--soft); color: var(--ink); }
    .pn-icon-btn svg { width: 16px; height: 16px; display: block; }
    .pn-icon-btn.sm { width: 26px; height: 26px; border-radius: 7px; }
    .pn-icon-btn.sm svg { width: 14px; height: 14px; }
    .pn-body {
      flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain;
      padding: 14px; display: flex; flex-direction: column; gap: 15px;
      scrollbar-width: thin; scrollbar-color: #C9CEDA transparent;
    }
    .pn-body::-webkit-scrollbar { width: 8px; }
    .pn-body::-webkit-scrollbar-thumb { background: #D5D9E3; border-radius: 8px; border: 2px solid #FFFFFF; }
    .pn-sec { min-width: 0; }
    .pn-sec[hidden] { display: none; }
    .pn-sec-head { display: flex; align-items: center; gap: 8px; min-height: 22px; margin-bottom: 9px; }
    .pn-sec-title { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 700; color: var(--ink); letter-spacing: 0.25px; white-space: nowrap; }
    .pn-sec-title svg { width: 14px; height: 14px; color: var(--muted); display: block; }
    .pn-sec-head .pn-spacer { flex: 1; }
    .pn-badge {
      display: inline-flex; align-items: center; gap: 5px; flex: none;
      padding: 3px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; line-height: 1.25; white-space: nowrap;
    }
    .pn-badge-ok { background: var(--ok-soft); color: var(--ok); }
    .pn-badge-muted { background: var(--soft); color: var(--muted); }
    .pn-badge-type { background: var(--accent-soft); color: var(--accent); }
    .pn-badge svg { width: 12px; height: 12px; flex: none; display: block; }
    .pn-dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; animation: pnPulse 1.05s ease-in-out infinite; flex: none; }
    .pn-code {
      padding: 10px 12px; border-radius: 10px; border: 1px solid #ECEEF4; background: var(--soft);
      font-family: "SFMono-Regular", "SF Mono", ui-monospace, Menlo, Consolas, "Liberation Mono", monospace;
      font-size: 12.5px; line-height: 1.6; color: #1D2433; white-space: pre-wrap; word-break: break-all;
      max-height: 150px; overflow: auto; user-select: text; -webkit-user-select: text;
      scrollbar-width: thin;
    }
    .pn-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
    .pn-kv { border: 1px solid #ECEEF4; border-radius: 10px; overflow: hidden; background: #FFFFFF; }
    .pn-kv-row { display: flex; align-items: center; gap: 8px; padding: 7px 6px 7px 12px; border-top: 1px solid #F0F2F7; }
    .pn-kv-row:first-child { border-top: 0; }
    .pn-kv-key { flex: none; width: 62px; font-size: 11.5px; color: var(--muted); }
    .pn-kv-val {
      flex: 1; min-width: 0; font-family: "SFMono-Regular", "SF Mono", ui-monospace, Menlo, Consolas, monospace;
      font-size: 12.5px; color: var(--ink); word-break: break-all; user-select: text; -webkit-user-select: text;
    }
    .pn-note {
      display: flex; align-items: flex-start; gap: 8px; padding: 9px 11px; border-radius: 10px;
      background: var(--soft); color: var(--muted); font-size: 12.5px; line-height: 1.5;
    }
    .pn-note svg { width: 15px; height: 15px; flex: none; margin-top: 2px; color: #9AA1AF; display: block; }
    .pn-note strong { color: var(--ink); font-weight: 600; }
    .pn-empty { padding: 16px 14px 14px; border-radius: 12px; background: var(--soft); text-align: center; }
    .pn-empty-icon {
      width: 34px; height: 34px; margin: 0 auto 8px; border-radius: 10px; background: #FFFFFF;
      border: 1px solid var(--line); display: flex; align-items: center; justify-content: center; color: #8B93A3;
    }
    .pn-empty-icon svg { width: 17px; height: 17px; display: block; }
    .pn-empty-title { font-size: 13px; font-weight: 700; color: var(--ink); line-height: 1.4; }
    .pn-empty-text { font-size: 12px; color: var(--muted); line-height: 1.55; margin-top: 3px; }
    .pn-empty .pn-btn { margin-top: 10px; }
    .pn-progress { padding: 11px 12px 11px; border-radius: 11px; background: var(--soft); }
    .pn-progress-top { display: flex; align-items: center; gap: 8px; min-width: 0; font-size: 12.5px; font-weight: 600; color: var(--ink); line-height: 1.4; }
    .pn-spinner {
      width: 14px; height: 14px; flex: none; border-radius: 50%;
      border: 2px solid #D3D8E4; border-top-color: var(--accent); animation: pnSpin 0.8s linear infinite;
    }
    .pn-progress-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-variant-numeric: tabular-nums; }
    .pn-progress-track { height: 5px; margin-top: 9px; border-radius: 99px; background: #E3E7EF; overflow: hidden; }
    .pn-progress-bar { height: 100%; width: 0%; border-radius: 99px; background: linear-gradient(90deg, #2F55F5, #6F8DFF); transition: width 0.22s ease; }
    .pn-progress-hint { margin-top: 7px; font-size: 11.5px; line-height: 1.5; color: var(--muted); }
    .pn-cta {
      display: flex; align-items: center; gap: 10px; padding: 10px 10px 10px 12px;
      border: 1px dashed #D4D9E5; border-radius: 11px; background: #FAFBFD;
    }
    .pn-cta-icon {
      flex: none; width: 30px; height: 30px; border-radius: 8px; background: var(--accent-soft); color: var(--accent);
      display: flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 800; line-height: 1;
      font-family: Georgia, "Times New Roman", serif;
    }
    .pn-cta-text { flex: 1; min-width: 0; }
    .pn-cta-title { font-size: 12.5px; font-weight: 600; color: var(--ink); line-height: 1.4; }
    .pn-cta-sub { font-size: 11.5px; color: var(--muted); line-height: 1.4; margin-top: 1px; }
    .pn-cta .pn-btn { flex: none; height: 30px; padding: 0 10px; }
    .pn-links { display: flex; flex-direction: column; gap: 6px; margin-bottom: 10px; }
    .pn-links-head { display: flex; align-items: center; gap: 6px; margin-bottom: 1px; font-size: 11.5px; font-weight: 600; color: var(--muted); line-height: 1.4; }
    .pn-links-count { display: inline-flex; align-items: center; justify-content: center; min-width: 17px; height: 17px; padding: 0 5px; border-radius: 99px; background: var(--accent-soft); color: var(--accent); font-size: 10.5px; font-weight: 700; font-variant-numeric: tabular-nums; }
    .pn-link-row { display: flex; align-items: center; gap: 5px; padding: 5px 5px 5px 9px; border: 1px solid #E8EAF1; border-radius: 9px; background: #FFFFFF; transition: border-color 0.15s ease, background 0.15s ease; }
    .pn-link-row:hover { border-color: #CBD5F8; background: #FAFBFF; }
    .pn-link-ico { flex: none; width: 14px; height: 14px; color: var(--accent); display: block; }
    .pn-link-url {
      flex: 1; min-width: 0; font-family: "SFMono-Regular", "SF Mono", ui-monospace, Menlo, Consolas, monospace;
      font-size: 11.5px; line-height: 1.5; color: #26314D; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      user-select: text; -webkit-user-select: text;
    }
    .pn-ocr-text {
      padding: 10px 12px; border-radius: 10px; border: 1px solid #ECEEF4; background: var(--soft);
      font-size: 13px; line-height: 1.72; color: #1D2433; white-space: pre-wrap; word-break: break-word;
      max-height: 210px; overflow: auto; user-select: text; -webkit-user-select: text;
      scrollbar-width: thin;
    }
    .pn-fatal[hidden] { display: none; }
    .pn-foot {
      flex: none; display: flex; align-items: center; gap: 7px; padding: 8px 12px 8px 14px;
      border-top: 1px solid var(--line); background: #FBFBFD; color: var(--muted); font-size: 11.5px; line-height: 1.4;
      white-space: nowrap;
    }
    .pn-foot-dot { width: 6px; height: 6px; flex: none; border-radius: 50%; background: #21A36A; box-shadow: 0 0 0 3px rgba(33, 163, 106, 0.14); }
    .pn-tool-link {
      appearance: none; -webkit-appearance: none; border: 0; background: transparent; margin: 0 0 0 auto;
      padding: 4px 6px; border-radius: 6px; font-size: 11.5px; font-weight: 600; color: var(--accent); cursor: pointer; white-space: nowrap;
    }
    .pn-tool-link:hover { background: var(--accent-soft); }
    .pn-toast {
      position: absolute; left: 50%; bottom: 48px; z-index: 20; max-width: calc(100% - 28px);
      padding: 8px 14px; border-radius: 9px; background: #14161C; color: #FFFFFF;
      font-size: 12px; font-weight: 500; line-height: 1.4; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      box-shadow: 0 10px 26px rgba(0, 0, 0, 0.24); pointer-events: none;
      opacity: 0; transform: translate(-50%, 8px); transition: opacity 0.18s ease, transform 0.18s ease;
    }
    .pn-toast.show { opacity: 1; transform: translate(-50%, 0); }
    .pn-toast.error { background: #8F1D16; }
    .pn-skeleton { height: 52px; border-radius: 10px; background: linear-gradient(100deg, #F1F3F8 25%, #E8EBF3 37%, #F1F3F8 63%); background-size: 300% 100%; animation: pnShimmer 1.4s linear infinite; }
    @media (max-width: 440px) {
      .pn-reselect span { display: none; }
      .pn-reselect { padding: 0 8px; }
    }
    @media (prefers-reduced-motion: reduce) {
      .pn-root { animation: none; }
      .pn-dot, .pn-spinner, .pn-skeleton { animation-duration: 2.4s; }
    }
  `;

  /* ============================================================
   * 框选浮层
   * ============================================================ */

  function cancelOverlay() {
    if (!overlayState) return;
    const st = overlayState;
    overlayState = null;
    st.cleanup();
    if (st.host && st.host.parentNode) st.host.parentNode.removeChild(st.host);
  }

  function onGlobalKeyDown(e) {
    if (overlayState) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        cancelOverlay();
        return;
      }
      if ((e.key === '1' || e.key === '2' || e.key === '3') && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        e.stopPropagation();
        overlayState.setMode(['auto', 'qr', 'ocr'][Number(e.key) - 1]);
        return;
      }
      return;
    }
    if (e.key === 'Escape' && currentJob && currentJob.panel) {
      e.preventDefault();
      e.stopPropagation();
      closePanel();
    }
  }
  window.addEventListener('keydown', onGlobalKeyDown, true);

  // 框选期间阻止滚轮滚动页面，确保拖拽选区与随后截取的画面一致
  window.addEventListener('wheel', function (e) {
    if (!overlayState) return;
    e.preventDefault();
    e.stopPropagation();
  }, { capture: true, passive: false });

  async function startSelection() {
    cancelOverlay();
    closePanel();

    const settings = await Utils.getSettings();
    // 等待设置读取期间可能又触发了新的框选
    if (overlayState) return;

    const modeLabels = { auto: '自动', qr: '二维码', ocr: '文字' };
    const host = document.createElement('div');
    host.setAttribute('data-qr-ocr', 'overlay');
    host.style.cssText = 'position:fixed !important;inset:0 !important;z-index:' + Z_INDEX + ' !important;pointer-events:auto !important;';
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = '<style>' + OVERLAY_CSS + '</style>' +
      '<div class="ov-root" data-mode="' + settings.mode + '">' +
        '<div class="ov-topbar">' +
          '<div class="ov-brand">' + BRAND_SVG + '<span class="ov-brand-name">框选识图</span></div>' +
          '<span class="ov-divider"></span>' +
          '<div class="ov-hint">拖拽框选页面区域，松开即识别</div>' +
          '<div class="ov-modes" role="tablist" aria-label="识别模式">' +
            ['auto', 'qr', 'ocr'].map(function (m, i) {
              return '<button type="button" class="ov-mode' + (m === settings.mode ? ' active' : '') + '" data-mode="' + m + '" role="tab" aria-selected="' + (m === settings.mode ? 'true' : 'false') + '" title="' + modeLabels[m] + '（快捷键 ' + (i + 1) + '）">' + modeLabels[m] + '</button>';
            }).join('') +
          '</div>' +
          '<div class="ov-esc"><kbd>Esc</kbd><span>取消</span></div>' +
        '</div>' +
        '<div class="ov-tip">按住鼠标拖拽，框住二维码或需要识别的文字</div>' +
        '<div class="ov-sel" hidden><i class="c tl"></i><i class="c tr"></i><i class="c bl"></i><i class="c br"></i></div>' +
        '<div class="ov-dims" hidden></div>' +
      '</div>';

    const root = shadow.querySelector('.ov-root');
    const sel = shadow.querySelector('.ov-sel');
    const dims = shadow.querySelector('.ov-dims');
    const tip = shadow.querySelector('.ov-tip');
    const modeButtons = Array.from(shadow.querySelectorAll('.ov-mode'));

    let mode = settings.mode;
    let ocrLangs = settings.ocrLangs;
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let rect = null;
    let finished = false;

    function paintRect(cx, cy) {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const x2 = clamp(cx, 0, vw);
      const y2 = clamp(cy, 0, vh);
      const x = Math.min(startX, x2);
      const y = Math.min(startY, y2);
      const w = Math.abs(x2 - startX);
      const h = Math.abs(y2 - startY);
      rect = { x: x, y: y, width: w, height: h };
      sel.style.left = x + 'px';
      sel.style.top = y + 'px';
      sel.style.width = w + 'px';
      sel.style.height = h + 'px';
      dims.hidden = false;
      dims.textContent = Math.round(w) + ' × ' + Math.round(h);
      const dw = dims.offsetWidth || 78;
      const dh = dims.offsetHeight || 21;
      let dx = clamp(x + w - dw, 8, Math.max(8, vw - dw - 8));
      let dy = y > dh + 10 ? y - dh - 6 : Math.min(vh - dh - 8, y + h + 6);
      dims.style.left = dx + 'px';
      dims.style.top = dy + 'px';
    }

    function onMouseMove(e) {
      if (!dragging) return;
      e.preventDefault();
      paintRect(e.clientX, e.clientY);
    }

    function onMouseUp(e) {
      if (!dragging) return;
      dragging = false;
      window.removeEventListener('mousemove', onMouseMove, true);
      window.removeEventListener('mouseup', onMouseUp, true);
      paintRect(e.clientX, e.clientY);
      if (!rect || rect.width < 10 || rect.height < 10) {
        root.classList.remove('dragging');
        sel.hidden = true;
        dims.hidden = true;
        tip.textContent = '选区太小了，请按住鼠标拖拽框选更大的区域';
        rect = null;
        return;
      }
      if (finished) return;
      finished = true;
      const finalRect = {
        x: Math.round(rect.x * 100) / 100,
        y: Math.round(rect.y * 100) / 100,
        width: Math.round(rect.width * 100) / 100,
        height: Math.round(rect.height * 100) / 100
      };
      cancelOverlay();
      beginRecognition(finalRect, mode, ocrLangs).catch(function (err) {
        console.error('[qr-ocr] recognition failed', err);
        if (currentJob) failJob(currentJob, '识别失败，请重新框选');
      });
    }

    function onMouseDown(e) {
      if (e.button !== 0) return;
      if (e.target && typeof e.target.closest === 'function' && e.target.closest('.ov-topbar')) return;
      e.preventDefault();
      dragging = true;
      startX = clamp(e.clientX, 0, window.innerWidth);
      startY = clamp(e.clientY, 0, window.innerHeight);
      sel.hidden = false;
      dims.hidden = true;
      root.classList.add('dragging');
      paintRect(startX, startY);
      window.addEventListener('mousemove', onMouseMove, true);
      window.addEventListener('mouseup', onMouseUp, true);
    }

    function onContextMenu(e) {
      e.preventDefault();
      cancelOverlay();
    }

    function setMode(next) {
      if (['auto', 'qr', 'ocr'].indexOf(next) === -1) return;
      mode = next;
      root.setAttribute('data-mode', next);
      modeButtons.forEach(function (b) {
        const active = b.getAttribute('data-mode') === next;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      tip.textContent = next === 'qr'
        ? '拖拽框住二维码，松开后立即解码'
        : next === 'ocr'
          ? '拖拽框住无法复制的文字或链接，松开后识别'
          : '按住鼠标拖拽，框住二维码或需要识别的文字';
      Utils.saveSettings({ mode: next });
    }

    modeButtons.forEach(function (btn) {
      btn.addEventListener('mousedown', function (e) { e.stopPropagation(); });
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        setMode(btn.getAttribute('data-mode'));
      });
    });

    root.addEventListener('mousedown', onMouseDown);

    // 阻止事件冒泡到宿主页面，减少对页面脚本的干扰
    ['click', 'dblclick', 'contextmenu', 'pointerdown', 'pointerup', 'wheel'].forEach(function (type) {
      root.addEventListener(type, function (e) {
        if (type === 'contextmenu') { e.preventDefault(); cancelOverlay(); return; }
        e.stopPropagation();
      });
    });
    root.addEventListener('click', function (e) { if (e.target === root || e.target === tip) e.stopPropagation(); });

    const cleanup = function () {
      window.removeEventListener('mousemove', onMouseMove, true);
      window.removeEventListener('mouseup', onMouseUp, true);
    };

    overlayState = {
      host: host,
      setMode: setMode,
      cleanup: cleanup
    };

    uiMount().appendChild(host);
    // 确保浮层获得焦点上下文，键盘快捷键随时可用
    host.tabIndex = -1;
    try { host.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
  }

  /* ============================================================
   * 识别任务与结果面板
   * ============================================================ */

  function createJob(jobId, rect, mode, ocrLangs) {
    return {
      id: jobId,
      rect: rect,
      mode: mode,
      ocrLangs: ocrLangs,
      closed: false,
      fatal: null,
      panel: null,
      userPositioned: false,
      qr: {
        status: mode === 'ocr' ? 'hidden' : 'decoding',
        data: null,
        classify: null,
        error: null
      },
      ocr: {
        // auto 模式在二维码出结果前不展示文字识别区
        status: mode === 'ocr' ? 'loading' : 'hidden',
        phase: 'init',
        label: mode === 'ocr' ? '正在准备文字识别…' : '',
        progress: 0,
        text: null,
        links: [],
        error: null,
        durationMs: null
      }
    };
  }

  function ocrDisplay(ocr) {
    const raw = clamp(Number(ocr.progress) || 0, 0, 1);
    if (ocr.phase === 'recognize') {
      return { pct: Math.round(35 + raw * 65), showPct: true };
    }
    if (raw <= 0) return { pct: 10, showPct: false };
    return { pct: Math.round(Math.min(35, raw * 35)), showPct: false };
  }

  async function beginRecognition(rect, mode, ocrLangs) {
    const jobId = 'job_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 9);
    const job = createJob(jobId, rect, mode, ocrLangs);
    currentJob = job;

    // 等遮罩消失并完成一帧绘制后再截图，避免把遮罩截进去
    await waitForPaint();
    await sleep(30);
    if (currentJob !== job || job.closed) return;

    const res = await sendRuntimeMessage({
      type: 'SELECTION_CAPTURE',
      jobId: jobId,
      rect: rect,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      mode: mode,
      ocrLangs: ocrLangs
    });

    if (currentJob !== job || job.closed) return;

    if (!res || res.ok !== true) {
      job.fatal = (res && res.error) || '截屏识别失败，请重试';
      job.qr.status = 'hidden';
      job.ocr.status = 'hidden';
    }
    showPanel(job);
  }

  function failJob(job, error) {
    if (!job || job.closed) return;
    job.fatal = error || '识别失败，请重试';
    job.qr.status = 'hidden';
    job.ocr.status = 'hidden';
    if (job.panel) renderAll(job);
  }

  function handleRecognitionEvent(msg) {
    const job = currentJob;
    if (!job || msg.jobId !== job.id || job.closed) return;
    const ev = msg.event || {};

    if (ev.kind === 'qr') {
      if (ev.status === 'found') {
        job.qr.status = 'found';
        job.qr.data = ev.data || '';
        job.qr.classify = ev.classify || Utils.classifyQR(job.qr.data);
        job.qr.error = null;
        if (job.mode === 'auto') job.ocr.status = 'idle';
      } else if (ev.status === 'not_found') {
        job.qr.status = 'not_found';
        if (job.mode === 'auto') {
          job.ocr.status = 'loading';
          job.ocr.label = '正在准备文字识别…';
          job.ocr.progress = 0;
        }
      } else if (ev.status === 'error') {
        job.qr.status = 'error';
        job.qr.error = ev.error || '二维码解码出错';
        if (job.mode === 'auto') {
          job.ocr.status = 'loading';
          job.ocr.label = '正在准备文字识别…';
          job.ocr.progress = 0;
        }
      }
      updateQr(job);
      updateOcr(job);
      return;
    }

    if (ev.kind === 'ocr-progress') {
      if (job.ocr.status === 'done' || job.ocr.status === 'error' || job.ocr.status === 'hidden') return;
      job.ocr.status = 'loading';
      job.ocr.phase = ev.phase || 'init';
      job.ocr.label = ev.label || '正在识别…';
      job.ocr.progress = clamp(Number(ev.progress) || 0, 0, 1);
      updateOcr(job);
      return;
    }

    if (ev.kind === 'ocr') {
      if (ev.status === 'done') {
        job.ocr.status = 'done';
        job.ocr.text = ev.text || '';
        job.ocr.links = Array.isArray(ev.links) ? ev.links : Utils.extractLinks(ev.text || '');
        job.ocr.durationMs = ev.durationMs || null;
        job.ocr.error = null;
      } else if (ev.status === 'error') {
        job.ocr.status = 'error';
        job.ocr.error = ev.error || '文字识别失败';
      } else {
        return;
      }
      updateOcr(job);
      if (job.mode === 'auto' && job.qr.status !== 'found') updateQr(job);
      return;
    }

    if (ev.kind === 'fatal') {
      failJob(job, ev.error);
      return;
    }
  }

  /* ---------------- 面板构建 ---------------- */

  function closePanel() {
    if (!currentJob) {
      const stale = document.querySelector('[data-qr-ocr="panel"]');
      if (stale && stale.parentNode) stale.parentNode.removeChild(stale);
      return;
    }
    const job = currentJob;
    job.closed = true;
    if (job.panel) {
      const p = job.panel;
      if (p.host.parentNode) p.host.parentNode.removeChild(p.host);
      p.host = null;
      p.shadow = null;
    }
    currentJob = null;
  }

  function showPanel(job) {
    if (job.closed || job.panel) return;
    if (currentJob !== job) return;

    const host = document.createElement('div');
    host.setAttribute('data-qr-ocr', 'panel');
    host.style.cssText = 'position:fixed !important;top:0 !important;left:0 !important;width:0 !important;height:0 !important;z-index:' + Z_INDEX + ' !important;pointer-events:none !important;';
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = '<style>' + PANEL_CSS + '</style>' +
      '<div class="pn-root" role="dialog" aria-label="框选识图结果" tabindex="-1">' +
        '<header class="pn-head">' +
          '<div class="pn-brand">' +
            '<span class="pn-logo">' + BRAND_SVG + '</span>' +
            '<div class="pn-titles">' +
              '<div class="pn-title">框选识图</div>' +
              '<div class="pn-sub">已框选 ' + Math.round(job.rect.width) + ' × ' + Math.round(job.rect.height) + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="pn-head-actions">' +
            '<button type="button" class="pn-btn pn-btn-ghost pn-reselect" data-action="reselect" title="重新框选">' + ICONS.scan + '<span>重新框选</span></button>' +
            '<button type="button" class="pn-icon-btn" data-action="settings" title="设置" aria-label="设置">' + ICONS.gear + '</button>' +
            '<button type="button" class="pn-icon-btn" data-action="close" title="关闭（Esc）" aria-label="关闭">' + ICONS.close + '</button>' +
          '</div>' +
        '</header>' +
        '<div class="pn-body">' +
          '<section class="pn-sec pn-qr-sec"></section>' +
          '<section class="pn-sec pn-ocr-sec"></section>' +
          '<section class="pn-fatal" hidden></section>' +
        '</div>' +
        '<footer class="pn-foot">' +
          '<span class="pn-foot-dot"></span>' +
          '<span>本地识别 · 截图不会上传</span>' +
          '<button type="button" class="pn-tool-link" data-action="tool">图片工具</button>' +
        '</footer>' +
        '<div class="pn-toast" role="status" aria-live="polite"></div>' +
      '</div>';

    const root = shadow.querySelector('.pn-root');
    const qrSec = shadow.querySelector('.pn-qr-sec');
    const ocrSec = shadow.querySelector('.pn-ocr-sec');
    const fatalSec = shadow.querySelector('.pn-fatal');
    const toast = shadow.querySelector('.pn-toast');

    job.panel = {
      host: host,
      shadow: shadow,
      root: root,
      qrSec: qrSec,
      ocrSec: ocrSec,
      fatalSec: fatalSec,
      toast: toast
    };

    root.addEventListener('click', onPanelClick);
    root.addEventListener('mousedown', function (e) { e.stopPropagation(); });
    root.addEventListener('mouseup', function (e) { e.stopPropagation(); });
    root.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    root.addEventListener('contextmenu', function (e) { e.stopPropagation(); });
    setupPanelDrag(job);

    uiMount().appendChild(host);
    renderAll(job);

    // 初始位置：优先放在选区右侧，其次左侧，再其次下方
    positionPanel(job, true);
    try { root.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
  }

  function renderAll(job) {
    if (!job.panel) return;
    updateQr(job);
    updateOcr(job);
    renderFatal(job);
    clampPanel(job);
  }

  /* ---------------- 二维码区域 ---------------- */

  function updateQr(job) {
    const p = job.panel;
    if (!p) return;
    const sec = p.qrSec;
    if (job.mode === 'ocr' || job.fatal || job.qr.status === 'hidden') {
      sec.hidden = true;
      sec.innerHTML = '';
      return;
    }
    sec.hidden = false;
    sec.innerHTML = renderQrHtml(job);
    clampPanel(job);
  }

  function renderQrHtml(job) {
    const qr = job.qr;
    const status = qr.status;

    const head = function (badgeHtml) {
      return '<div class="pn-sec-head">' +
        '<span class="pn-sec-title">' + ICONS.qr + '二维码</span>' +
        '<span class="pn-spacer"></span>' + badgeHtml +
      '</div>';
    };

    if (status === 'decoding') {
      return head('<span class="pn-badge pn-badge-muted"><i class="pn-dot"></i>识别中</span>') +
        '<div class="pn-progress"><div class="pn-progress-top"><span class="pn-spinner"></span><span class="pn-progress-label">正在定位并解码二维码…</span></div></div>';
    }

    if (status === 'found') {
      const info = qr.classify || Utils.classifyQR(qr.data);
      const typeIcon = info.kind === 'wifi' ? ICONS.wifi : (info.kind === 'url' ? ICONS.link : ICONS.qr);
      const badge = '<span class="pn-badge pn-badge-ok">' + ICONS.check + '已识别</span>' +
        '<span class="pn-badge pn-badge-type">' + esc(info.label) + '</span>';
      let body = '';

      if (info.kind === 'wifi' && info.fields && info.fields.length) {
        body += '<div class="pn-kv">' + info.fields.map(function (f, i) {
          return '<div class="pn-kv-row">' +
            '<span class="pn-kv-key">' + esc(f.label) + '</span>' +
            '<span class="pn-kv-val">' + esc(f.value) + '</span>' +
            '<button type="button" class="pn-icon-btn sm" data-action="copy-wifi-field" data-index="' + i + '" title="复制' + esc(f.label) + '" aria-label="复制' + esc(f.label) + '">' + ICONS.copy + '</button>' +
          '</div>';
        }).join('') + '</div>';
      } else {
        body += '<div class="pn-code">' + esc(qr.data) + '</div>';
      }

      const actions = [];
      if (info.kind === 'url' && info.url) {
        actions.push('<button type="button" class="pn-btn pn-btn-primary" data-action="open-qr">' + ICONS.external + '打开链接</button>');
        actions.push('<button type="button" class="pn-btn pn-btn-secondary" data-action="copy-qr">' + ICONS.copy + '复制链接</button>');
      } else if (info.kind === 'wifi') {
        const pwd = (info.fields || []).find(function (f) { return f.key === 'P'; });
        if (pwd) actions.push('<button type="button" class="pn-btn pn-btn-primary" data-action="copy-qr-password">' + ICONS.copy + '复制密码</button>');
        actions.push('<button type="button" class="pn-btn pn-btn-secondary" data-action="copy-qr">' + ICONS.copy + '复制原始内容</button>');
      } else {
        actions.push('<button type="button" class="pn-btn pn-btn-primary" data-action="copy-qr">' + ICONS.copy + '复制内容</button>');
      }

      return head(badge) + body + '<div class="pn-actions">' + actions.join('') + '</div>';
    }

    if (status === 'not_found') {
      if (job.mode === 'auto') {
        const tail = job.ocr.status === 'done'
          ? '已为你提取图中文字。'
          : (job.ocr.status === 'error' ? '文字识别未成功，可重新框选再试。' : '正在自动识别图中文字…');
        return '<div class="pn-note">' + ICONS.info + '<span><strong>未发现二维码</strong>，' + tail + '</span></div>';
      }
      return head('<span class="pn-badge pn-badge-muted">未识别</span>') +
        '<div class="pn-empty">' +
          '<div class="pn-empty-icon">' + ICONS.qr + '</div>' +
          '<div class="pn-empty-title">没有识别到二维码</div>' +
          '<div class="pn-empty-text">请确认二维码完整、清晰，尽量连同四周白边一起框选；二维码较小时可先放大页面再试。</div>' +
          '<button type="button" class="pn-btn pn-btn-secondary" data-action="reselect">' + ICONS.scan + '重新框选</button>' +
        '</div>';
    }

    // error
    if (job.mode === 'auto') {
      return '<div class="pn-note">' + ICONS.info + '<span><strong>二维码解码出错</strong>，已继续尝试文字识别。</span></div>';
    }
    return head('<span class="pn-badge pn-badge-muted">识别失败</span>') +
      '<div class="pn-empty">' +
        '<div class="pn-empty-icon">' + ICONS.qr + '</div>' +
        '<div class="pn-empty-title">二维码识别出错</div>' +
        '<div class="pn-empty-text">' + esc(qr.error || '请重新框选后再试。') + '</div>' +
        '<button type="button" class="pn-btn pn-btn-secondary" data-action="reselect">' + ICONS.scan + '重新框选</button>' +
      '</div>';
  }

  /* ---------------- OCR 区域 ---------------- */

  function updateOcr(job) {
    const p = job.panel;
    if (!p) return;
    const sec = p.ocrSec;
    if (job.mode === 'qr' || job.fatal || job.ocr.status === 'hidden') {
      sec.hidden = true;
      sec.innerHTML = '';
      return;
    }
    sec.hidden = false;

    // 进度更新只改动进度条，避免整块重绘
    if (job.ocr.status === 'loading' && sec.querySelector('.pn-progress')) {
      const d = ocrDisplay(job.ocr);
      const labelEl = sec.querySelector('.pn-progress-label');
      const barEl = sec.querySelector('.pn-progress-bar');
      if (labelEl) labelEl.textContent = job.ocr.label + (d.showPct ? ' ' + d.pct + '%' : '');
      if (barEl) barEl.style.width = d.pct + '%';
      return;
    }

    sec.innerHTML = renderOcrHtml(job);
    clampPanel(job);
  }

  function renderOcrHtml(job) {
    const ocr = job.ocr;
    const head = function (badgeHtml) {
      return '<div class="pn-sec-head">' +
        '<span class="pn-sec-title">' + ICONS.text + '文字与链接</span>' +
        '<span class="pn-spacer"></span>' + badgeHtml +
      '</div>';
    };

    if (ocr.status === 'idle') {
      return head('<span class="pn-badge pn-badge-muted">未开始</span>') +
        '<div class="pn-cta">' +
          '<span class="pn-cta-icon">T</span>' +
          '<div class="pn-cta-text">' +
            '<div class="pn-cta-title">还需要提取图中的文字？</div>' +
            '<div class="pn-cta-sub">识别不可复制的文字，并自动提取链接</div>' +
          '</div>' +
          '<button type="button" class="pn-btn pn-btn-secondary" data-action="run-ocr">识别文字</button>' +
        '</div>';
    }

    if (ocr.status === 'loading') {
      const d = ocrDisplay(ocr);
      return head('<span class="pn-badge pn-badge-muted"><i class="pn-dot"></i>识别中</span>') +
        '<div class="pn-progress">' +
          '<div class="pn-progress-top">' +
            '<span class="pn-spinner"></span>' +
            '<span class="pn-progress-label">' + esc(ocr.label + (d.showPct ? ' ' + d.pct + '%' : '')) + '</span>' +
          '</div>' +
          '<div class="pn-progress-track"><div class="pn-progress-bar" style="width:' + d.pct + '%"></div></div>' +
          '<div class="pn-progress-hint">首次识别需加载本地模型，通常 1–3 秒完成，请保持当前标签页开启。</div>' +
        '</div>';
    }

    if (ocr.status === 'error') {
      return head('<span class="pn-badge pn-badge-muted">识别失败</span>') +
        '<div class="pn-empty">' +
          '<div class="pn-empty-icon">' + ICONS.text + '</div>' +
          '<div class="pn-empty-title">文字识别没有成功</div>' +
          '<div class="pn-empty-text">' + esc(ocr.error || '请重试或重新框选。') + '</div>' +
          '<button type="button" class="pn-btn pn-btn-secondary" data-action="retry-ocr">重试识别</button>' +
        '</div>';
    }

    // done
    const text = ocr.text || '';
    const links = ocr.links || [];
    const secs = (ocr.durationMs != null) ? ' · ' + (ocr.durationMs / 1000).toFixed(1) + 's' : '';
    const badge = '<span class="pn-badge pn-badge-ok">' + ICONS.check + '已完成' + esc(secs) + '</span>';

    if (!text) {
      return head(badge) +
        '<div class="pn-empty">' +
          '<div class="pn-empty-icon">' + ICONS.text + '</div>' +
          '<div class="pn-empty-title">没有识别到文字</div>' +
          '<div class="pn-empty-text">可尝试放大页面，或只框选文字所在的紧凑区域后重试。</div>' +
          '<button type="button" class="pn-btn pn-btn-secondary" data-action="reselect">' + ICONS.scan + '重新框选</button>' +
        '</div>';
    }

    let html = head(badge);

    if (links.length) {
      html += '<div class="pn-links">' +
        '<div class="pn-links-head"><span>发现 ' + links.length + ' 个链接</span><span class="pn-links-count">' + links.length + '</span></div>' +
        links.slice(0, 12).map(function (link, i) {
          return '<div class="pn-link-row">' +
            ICONS.link.replace('<svg ', '<svg class="pn-link-ico" ') +
            '<span class="pn-link-url" title="' + esc(link.url) + '">' + esc(link.display) + '</span>' +
            '<button type="button" class="pn-icon-btn sm" data-action="copy-link" data-index="' + i + '" title="复制链接" aria-label="复制链接">' + ICONS.copy + '</button>' +
            '<button type="button" class="pn-icon-btn sm" data-action="open-link" data-index="' + i + '" title="打开链接" aria-label="打开链接">' + ICONS.external + '</button>' +
          '</div>';
        }).join('') +
      '</div>';
    }

    html += '<div class="pn-ocr-text">' + esc(text) + '</div>';

    html += '<div class="pn-actions">' +
      '<button type="button" class="pn-btn pn-btn-primary" data-action="copy-ocr">' + ICONS.copy + '复制全部文字</button>' +
      (links.length > 1 ? '<button type="button" class="pn-btn pn-btn-secondary" data-action="copy-links">' + ICONS.link + '复制全部链接</button>' : '') +
    '</div>';

    return html;
  }

  /* ---------------- 致命错误 ---------------- */

  function renderFatal(job) {
    const p = job.panel;
    if (!p) return;
    const sec = p.fatalSec;
    if (!job.fatal) {
      sec.hidden = true;
      sec.innerHTML = '';
      return;
    }
    sec.hidden = false;
    sec.innerHTML = '<div class="pn-empty">' +
        '<div class="pn-empty-icon">' + ICONS.info + '</div>' +
        '<div class="pn-empty-title">这次没能识别</div>' +
        '<div class="pn-empty-text">' + esc(job.fatal) + '</div>' +
        '<button type="button" class="pn-btn pn-btn-secondary" data-action="reselect">' + ICONS.scan + '重新框选</button>' +
      '</div>';
    clampPanel(job);
  }

  /* ---------------- 面板交互 ---------------- */

  async function onPanelClick(e) {
    const btn = e.target && e.target.closest ? e.target.closest('button[data-action]') : null;
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();

    const job = currentJob;
    if (!job || !job.panel) return;

    const action = btn.getAttribute('data-action');
    const index = Number(btn.getAttribute('data-index') || 0);

    if (action === 'close') { closePanel(); return; }
    if (action === 'reselect') { startSelection(); return; }
    if (action === 'settings') { sendRuntimeMessage({ type: 'OPEN_OPTIONS' }); return; }
    if (action === 'tool') { sendRuntimeMessage({ type: 'OPEN_TOOL' }); return; }

    if (action === 'copy-qr') {
      copyToClipboard(job.qr.data || '', job.qr.classify && job.qr.classify.kind === 'url' ? '链接已复制' : '内容已复制');
      return;
    }
    if (action === 'copy-qr-password') {
      const info = job.qr.classify || {};
      const pwd = (info.fields || []).find(function (f) { return f.key === 'P'; });
      if (pwd) copyToClipboard(pwd.value, 'WiFi 密码已复制');
      return;
    }
    if (action === 'copy-wifi-field') {
      const info = job.qr.classify || {};
      const f = (info.fields || [])[index];
      if (f) copyToClipboard(f.value, f.label + '已复制');
      return;
    }
    if (action === 'open-qr') {
      const info = job.qr.classify || {};
      if (info.url) openUrl(info.url);
      return;
    }
    if (action === 'run-ocr' || action === 'retry-ocr') {
      runOcrForJob(job);
      return;
    }
    if (action === 'copy-ocr') {
      copyToClipboard(job.ocr.text || '', '文字已复制');
      return;
    }
    if (action === 'copy-links') {
      const text = (job.ocr.links || []).map(function (l) { return l.url; }).join('\n');
      copyToClipboard(text, '已复制 ' + (job.ocr.links || []).length + ' 个链接');
      return;
    }
    if (action === 'copy-link') {
      const link = (job.ocr.links || [])[index];
      if (link) copyToClipboard(link.url, '链接已复制');
      return;
    }
    if (action === 'open-link') {
      const link = (job.ocr.links || [])[index];
      if (link) openUrl(link.url);
    }
  }

  function runOcrForJob(job) {
    if (job.ocr.status === 'loading' || job.ocr.status === 'hidden') return;
    job.ocr.status = 'loading';
    job.ocr.phase = 'init';
    job.ocr.label = '正在准备文字识别…';
    job.ocr.progress = 0;
    job.ocr.error = null;
    updateOcr(job);

    sendRuntimeMessage({ type: 'RUN_OCR', jobId: job.id, ocrLangs: job.ocrLangs }).then(function (res) {
      if (currentJob !== job || job.closed) return;
      if (res && res.ok === false) {
        job.ocr.status = 'error';
        job.ocr.error = res.error || '文字识别启动失败';
        updateOcr(job);
      }
    });
  }

  function openUrl(url) {
    if (!Utils.isSafeHttpUrl(url)) {
      showToast('该内容不是可打开的网页链接', true);
      return;
    }
    sendRuntimeMessage({ type: 'OPEN_URL', url: url }).then(function (res) {
      if (res && res.ok === false) showToast(res.error || '打开链接失败', true);
    });
  }

  async function copyToClipboard(text, successMessage) {
    let ok = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch (err) {
      ok = false;
    }
    if (!ok) ok = legacyCopy(text);
    showToast(ok ? (successMessage || '已复制到剪贴板') : '复制失败，请手动选择文本复制', !ok);
  }

  function legacyCopy(text) {
    const job = currentJob;
    if (!job || !job.panel) return false;
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
      job.panel.root.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      try { job.panel.root.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
      return ok;
    } catch (err) {
      return false;
    }
  }

  function showToast(text, isError) {
    const job = currentJob;
    if (!job || !job.panel) return;
    const toast = job.panel.toast;
    toast.textContent = text;
    toast.classList.toggle('error', !!isError);
    toast.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toast.classList.remove('show');
    }, 1800);
  }

  /* ---------------- 面板定位与拖动 ---------------- */

  function positionPanel(job, initial) {
    const p = job.panel;
    if (!p) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;
    const gap = 14;
    const pr = p.root.getBoundingClientRect();
    const pw = pr.width || PANEL_WIDTH;
    const ph = pr.height || 220;
    const rect = job.rect;

    if (!initial && job.userPositioned) {
      const cur = p.root.getBoundingClientRect();
      let left = clamp(cur.left, margin, Math.max(margin, vw - pw - margin));
      let top = clamp(cur.top, margin, Math.max(margin, vh - ph - margin));
      p.root.style.left = Math.round(left) + 'px';
      p.root.style.top = Math.round(top) + 'px';
      return;
    }

    let left;
    let top;
    const spaceRight = vw - (rect.x + rect.width) - gap - margin;
    const spaceLeft = rect.x - gap - margin;

    if (spaceRight >= pw) {
      left = rect.x + rect.width + gap;
      top = rect.y;
    } else if (spaceLeft >= pw) {
      left = rect.x - gap - pw;
      top = rect.y;
    } else {
      left = vw - pw - margin;
      top = rect.y + rect.height + gap;
      if (top + ph > vh - margin) {
        top = rect.y - gap - ph;
      }
    }

    left = clamp(left, margin, Math.max(margin, vw - pw - margin));
    top = clamp(top, margin, Math.max(margin, vh - ph - margin));
    p.root.style.left = Math.round(left) + 'px';
    p.root.style.top = Math.round(top) + 'px';
  }

  function clampPanel(job) {
    const p = job.panel;
    if (!p) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;
    const pr = p.root.getBoundingClientRect();
    const pw = pr.width || PANEL_WIDTH;
    const ph = pr.height || 0;
    const curLeft = parseFloat(p.root.style.left) || pr.left || 0;
    const curTop = parseFloat(p.root.style.top) || pr.top || 0;
    let left = clamp(curLeft, margin, Math.max(margin, vw - pw - margin));
    let top = clamp(curTop, margin, Math.max(margin, vh - ph - margin));
    if (Math.abs(left - curLeft) > 0.5) p.root.style.left = Math.round(left) + 'px';
    if (Math.abs(top - curTop) > 0.5) p.root.style.top = Math.round(top) + 'px';
  }

  function setupPanelDrag(job) {
    const p = job.panel;
    const head = p.shadow.querySelector('.pn-head');
    let drag = null;

    head.addEventListener('mousedown', function (e) {
      if (e.button !== 0) return;
      if (e.target && e.target.closest && e.target.closest('button')) return;
      e.preventDefault();
      const pr = p.root.getBoundingClientRect();
      drag = { dx: e.clientX - pr.left, dy: e.clientY - pr.top };
      job.userPositioned = true;
      p.root.classList.add('dragging');
      window.addEventListener('mousemove', onMove, true);
      window.addEventListener('mouseup', onUp, true);
    });

    function onMove(e) {
      if (!drag) return;
      e.preventDefault();
      const pr = p.root.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const margin = 12;
      const left = clamp(e.clientX - drag.dx, margin, Math.max(margin, vw - pr.width - margin));
      const top = clamp(e.clientY - drag.dy, margin, Math.max(margin, vh - pr.height - margin));
      p.root.style.left = Math.round(left) + 'px';
      p.root.style.top = Math.round(top) + 'px';
    }

    function onUp() {
      if (!drag) return;
      drag = null;
      p.root.classList.remove('dragging');
      window.removeEventListener('mousemove', onMove, true);
      window.removeEventListener('mouseup', onUp, true);
    }
  }

  /* ============================================================
   * 消息监听
   * ============================================================ */

  chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
    if (!msg || typeof msg !== 'object') return false;
    if (msg.type === 'START_SELECTION') {
      startSelection().catch(function (err) {
        console.error('[qr-ocr] start selection failed', err);
      });
      sendResponse({ ok: true });
      return false;
    }
    if (msg.type === 'RECOGNITION_UPDATE') {
      handleRecognitionEvent(msg);
      return false;
    }
    return false;
  });

  // 页面卸载/刷新时清理浮层
  window.addEventListener('pagehide', function () {
    cancelOverlay();
    if (currentJob) closePanel();
  });
})();

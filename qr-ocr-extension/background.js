/* Service Worker：接收触发、截取当前标签页可见区域、调度 offscreen 识别、转发结果 */
importScripts('shared/common.js');

const OFFSCREEN_DOCUMENT = 'offscreen.html';
const TOOL_PAGE = 'tool.html';

let offscreenCreating = null;

/* ---------------- Offscreen 管理 ---------------- */

async function ensureOffscreen() {
  if (offscreenCreating) return offscreenCreating;
  offscreenCreating = (async function () {
    try {
      if (chrome.offscreen && typeof chrome.offscreen.hasDocument === 'function') {
        const exists = await chrome.offscreen.hasDocument();
        if (exists) return;
      }
    } catch (err) { /* 继续尝试创建 */ }

    try {
      await chrome.offscreen.createDocument({
        url: OFFSCREEN_DOCUMENT,
        reasons: ['WORKERS'],
        justification: '在本地运行二维码解码与 OCR 文字识别'
      });
    } catch (err) {
      const msg = String((err && err.message) || err);
      if (!/single offscreen|Only a single offscreen|already exists/i.test(msg)) {
        throw err;
      }
    }
  })().finally(function () {
    offscreenCreating = null;
  });
  return offscreenCreating;
}

async function sendToOffscreen(payload) {
  await ensureOffscreen();
  let res;
  try {
    res = await chrome.runtime.sendMessage(Object.assign({ target: 'offscreen' }, payload));
  } catch (err) {
    // offscreen 文档可能刚被销毁/尚未就绪，重建后重试一次
    await new Promise(function (resolve) { setTimeout(resolve, 120); });
    await ensureOffscreen();
    res = await chrome.runtime.sendMessage(Object.assign({ target: 'offscreen' }, payload));
  }
  return res;
}

/* ---------------- 触发框选 ---------------- */

async function openToolPage(reason) {
  const url = chrome.runtime.getURL(TOOL_PAGE + (reason ? '?reason=' + encodeURIComponent(reason) : ''));
  try {
    await chrome.tabs.create({ url: url });
  } catch (err) {
    console.error('[qr-ocr] open tool page failed', err);
  }
}

async function startSelectionOnTab(tab) {
  if (!tab || tab.id == null) return { ok: false, error: 'no-tab' };

  const message = { type: 'START_SELECTION' };
  try {
    await chrome.tabs.sendMessage(tab.id, message, { frameId: 0 });
    return { ok: true };
  } catch (err) {
    // 页面上尚未注入（如安装前已打开的标签页），动态注入后重试
  }

  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['shared/common.js', 'content/content.js']
    });
    await chrome.tabs.sendMessage(tab.id, message, { frameId: 0 });
    return { ok: true };
  } catch (err) {
    // Chrome 内置页面 / 扩展商店 / PDF 阅读器等无法注入，退回到图片工具页
    await openToolPage('restricted');
    return { ok: false, reason: 'restricted' };
  }
}

/* ---------------- 截图与调度 ---------------- */

function captureErrorMessage(err) {
  const msg = String((err && err.message) || err || '');
  if (/MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND|quota|rate/i.test(msg)) {
    return '截屏太频繁了，请稍等一秒再试';
  }
  if (/Cannot access|chrome:\/\/|permission/i.test(msg)) {
    return '当前页面受浏览器保护，无法截屏。可右键插件图标，使用「打开图片识别工具」';
  }
  return '截屏失败，请重试';
}

async function handleSelectionCapture(message, tab) {
  if (!tab || tab.id == null) return { ok: false, error: '无法获取当前标签页' };

  // 避免用户刚框选就切换标签页导致截到别的页面
  try {
    const activeTabs = await chrome.tabs.query({ active: true, windowId: tab.windowId });
    const active = activeTabs && activeTabs[0];
    if (!active || active.id !== tab.id) {
      return { ok: false, error: '标签页已切换，请回到原页面重新框选' };
    }
  } catch (err) { /* 查询失败时继续尝试截图 */ }

  let dataUrl;
  try {
    dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
  } catch (err) {
    return { ok: false, error: captureErrorMessage(err) };
  }

  if (!dataUrl) return { ok: false, error: '截屏失败，请重试' };

  try {
    const res = await sendToOffscreen({
      type: 'RECOGNIZE',
      jobId: message.jobId,
      tabId: tab.id,
      imageDataUrl: dataUrl,
      rect: message.rect,
      viewport: message.viewport,
      mode: message.mode,
      ocrLangs: message.ocrLangs
    });
    if (res && res.ok === false) {
      return { ok: false, error: res.error || '识别服务启动失败' };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: '识别服务启动失败，请重新加载插件后再试' };
  }
}

/* ---------------- 生命周期 / 菜单 / 快捷键 ---------------- */

function setupContextMenus() {
  chrome.contextMenus.removeAll(function () {
    chrome.contextMenus.create({
      id: 'start-selection',
      title: '框选识别二维码 / 文字',
      contexts: ['page', 'image', 'link', 'video', 'selection']
    });
    chrome.contextMenus.create({
      id: 'open-tool',
      title: '打开图片识别工具（粘贴 / 上传图片）',
      contexts: ['action']
    });
    chrome.contextMenus.create({
      id: 'open-options',
      title: '设置',
      contexts: ['action']
    });
  });
}

chrome.runtime.onInstalled.addListener(function (details) {
  setupContextMenus();
  if (details.reason === 'install') {
    chrome.runtime.openOptionsPage().catch(function () {});
  }
});

chrome.runtime.onStartup.addListener(function () {
  setupContextMenus();
});

chrome.action.onClicked.addListener(function (tab) {
  startSelectionOnTab(tab).catch(function (err) {
    console.error('[qr-ocr] action click failed', err);
  });
});

if (chrome.commands && chrome.commands.onCommand) {
  chrome.commands.onCommand.addListener(function (command) {
    if (command !== 'start-selection') return;
    chrome.tabs.query({ active: true, lastFocusedWindow: true }).then(function (tabs) {
      if (tabs && tabs[0]) return startSelectionOnTab(tabs[0]);
      return null;
    }).catch(function (err) {
      console.error('[qr-ocr] command failed', err);
    });
  });
}

chrome.contextMenus.onClicked.addListener(function (info, tab) {
  if (info.menuItemId === 'start-selection') {
    if (tab) startSelectionOnTab(tab).catch(function () {});
  } else if (info.menuItemId === 'open-tool') {
    openToolPage();
  } else if (info.menuItemId === 'open-options') {
    chrome.runtime.openOptionsPage().catch(function () {});
  }
});

/* ---------------- 消息路由 ---------------- */

chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
  if (!message || typeof message !== 'object') return false;

  // 来自 offscreen 的识别事件 → 转发给发起任务的标签页
  if (message.source === 'offscreen') {
    if (message.tabId != null) {
      chrome.tabs.sendMessage(message.tabId, {
        type: 'RECOGNITION_UPDATE',
        jobId: message.jobId,
        event: message.event
      }).catch(function () { /* 标签页已关闭或已跳转 */ });
    }
    sendResponse({ ok: true });
    return false;
  }

  switch (message.type) {
    case 'SELECTION_CAPTURE': {
      handleSelectionCapture(message, sender.tab)
        .then(function (res) { sendResponse(res); })
        .catch(function (err) {
          sendResponse({ ok: false, error: (err && err.message) || '识别失败' });
        });
      return true;
    }

    case 'RUN_OCR': {
      const tabId = sender.tab && sender.tab.id;
      if (tabId == null) {
        sendResponse({ ok: false, error: '无法确定当前标签页' });
        return false;
      }
      sendToOffscreen({
        type: 'RUN_OCR',
        jobId: message.jobId,
        tabId: tabId,
        ocrLangs: message.ocrLangs
      }).then(function (res) {
        sendResponse(res || { ok: true });
      }).catch(function (err) {
        sendResponse({ ok: false, error: (err && err.message) || '文字识别启动失败' });
      });
      return true;
    }

    case 'OPEN_URL': {
      if (!QRUtils.isSafeHttpUrl(message.url)) {
        sendResponse({ ok: false, error: '链接格式不安全' });
        return false;
      }
      chrome.tabs.create({ url: message.url }).then(function () {
        sendResponse({ ok: true });
      }).catch(function () {
        sendResponse({ ok: false, error: '打开链接失败' });
      });
      return true;
    }

    case 'OPEN_OPTIONS': {
      chrome.runtime.openOptionsPage().catch(function () {});
      sendResponse({ ok: true });
      return false;
    }

    case 'OPEN_TOOL': {
      openToolPage();
      sendResponse({ ok: true });
      return false;
    }

    case 'GET_SETTINGS_FOR_TOOL': {
      QRUtils.getSettings().then(function (settings) { sendResponse(settings); });
      return true;
    }

    default:
      return false;
  }
});

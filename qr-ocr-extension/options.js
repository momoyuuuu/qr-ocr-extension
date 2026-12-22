/* 设置页：读取 / 保存设置、展示快捷键 */
(function () {
  'use strict';

  const Utils = globalThis.QRUtils;
  const $ = function (sel) { return document.querySelector(sel); };
  let chipTimer = null;
  let toastTimer = null;

  function showToast(text, isError) {
    const el = $('#pageToast');
    el.textContent = text;
    el.classList.toggle('error', !!isError);
    el.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 1900);
  }

  function flashSavedChip(ok) {
    const chip = $('#savedChip');
    chip.textContent = ok ? '已自动保存' : '保存失败，请重试';
    chip.classList.toggle('error', !ok);
    chip.classList.add('flash');
    if (chipTimer) clearTimeout(chipTimer);
    chipTimer = setTimeout(function () {
      chip.classList.remove('flash');
    }, 1200);
  }

  function fillForm(settings) {
    document.querySelectorAll('input[name="mode"]').forEach(function (input) {
      input.checked = input.value === settings.mode;
    });
    document.querySelectorAll('input[name="ocrLangs"]').forEach(function (input) {
      input.checked = input.value === settings.ocrLangs;
    });
  }

  function bindRadios() {
    document.querySelectorAll('input[name="mode"]').forEach(function (input) {
      input.addEventListener('change', function () {
        if (!input.checked) return;
        Utils.saveSettings({ mode: input.value }).then(function (ok) {
          flashSavedChip(ok);
          showToast(ok ? '已保存：默认模式改为「' + ({ auto: '自动', qr: '仅二维码', ocr: '仅文字 OCR' }[input.value] || input.value) + '」' : '保存失败，请重试', !ok);
        });
      });
    });
    document.querySelectorAll('input[name="ocrLangs"]').forEach(function (input) {
      input.addEventListener('change', function () {
        if (!input.checked) return;
        Utils.saveSettings({ ocrLangs: input.value }).then(function (ok) {
          flashSavedChip(ok);
          const opt = Utils.LANG_OPTIONS.find(function (o) { return o.value === input.value; });
          showToast(ok ? '已保存：识别语言改为「' + (opt ? opt.label : input.value) + '」' : '保存失败，请重试', !ok);
        });
      });
    });
  }

  function prettyShortcut(text) {
    if (!text) return '';
    const isMac = /Mac|iPhone|iPad/.test(navigator.platform || '');
    const parts = String(text).split('+').map(function (p) { return p.trim(); }).filter(Boolean);
    const mapped = parts.map(function (part) {
      const k = part.toLowerCase();
      if (k === 'command' || k === 'cmd') return { order: 1, label: isMac ? '⌘' : 'Cmd' };
      if (k === 'macctrl' || k === 'ctrl' || k === 'control') return { order: 2, label: isMac ? '⌃' : 'Ctrl' };
      if (k === 'alt' || k === 'option') return { order: 3, label: isMac ? '⌥' : 'Alt' };
      if (k === 'shift') return { order: 4, label: isMac ? '⇧' : 'Shift' };
      return { order: 5, label: part.toUpperCase() };
    });
    mapped.sort(function (a, b) { return a.order - b.order; });
    return isMac ? mapped.map(function (m) { return m.label; }).join('') : mapped.map(function (m) { return m.label; }).join(' + ');
  }

  async function loadShortcut() {
    const el = $('#shortcutDisplay');
    try {
      const commands = await chrome.commands.getAll();
      const cmd = commands.find(function (c) { return c.name === 'start-selection'; });
      if (cmd && cmd.shortcut) {
        el.textContent = prettyShortcut(cmd.shortcut);
        return;
      }
      const isMac = /Mac|iPhone|iPad/.test(navigator.platform || '');
      el.textContent = isMac ? '⌘ ⇧ Y（未生效）' : 'Alt Shift Y（未生效）';
      el.title = '快捷键可能与其他扩展或系统快捷键冲突，请点击右侧按钮重新设置';
    } catch (err) {
      el.textContent = '未设置';
    }
  }

  function bindActions() {
    $('#openToolBtn').addEventListener('click', function () {
      chrome.tabs.create({ url: chrome.runtime.getURL('tool.html') }).catch(function () {});
    });
    $('#editShortcutBtn').addEventListener('click', function () {
      chrome.tabs.create({ url: 'chrome://extensions/shortcuts' }).catch(function () {
        showToast('无法自动打开快捷键页面，请手动访问 chrome://extensions/shortcuts', true);
      });
    });
  }

  async function init() {
    bindRadios();
    bindActions();
    const settings = await Utils.getSettings();
    fillForm(settings);
    loadShortcut();
  }

  init().catch(function (err) {
    console.error('[qr-ocr options] init failed', err);
  });
})();

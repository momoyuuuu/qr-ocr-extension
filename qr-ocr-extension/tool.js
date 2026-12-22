/* 图片工具页：粘贴 / 上传图片后在本页直接运行二维码解码与 OCR */
(function () {
  'use strict';

  const Utils = globalThis.QRUtils;
  const Recognizer = globalThis.QRRecognizer;

  const $ = function (sel) { return document.querySelector(sel); };
  const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  const clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  const IC = {
    qr: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1.4" fill="none" stroke="currentColor" stroke-width="1.8"/><rect x="14" y="3.5" width="6.5" height="6.5" rx="1.4" fill="none" stroke="currentColor" stroke-width="1.8"/><rect x="3.5" y="14" width="6.5" height="6.5" rx="1.4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M14 14h2.6v2.6H14zM18 18h2.5v2.5H18zM14 18.6h1.8M19 14h1.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    text: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 6h14M12 6v13M8.5 19h7" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
    copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8.5" y="8.5" width="11" height="11" rx="2.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M15.5 5.5A1.9 1.9 0 0 0 13.6 4H6.4A2.4 2.4 0 0 0 4 6.4v7.2a1.9 1.9 0 0 0 1.6 1.9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    external: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 5H19v5.5M19 5l-8 8M10 6.5H7A2 2 0 0 0 5 8.5V17a2 2 0 0 0 2 2h8.5a2 2 0 0 0 2-2v-3" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    link: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.2 13.8a4 4 0 0 0 5.7 0l2.6-2.6a4 4 0 0 0-5.7-5.7l-1.3 1.3" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><path d="M13.8 10.2a4 4 0 0 0-5.7 0l-2.6 2.6a4 4 0 0 0 5.7 5.7l1.3-1.3" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
    wifi: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5a12.2 12.2 0 0 1 16 0M7.2 13a7.6 7.6 0 0 1 9.6 0M10.2 16.4a3.1 3.1 0 0 1 3.6 0" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><circle cx="12" cy="19.3" r="1.2" fill="currentColor"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12.5l4 4 9-9.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    info: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 11v5M12 7.8v.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
  };

  const state = {
    mode: 'auto',
    ocrLangs: 'chi_sim+eng',
    canvas: null,
    imageName: '',
    runId: 0,
    qr: { status: 'hidden', data: null, classify: null, error: null },
    ocr: { status: 'hidden', phase: 'init', label: '', progress: 0, text: null, links: [], error: null, durationMs: null },
    fatal: null,
    worker: null,
    workerLangs: '',
    ocrRunning: false
  };
  let toastTimer = null;

  /* ---------------- 提示 ---------------- */

  function showToast(text, isError) {
    const el = $('#pageToast');
    el.textContent = text;
    el.classList.toggle('error', !!isError);
    el.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 1900);
  }

  function showInputError(text) {
    const el = $('#inputError');
    el.textContent = text;
    el.hidden = false;
  }

  function hideInputError() {
    const el = $('#inputError');
    el.textContent = '';
    el.hidden = true;
  }

  async function copyText(text, message) {
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch (err) {
      ok = false;
    }
    if (!ok) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        ta.remove();
      } catch (err) { ok = false; }
    }
    showToast(ok ? (message || '已复制到剪贴板') : '复制失败，请手动选择文本复制', !ok);
  }

  function openUrl(url) {
    if (!Utils.isSafeHttpUrl(url)) {
      showToast('该内容不是可打开的网页链接', true);
      return;
    }
    chrome.tabs.create({ url: url }).catch(function () {
      showToast('打开链接失败', true);
    });
  }

  /* ---------------- 界面状态 ---------------- */

  function updateModeUI() {
    document.querySelectorAll('#modeSwitch button').forEach(function (btn) {
      const active = btn.getAttribute('data-mode') === state.mode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  }

  function setMode(mode) {
    if (['auto', 'qr', 'ocr'].indexOf(mode) === -1) return;
    state.mode = mode;
    updateModeUI();
    Utils.saveSettings({ mode: mode });
    if (state.canvas) runRecognition(mode);
  }

  function ensureShell() {
    const body = $('#resultBody');
    body.innerHTML = '<section class="res-sec" id="resQr" hidden></section><section class="res-sec" id="resOcr" hidden></section>';
  }

  function resetResult(mode) {
    state.fatal = null;
    state.qr = {
      status: mode === 'ocr' ? 'hidden' : 'decoding',
      data: null,
      classify: null,
      error: null
    };
    state.ocr = {
      status: mode === 'ocr' ? 'loading' : 'hidden',
      phase: 'init',
      label: mode === 'ocr' ? '正在准备文字识别…' : '',
      progress: 0,
      text: null,
      links: [],
      error: null,
      durationMs: null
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

  /* ---------------- 二维码结果渲染 ---------------- */

  function qrHtml() {
    const qr = state.qr;
    const head = function (badges) {
      return '<div class="res-head"><span class="res-title">' + IC.qr + '二维码</span><span class="spacer"></span>' + badges + '</div>';
    };

    if (qr.status === 'decoding') {
      return head('<span class="res-badge muted"><i class="res-dot"></i>识别中</span>') +
        '<div class="res-progress"><div class="res-progress-top"><span class="res-spinner"></span><span class="res-progress-label">正在定位并解码二维码…</span></div></div>';
    }

    if (qr.status === 'found') {
      const info = qr.classify || Utils.classifyQR(qr.data);
      const badges = '<span class="res-badge ok">' + IC.check + '已识别</span><span class="res-badge type">' + esc(info.label) + '</span>';
      let body = '';
      if (info.kind === 'wifi' && info.fields && info.fields.length) {
        body += '<div class="res-kv">' + info.fields.map(function (f, i) {
          return '<div class="res-kv-row">' +
            '<span class="res-kv-key">' + esc(f.label) + '</span>' +
            '<span class="res-kv-val">' + esc(f.value) + '</span>' +
            '<button type="button" class="res-icon-btn" data-action="copy-wifi-field" data-index="' + i + '" title="复制' + esc(f.label) + '" aria-label="复制' + esc(f.label) + '">' + IC.copy + '</button>' +
          '</div>';
        }).join('') + '</div>';
      } else {
        body += '<div class="res-code">' + esc(qr.data) + '</div>';
      }

      const actions = [];
      if (info.kind === 'url' && info.url) {
        actions.push('<button type="button" class="btn btn-primary btn-sm" data-action="open-qr">' + IC.external + '打开链接</button>');
        actions.push('<button type="button" class="btn btn-secondary btn-sm" data-action="copy-qr">' + IC.copy + '复制链接</button>');
      } else if (info.kind === 'wifi') {
        const pwd = (info.fields || []).find(function (f) { return f.key === 'P'; });
        if (pwd) actions.push('<button type="button" class="btn btn-primary btn-sm" data-action="copy-qr-password">' + IC.copy + '复制密码</button>');
        actions.push('<button type="button" class="btn btn-secondary btn-sm" data-action="copy-qr">' + IC.copy + '复制原始内容</button>');
      } else {
        actions.push('<button type="button" class="btn btn-primary btn-sm" data-action="copy-qr">' + IC.copy + '复制内容</button>');
      }
      return head(badges) + body + '<div class="res-actions">' + actions.join('') + '</div>';
    }

    if (qr.status === 'not_found') {
      if (state.mode === 'auto') {
        const tail = state.ocr.status === 'done'
          ? '已为你提取图中文字。'
          : (state.ocr.status === 'error' ? '文字识别未成功，可点击「重新识别」再试。' : '正在自动识别图中文字…');
        return '<div class="res-note">' + IC.info + '<span><strong>未发现二维码</strong>，' + tail + '</span></div>';
      }
      return head('<span class="res-badge muted">未识别</span>') +
        '<div class="res-empty"><div class="res-empty-title">没有识别到二维码</div><div class="res-empty-text">请换一张更清晰、完整的图片，或确保二维码四周留有白边。</div></div>';
    }

    if (qr.status === 'error') {
      if (state.mode === 'auto') {
        return '<div class="res-note">' + IC.info + '<span><strong>二维码解码出错</strong>，已继续尝试文字识别。</span></div>';
      }
      return head('<span class="res-badge muted">识别失败</span>') +
        '<div class="res-empty"><div class="res-empty-title">二维码识别出错</div><div class="res-empty-text">' + esc(qr.error || '请更换图片后重试。') + '</div></div>';
    }
    return '';
  }

  function renderQr() {
    const sec = $('#resQr');
    if (!sec) return;
    if (state.mode === 'ocr' || state.fatal || state.qr.status === 'hidden') {
      sec.hidden = true;
      sec.innerHTML = '';
      return;
    }
    sec.hidden = false;
    sec.innerHTML = qrHtml();
  }

  /* ---------------- OCR 结果渲染 ---------------- */

  function ocrHead(badges) {
    return '<div class="res-head"><span class="res-title">' + IC.text + '文字与链接</span><span class="spacer"></span>' + badges + '</div>';
  }

  function ocrHtml() {
    const ocr = state.ocr;

    if (ocr.status === 'idle') {
      return ocrHead('<span class="res-badge muted">未开始</span>') +
        '<div class="res-cta">' +
          '<span class="res-cta-icon">T</span>' +
          '<div class="res-cta-text"><div class="res-cta-title">还需要提取图中的文字？</div><div class="res-cta-sub">识别不可复制的文字，并自动提取链接</div></div>' +
          '<button type="button" class="btn btn-secondary btn-sm" data-action="run-ocr">识别文字</button>' +
        '</div>';
    }

    if (ocr.status === 'loading') {
      const d = ocrDisplay(ocr);
      return ocrHead('<span class="res-badge muted"><i class="res-dot"></i>识别中</span>') +
        '<div class="res-progress">' +
          '<div class="res-progress-top"><span class="res-spinner"></span><span class="res-progress-label">' + esc(ocr.label + (d.showPct ? ' ' + d.pct + '%' : '')) + '</span></div>' +
          '<div class="res-progress-track"><div class="res-progress-bar" style="width:' + d.pct + '%"></div></div>' +
          '<div class="res-progress-hint">首次识别需加载本地模型，通常 1–3 秒完成；图片较大或文字较多时会稍久一些。</div>' +
        '</div>';
    }

    if (ocr.status === 'error') {
      return ocrHead('<span class="res-badge muted">识别失败</span>') +
        '<div class="res-empty"><div class="res-empty-title">文字识别没有成功</div><div class="res-empty-text">' + esc(ocr.error || '请重新识别。') + '</div>' +
        '<div class="res-actions" style="justify-content:center"><button type="button" class="btn btn-secondary btn-sm" data-action="retry-ocr">重试识别</button></div></div>';
    }

    const text = ocr.text || '';
    const links = ocr.links || [];
    const secs = ocr.durationMs != null ? ' · ' + (ocr.durationMs / 1000).toFixed(1) + 's' : '';
    const badge = '<span class="res-badge ok">' + IC.check + '已完成' + esc(secs) + '</span>';

    if (!text) {
      return ocrHead(badge) +
        '<div class="res-empty"><div class="res-empty-title">没有识别到文字</div><div class="res-empty-text">可换一张文字更清晰、分辨率更高的图片后重试。</div></div>';
    }

    let html = ocrHead(badge);

    if (links.length) {
      html += '<div class="res-links">' +
        '<div class="res-links-head"><span>发现 ' + links.length + ' 个链接</span><span class="res-links-count">' + links.length + '</span></div>' +
        links.slice(0, 12).map(function (link, i) {
          return '<div class="res-link-row">' +
            IC.link.replace('<svg ', '<svg class="res-link-ico" ') +
            '<span class="res-link-url" title="' + esc(link.url) + '">' + esc(link.display) + '</span>' +
            '<button type="button" class="res-icon-btn" data-action="copy-link" data-index="' + i + '" title="复制链接" aria-label="复制链接">' + IC.copy + '</button>' +
            '<button type="button" class="res-icon-btn" data-action="open-link" data-index="' + i + '" title="打开链接" aria-label="打开链接">' + IC.external + '</button>' +
          '</div>';
        }).join('') +
      '</div>';
    }

    html += '<div class="res-text">' + esc(text) + '</div>';
    html += '<div class="res-actions">' +
      '<button type="button" class="btn btn-primary btn-sm" data-action="copy-ocr">' + IC.copy + '复制全部文字</button>' +
      (links.length > 1 ? '<button type="button" class="btn btn-secondary btn-sm" data-action="copy-links">' + IC.link + '复制全部链接</button>' : '') +
    '</div>';

    return html;
  }

  function patchOcrProgress() {
    const sec = $('#resOcr');
    if (!sec) return;
    const card = sec.querySelector('.res-progress');
    if (!card) {
      renderOcr();
      return;
    }
    const d = ocrDisplay(state.ocr);
    const label = card.querySelector('.res-progress-label');
    const bar = card.querySelector('.res-progress-bar');
    if (label) label.textContent = state.ocr.label + (d.showPct ? ' ' + d.pct + '%' : '');
    if (bar) bar.style.width = d.pct + '%';
  }

  function renderOcr() {
    const sec = $('#resOcr');
    if (!sec) return;
    if (state.mode === 'qr' || state.fatal || state.ocr.status === 'hidden') {
      sec.hidden = true;
      sec.innerHTML = '';
      return;
    }
    sec.hidden = false;
    if (state.ocr.status === 'loading' && sec.querySelector('.res-progress')) {
      patchOcrProgress();
      return;
    }
    sec.innerHTML = ocrHtml();
  }

  function renderFatal() {
    const body = $('#resultBody');
    if (!state.fatal) return;
    body.innerHTML = '<div class="res-fatal"><div class="res-fatal-title">这次没能识别</div><div class="res-fatal-text">' + esc(state.fatal) + '</div></div>';
  }

  /* ---------------- OCR 执行 ---------------- */

  function makeLogger(owner) {
    return function (m) {
      if (!owner || owner.runId !== state.runId) return;
      if (state.ocr.status !== 'loading') return;
      const status = String((m && m.status) || '');
      let phase = 'init';
      let label = '正在准备识别…';
      if (status === 'recognizing text') { phase = 'recognize'; label = '正在识别文字…'; }
      else if (status === 'loading tesseract core') { label = '正在加载 OCR 引擎…'; }
      else if (status === 'initializing tesseract') { label = '正在初始化 OCR 引擎…'; }
      else if (status === 'loading language traineddata') { label = '正在加载识别模型…'; }
      else if (status === 'initializing api') { label = '正在准备识别引擎…'; }
      const progress = clamp(Number(m && m.progress) || 0, 0, 1);
      const key = phase + '|' + label + '|' + Math.round(progress * 60);
      if (owner.lastKey === key) return;
      owner.lastKey = key;
      state.ocr.phase = phase;
      state.ocr.label = label;
      state.ocr.progress = progress;
      patchOcrProgress();
    };
  }

  async function runToolOcr(runId) {
    if (state.ocrRunning) {
      // 新任务优先：停掉旧的 worker，旧结果会被 runId 过滤掉
      const old = state.worker;
      state.worker = null;
      state.workerLangs = '';
      state.ocrRunning = false;
      if (old) {
        if (old.__owner) old.__owner.runId = null;
        try { await old.terminate(); } catch (err) { /* ignore */ }
      }
      if (runId !== state.runId) return;
    }

    state.ocrRunning = true;
    let worker = null;
    try {
      if (state.worker && state.workerLangs === state.ocrLangs) {
        worker = state.worker;
        if (!worker.__owner) worker.__owner = { runId: runId, lastKey: '' };
        worker.__owner.runId = runId;
        worker.__owner.lastKey = '';
      } else {
        if (state.worker) {
          const old = state.worker;
          state.worker = null;
          state.workerLangs = '';
          if (old.__owner) old.__owner.runId = null;
          try { await old.terminate(); } catch (err) { /* ignore */ }
        }
        const owner = { runId: runId, lastKey: '' };
        worker = await Recognizer.createOcrWorker(state.ocrLangs.split('+'), makeLogger(owner));
        worker.__owner = owner;
        state.worker = worker;
        state.workerLangs = state.ocrLangs;
      }

      if (runId !== state.runId) return;

      const started = performance.now();
      const text = await Recognizer.recognizeText(worker, state.canvas);
      if (runId !== state.runId) return;

      state.ocr.status = 'done';
      state.ocr.text = text;
      state.ocr.links = Utils.extractLinks(text);
      state.ocr.durationMs = Math.round(performance.now() - started);
      renderOcr();
      renderQr();
      $('#resultSub').textContent = text ? '识别完成' : '未识别到文字';
    } catch (err) {
      if (runId !== state.runId) return;
      if (worker && state.worker === worker) {
        if (worker.__owner) worker.__owner.runId = null;
        state.worker = null;
        state.workerLangs = '';
        try { await worker.terminate(); } catch (e) { /* ignore */ }
      }
      state.ocr.status = 'error';
      state.ocr.error = '文字识别失败：' + ((err && err.message) || '未知错误');
      renderOcr();
      renderQr();
      $('#resultSub').textContent = '识别未完成';
    } finally {
      if (runId === state.runId) state.ocrRunning = false;
    }
  }

  /* ---------------- 总调度 ---------------- */

  async function runRecognition(mode) {
    if (!state.canvas) return;
    const runId = ++state.runId;
    state.mode = mode;
    updateModeUI();
    resetResult(mode);
    $('#resultSub').textContent = mode === 'qr' ? '正在解码二维码…' : (mode === 'ocr' ? '正在识别文字…' : '正在识别…');
    ensureShell();
    renderQr();
    renderOcr();

    if (mode !== 'ocr') {
      await sleep(20);
      if (runId !== state.runId) return;

      let qr = null;
      let qrError = null;
      try {
        qr = Recognizer.decodeQR(state.canvas);
      } catch (err) {
        qrError = (err && err.message) || '二维码解码出错';
      }
      if (runId !== state.runId) return;

      if (qr && qr.data) {
        state.qr.status = 'found';
        state.qr.data = qr.data;
        state.qr.classify = Utils.classifyQR(qr.data);
        if (mode === 'auto') state.ocr.status = 'idle';
        renderQr();
        renderOcr();
        $('#resultSub').textContent = '已识别二维码';
        if (mode === 'auto' || mode === 'qr') return;
      } else {
        state.qr.status = qrError ? 'error' : 'not_found';
        state.qr.error = qrError;
        if (mode === 'auto') {
          state.ocr.status = 'loading';
          state.ocr.label = '正在准备文字识别…';
          state.ocr.progress = 0;
          state.ocr.phase = 'init';
        }
        renderQr();
        renderOcr();
        if (mode === 'qr') {
          $('#resultSub').textContent = qrError ? '二维码解码出错' : '没有识别到二维码';
          return;
        }
      }
    }

    if (runId !== state.runId) return;
    state.ocr.status = 'loading';
    state.ocr.phase = 'init';
    state.ocr.label = state.ocr.label || '正在准备文字识别…';
    state.ocr.progress = 0;
    renderOcr();
    $('#resultSub').textContent = '正在识别文字…';
    runToolOcr(runId);
  }

  function startOcrFromCta() {
    const jobRunId = state.runId;
    state.ocr.status = 'loading';
    state.ocr.phase = 'init';
    state.ocr.label = '正在准备文字识别…';
    state.ocr.progress = 0;
    state.ocr.error = null;
    renderOcr();
    $('#resultSub').textContent = '正在识别文字…';
    runToolOcr(jobRunId);
  }

  /* ---------------- 事件：结果区按钮 ---------------- */

  $('#resultBody').addEventListener('click', function (e) {
    const btn = e.target && e.target.closest ? e.target.closest('button[data-action]') : null;
    if (!btn) return;
    e.preventDefault();
    const action = btn.getAttribute('data-action');
    const index = Number(btn.getAttribute('data-index') || 0);
    const qrInfo = state.qr.classify || {};

    if (action === 'copy-qr') {
      copyText(state.qr.data || '', qrInfo.kind === 'url' ? '链接已复制' : '内容已复制');
    } else if (action === 'copy-qr-password') {
      const pwd = (qrInfo.fields || []).find(function (f) { return f.key === 'P'; });
      if (pwd) copyText(pwd.value, 'WiFi 密码已复制');
    } else if (action === 'copy-wifi-field') {
      const f = (qrInfo.fields || [])[index];
      if (f) copyText(f.value, f.label + '已复制');
    } else if (action === 'open-qr') {
      if (qrInfo.url) openUrl(qrInfo.url);
    } else if (action === 'run-ocr' || action === 'retry-ocr') {
      startOcrFromCta();
    } else if (action === 'copy-ocr') {
      copyText(state.ocr.text || '', '文字已复制');
    } else if (action === 'copy-links') {
      copyText((state.ocr.links || []).map(function (l) { return l.url; }).join('\n'), '已复制 ' + (state.ocr.links || []).length + ' 个链接');
    } else if (action === 'copy-link') {
      const link = (state.ocr.links || [])[index];
      if (link) copyText(link.url, '链接已复制');
    } else if (action === 'open-link') {
      const link = (state.ocr.links || [])[index];
      if (link) openUrl(link.url);
    }
  });

  /* ---------------- 事件：图片输入 ---------------- */

  function readFileAsDataURL(file) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.onerror = function () { reject(new Error('读取图片失败')); };
      reader.readAsDataURL(file);
    });
  }

  async function loadFile(file, displayName) {
    hideInputError();
    if (!file) return;

    const isImageType = file.type ? file.type.indexOf('image/') === 0 : /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(file.name || '');
    if (!isImageType) {
      showInputError('请选择图片文件（PNG / JPG / WebP / GIF）。');
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      showInputError('图片超过 25 MB，请压缩或截取更小的区域后再试。');
      return;
    }

    try {
      const dataUrl = await readFileAsDataURL(file);
      const canvas = await Recognizer.dataUrlToCanvas(dataUrl, 3600);
      state.canvas = canvas;
      state.imageName = displayName || file.name || '图片';

      const img = $('#previewImg');
      img.src = dataUrl;
      $('#previewName').textContent = state.imageName;
      $('#previewDims').textContent = canvas.width + ' × ' + canvas.height + ' 像素';
      $('#dropZone').hidden = true;
      $('#previewWrap').hidden = false;

      // 重置旧结果，开始新一轮识别
      state.runId += 1;
      runRecognition(state.mode);
    } catch (err) {
      showInputError('图片读取失败：' + ((err && err.message) || '请更换图片后重试'));
    }
  }

  function pickFile() {
    const input = $('#fileInput');
    input.value = '';
    input.click();
  }

  function hasFiles(e) {
    const dt = e.dataTransfer;
    if (!dt) return false;
    const types = dt.types || [];
    for (let i = 0; i < types.length; i += 1) {
      if (types[i] === 'Files') return true;
    }
    return false;
  }

  function bindEvents() {
    const dropZone = $('#dropZone');
    const fileInput = $('#fileInput');

    dropZone.addEventListener('click', function (e) {
      // 程序化触发的 input.click() 会冒泡回来，这里必须忽略，避免递归
      if (e.target === fileInput) return;
      // 点击「选择图片」或拖放区其他位置都打开文件选择框
      e.preventDefault();
      pickFile();
    });
    dropZone.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        pickFile();
      }
    });
    fileInput.addEventListener('change', function () {
      const file = fileInput.files && fileInput.files[0];
      if (file) loadFile(file);
    });
    $('#replaceBtn').addEventListener('click', pickFile);
    $('#rerunBtn').addEventListener('click', function () {
      if (!state.canvas) return;
      state.runId += 1;
      runRecognition(state.mode);
    });

    $('#modeSwitch').addEventListener('click', function (e) {
      const btn = e.target && e.target.closest ? e.target.closest('button[data-mode]') : null;
      if (!btn) return;
      setMode(btn.getAttribute('data-mode'));
    });

    $('#openOptionsBtn').addEventListener('click', function () {
      chrome.runtime.openOptionsPage().catch(function () {});
    });
    $('#bannerClose').addEventListener('click', function () {
      $('#restrictedBanner').hidden = true;
    });

    document.addEventListener('paste', function (e) {
      const items = (e.clipboardData && e.clipboardData.items) || [];
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        if (item.type && item.type.indexOf('image/') === 0) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            loadFile(file, '剪贴板图片');
            return;
          }
        }
      }
    });

    let dragDepth = 0;
    window.addEventListener('dragenter', function (e) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth += 1;
      document.body.classList.add('file-over');
    });
    window.addEventListener('dragover', function (e) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    });
    window.addEventListener('dragleave', function (e) {
      if (!hasFiles(e)) return;
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) document.body.classList.remove('file-over');
    });
    window.addEventListener('drop', function (e) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth = 0;
      document.body.classList.remove('file-over');
      const files = e.dataTransfer.files;
      if (files && files.length) loadFile(files[0]);
    });
  }

  /* ---------------- 初始化 ---------------- */

  async function init() {
    bindEvents();

    if (/Mac|iPhone|iPad/.test(navigator.platform || '')) {
      $('#pasteKbd').textContent = '⌘V';
    } else {
      $('#pasteKbd').textContent = 'Ctrl+V';
    }

    try {
      const params = new URLSearchParams(location.search);
      if (params.get('reason') === 'restricted') $('#restrictedBanner').hidden = false;
    } catch (err) { /* ignore */ }

    const settings = await Utils.getSettings();
    state.mode = settings.mode;
    state.ocrLangs = settings.ocrLangs;
    updateModeUI();
    const lang = Utils.LANG_OPTIONS.find(function (o) { return o.value === state.ocrLangs; });
    $('#langLabel').textContent = lang ? lang.label : '中文 + 英文';
  }

  init().catch(function (err) {
    console.error('[qr-ocr tool] init failed', err);
  });
})();

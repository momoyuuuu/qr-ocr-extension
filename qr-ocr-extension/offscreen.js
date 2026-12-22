/* Offscreen 文档：承担截图裁剪、二维码解码、Tesseract OCR，结果通过 Service Worker 转发给发起识别的标签页 */
(function () {
  'use strict';

  const Utils = globalThis.QRUtils;
  const Recognizer = globalThis.QRRecognizer;

  const MAX_KEPT_JOBS = 6;

  const state = {
    worker: null,
    workerLangs: '',
    workerProgress: null,
    jobs: new Map(),              // jobId -> { jobId, tabId, canvas, mode, ocrLangs, createdAt }
    latestJobByTab: new Map(),    // tabId -> jobId
    ocrQueue: [],
    queueRunning: false
  };

  function emit(job, event) {
    try {
      chrome.runtime.sendMessage({
        target: 'background',
        source: 'offscreen',
        jobId: job.jobId,
        tabId: job.tabId,
        event: event
      }).catch(function () { /* Service Worker 可能正在重启，忽略 */ });
    } catch (err) {
      console.warn('[qr-ocr] emit failed', err);
    }
  }

  function emitDone(job) {
    emit(job, { kind: 'done' });
  }

  function rememberJob(job) {
    state.jobs.set(job.jobId, job);
    while (state.jobs.size > MAX_KEPT_JOBS) {
      const oldestKey = state.jobs.keys().next().value;
      state.jobs.delete(oldestKey);
    }
  }

  function userMessage(err) {
    const msg = String((err && err.message) || err || '未知错误');
    return msg.length > 140 ? msg.slice(0, 140) + '…' : msg;
  }

  /* ---------------- 二维码事件 ---------------- */

  async function handleRecognize(msg) {
    const job = {
      jobId: msg.jobId,
      tabId: msg.tabId,
      canvas: null,
      mode: msg.mode || 'auto',
      ocrLangs: msg.ocrLangs || 'chi_sim+eng',
      createdAt: Date.now()
    };

    let canvas;
    try {
      canvas = await Recognizer.cropScreenshot(msg.imageDataUrl, msg.rect, msg.viewport);
    } catch (err) {
      emit(job, { kind: 'fatal', error: '截屏裁剪失败：' + userMessage(err) });
      emitDone(job);
      return;
    }

    job.canvas = canvas;
    rememberJob(job);
    state.latestJobByTab.set(job.tabId, job.jobId);

    // 仅文字模式：跳过二维码
    if (job.mode === 'ocr') {
      enqueueOcr(job.jobId, job.tabId);
      return;
    }

    let qr = null;
    let qrError = null;
    try {
      qr = Recognizer.decodeQR(canvas);
    } catch (err) {
      qrError = userMessage(err);
    }

    if (qr && qr.data) {
      const classify = Utils.classifyQR(qr.data);
      emit(job, {
        kind: 'qr',
        status: 'found',
        data: qr.data,
        classify: classify,
        version: qr.version || null
      });
      if (job.mode === 'auto') {
        // 自动模式：找到二维码后先展示结果，文字识别由用户决定是否继续
        emitDone(job);
      } else {
        emitDone(job);
      }
      return;
    }

    emit(job, {
      kind: 'qr',
      status: qrError ? 'error' : 'not_found',
      error: qrError
    });

    if (job.mode === 'auto') {
      // 未发现二维码 → 自动转为文字识别
      enqueueOcr(job.jobId, job.tabId);
    } else {
      emitDone(job);
    }
  }

  /* ---------------- OCR 队列 ---------------- */

  function enqueueOcr(jobId, tabId) {
    const job = state.jobs.get(jobId);
    if (!job) {
      try {
        chrome.runtime.sendMessage({
          target: 'background',
          source: 'offscreen',
          jobId: jobId,
          tabId: tabId,
          event: { kind: 'ocr', status: 'error', error: '识别任务已过期，请重新框选' }
        }).catch(function () {});
      } catch (err) { /* ignore */ }
      return;
    }
    state.latestJobByTab.set(tabId, jobId);
    if (state.ocrQueue.indexOf(jobId) === -1) state.ocrQueue.push(jobId);
    drainOcrQueue();
  }

  async function terminateWorker() {
    const w = state.worker;
    state.worker = null;
    state.workerLangs = '';
    state.workerProgress = null;
    if (w) {
      try { await w.terminate(); } catch (err) { /* ignore */ }
    }
  }

  async function getWorker(langs, progress) {
    if (state.worker && state.workerLangs === langs) {
      state.workerProgress = progress;
      return state.worker;
    }
    if (state.worker) {
      await terminateWorker();
    }
    state.workerProgress = progress;
    let worker;
    try {
      worker = await Recognizer.createOcrWorker(langs.split('+'), function (m) {
        if (typeof state.workerProgress === 'function') state.workerProgress(m);
      });
    } catch (err) {
      state.workerProgress = null;
      throw err;
    }
    state.worker = worker;
    state.workerLangs = langs;
    return worker;
  }

  function makeProgressHandler(job, register) {
    let lastKey = '';
    return function (m) {
      if (!m) return;
      const status = String(m.status || '');
      let phase = 'init';
      let label = '正在准备识别…';
      if (status === 'recognizing text') {
        phase = 'recognize';
        label = '正在识别文字…';
      } else if (status === 'loading tesseract core') {
        label = '正在加载 OCR 引擎…';
      } else if (status === 'initializing tesseract') {
        label = '正在初始化 OCR 引擎…';
      } else if (status === 'loading language traineddata') {
        label = '正在加载识别模型…';
      } else if (status === 'initializing api') {
        label = '正在准备识别引擎…';
      } else if (status) {
        label = '正在准备识别…';
      }
      const progress = Math.max(0, Math.min(1, Number(m.progress) || 0));
      const key = phase + '|' + label + '|' + Math.round(progress * 60);
      if (key === lastKey) return;
      lastKey = key;
      if (register) register(phase);
      emit(job, { kind: 'ocr-progress', phase: phase, label: label, progress: progress });
    };
  }

  async function runOcr(job) {
    let phase = 'init';
    const onProgress = makeProgressHandler(job, function (p) { phase = p; });
    emit(job, { kind: 'ocr-progress', phase: 'init', label: '正在准备 OCR 引擎…', progress: 0 });

    try {
      const worker = await getWorker(job.ocrLangs, onProgress);
      state.workerProgress = onProgress;
      const started = performance.now();
      const text = await Recognizer.recognizeText(worker, job.canvas);
      const durationMs = Math.round(performance.now() - started);
      emit(job, {
        kind: 'ocr',
        status: 'done',
        text: text,
        links: Utils.extractLinks(text),
        durationMs: durationMs
      });
      return true;
    } catch (err) {
      // worker 可能已异常退出，重置后下次重新创建
      await terminateWorker();
      emit(job, {
        kind: 'ocr',
        status: 'error',
        error: '文字识别失败：' + userMessage(err)
      });
      return false;
    } finally {
      state.workerProgress = null;
      emitDone(job);
    }
  }

  async function drainOcrQueue() {
    if (state.queueRunning) return;
    state.queueRunning = true;
    try {
      while (state.ocrQueue.length) {
        const jobId = state.ocrQueue.shift();
        const job = state.jobs.get(jobId);
        if (!job) continue;

        // 同一标签页已发起更新的任务，跳过过期任务
        if (state.latestJobByTab.get(job.tabId) !== jobId) {
          emit(job, { kind: 'ocr', status: 'cancelled' });
          emitDone(job);
          continue;
        }

        const ok = await runOcr(job);
        // 成功后释放任务画布；失败时保留，便于用户点击「重试识别」
        if (ok) state.jobs.delete(jobId);
      }
    } finally {
      state.queueRunning = false;
    }
  }

  function handleRunOcr(msg) {
    const job = state.jobs.get(msg.jobId);
    if (!job) {
      const fake = { jobId: msg.jobId, tabId: msg.tabId };
      emit(fake, { kind: 'ocr', status: 'error', error: '识别任务已过期，请重新框选' });
      emitDone(fake);
      return;
    }
    if (msg.ocrLangs) job.ocrLangs = msg.ocrLangs;
    job.tabId = msg.tabId;
    enqueueOcr(job.jobId, job.tabId);
  }

  chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
    if (!msg || msg.target !== 'offscreen') return false;

    if (msg.type === 'RECOGNIZE') {
      handleRecognize(msg);
      sendResponse({ ok: true });
      return false;
    }
    if (msg.type === 'RUN_OCR') {
      handleRunOcr(msg);
      sendResponse({ ok: true });
      return false;
    }
    if (msg.type === 'PING') {
      sendResponse({ ok: true });
      return false;
    }
    return false;
  });
})();

/* 本地识别核心：截图裁剪、二维码解码、Tesseract OCR。供 offscreen 文档与图片工具页共用。 */
(function (global) {
  'use strict';

  const WORKER_PATH = 'vendor/tesseract/worker.min.js';
  const CORE_PATH = 'vendor/tesseract-core';
  const LANG_PATH = 'vendor/tessdata';

  function extUrl(path) {
    return chrome.runtime.getURL(path);
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function createCanvas(width, height) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(width));
    c.height = Math.max(1, Math.round(height));
    return c;
  }

  function loadBitmap(dataUrl) {
    return fetch(dataUrl)
      .then(function (res) {
        if (!res.ok) throw new Error('图片数据读取失败');
        return res.blob();
      })
      .then(function (blob) { return createImageBitmap(blob); });
  }

  /**
   * 将 dataURL（截图或上传图片）绘制为限制尺寸内的 canvas
   */
  function dataUrlToCanvas(dataUrl, maxDim) {
    return loadBitmap(dataUrl).then(function (bitmap) {
      try {
        const limit = maxDim || 3600;
        const scale = Math.min(1, limit / Math.max(bitmap.width, bitmap.height));
        const canvas = createCanvas(bitmap.width * scale, bitmap.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        return canvas;
      } finally {
        if (bitmap.close) bitmap.close();
      }
    });
  }

  /**
   * 从整屏截图中按内容脚本给出的 CSS 像素选区裁剪
   */
  function cropScreenshot(dataUrl, rect, viewport) {
    return loadBitmap(dataUrl).then(function (bitmap) {
      try {
        const vw = Math.max(1, Number(viewport && viewport.width) || 1);
        const vh = Math.max(1, Number(viewport && viewport.height) || 1);
        const scaleX = bitmap.width / vw;
        const scaleY = bitmap.height / vh;

        const x0 = clamp(Math.floor(rect.x * scaleX), 0, bitmap.width - 1);
        const y0 = clamp(Math.floor(rect.y * scaleY), 0, bitmap.height - 1);
        const x1 = clamp(Math.ceil((rect.x + rect.width) * scaleX), x0 + 1, bitmap.width);
        const y1 = clamp(Math.ceil((rect.y + rect.height) * scaleY), y0 + 1, bitmap.height);

        const canvas = createCanvas(x1 - x0, y1 - y0);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(bitmap, x0, y0, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
        return canvas;
      } finally {
        if (bitmap.close) bitmap.close();
      }
    });
  }

  /* ---------------- 二维码 ---------------- */

  function makeQrVariant(src, scale, padRatio) {
    const pad = Math.max(24, Math.round(Math.max(src.width, src.height) * padRatio));
    const canvas = createCanvas(src.width * scale + pad * 2, src.height * scale + pad * 2);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // 放大小图时用邻近插值保留模块边缘，缩小/等大时用平滑插值
    ctx.imageSmoothingEnabled = scale < 1;
    ctx.drawImage(src, pad, pad, Math.round(src.width * scale), Math.round(src.height * scale));
    return canvas;
  }

  function runJsQR(canvas) {
    if (typeof jsQR !== 'function') throw new Error('二维码解码库未加载');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return jsQR(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' });
  }

  function cloneCanvas(src) {
    const c = createCanvas(src.width, src.height);
    c.getContext('2d').drawImage(src, 0, 0);
    return c;
  }

  /**
   * 灰度 + 对比度拉伸，改善低对比度/发灰截图的识别率
   */
  function contrastStretch(canvas) {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = img.data;
    const hist = new Uint32Array(256);
    const n = d.length / 4;
    for (let i = 0; i < d.length; i += 4) {
      const g = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
      hist[g] += 1;
    }
    const lowTarget = n * 0.02;
    const highTarget = n * 0.98;
    let acc = 0, lo = 0, hi = 255;
    for (let v = 0; v < 256; v += 1) {
      acc += hist[v];
      if (acc >= lowTarget) { lo = v; break; }
    }
    acc = 0;
    for (let v = 0; v < 256; v += 1) {
      acc += hist[v];
      if (acc >= highTarget) { hi = v; break; }
    }
    if (hi - lo < 24) { hi = Math.min(255, lo + 24); }
    const lut = new Uint8Array(256);
    for (let v = 0; v < 256; v += 1) {
      const t = clamp((v - lo) / (hi - lo), 0, 1);
      lut[v] = Math.round(t * 255);
    }
    for (let i = 0; i < d.length; i += 4) {
      const g0 = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
      const g = lut[g0];
      d[i] = g; d[i + 1] = g; d[i + 2] = g; d[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  /**
   * Otsu 全局阈值二值化
   */
  function otsuBinarize(canvas) {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = img.data;
    const hist = new Uint32Array(256);
    const n = d.length / 4;
    for (let i = 0; i < d.length; i += 4) {
      const g = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
      hist[g] += 1;
    }
    let sum = 0;
    for (let v = 0; v < 256; v += 1) sum += v * hist[v];
    let sumB = 0, wB = 0, best = 0, threshold = 128;
    for (let v = 0; v < 256; v += 1) {
      wB += hist[v];
      if (wB === 0) continue;
      const wF = n - wB;
      if (wF === 0) break;
      sumB += v * hist[v];
      const mB = sumB / wB;
      const mF = (sum - sumB) / wF;
      const between = wB * wF * (mB - mF) * (mB - mF);
      if (between > best) { best = between; threshold = v; }
    }
    for (let i = 0; i < d.length; i += 4) {
      const g = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
      const val = g > threshold ? 255 : 0;
      d[i] = val; d[i + 1] = val; d[i + 2] = val; d[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  /**
   * 依次用 原图（补白边+小图放大）→ 对比度拉伸 → Otsu 二值化 尝试解码
   * 返回 jsQR 结果对象或 null
   */
  function decodeQR(sourceCanvas) {
    if (!sourceCanvas || sourceCanvas.width < 4 || sourceCanvas.height < 4) return null;

    const maxDim = Math.max(sourceCanvas.width, sourceCanvas.height);
    let scale = 1;
    if (maxDim < 260) scale = 3;
    else if (maxDim < 560) scale = 2;

    // 选区过大时略微缩小，避免 jsQR 在超大图上耗时太久
    if (maxDim > 2200) scale = 2200 / maxDim;

    const base = makeQrVariant(sourceCanvas, scale, 0.08);

    const attempts = [
      function () { return base; },
      function () { return contrastStretch(cloneCanvas(base)); },
      function () { return otsuBinarize(cloneCanvas(base)); }
    ];

    for (let i = 0; i < attempts.length; i += 1) {
      try {
        const res = runJsQR(attempts[i]());
        if (res && res.data) return res;
      } catch (err) {
        // 继续尝试下一种预处理
      }
    }
    return null;
  }

  /* ---------------- OCR ---------------- */

  function prepareOcrCanvas(canvas) {
    const maxDim = Math.max(canvas.width, canvas.height);
    let scale = 1;
    if (maxDim < 360) scale = 3;
    else if (maxDim < 1000) scale = 2;
    else if (maxDim > 2800) scale = 2800 / maxDim;

    if (scale === 1) return canvas;

    const c = createCanvas(canvas.width * scale, canvas.height * scale);
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(canvas, 0, 0, c.width, c.height);
    return c;
  }

  function cleanOcrText(text) {
    let t = String(text == null ? '' : text);
    t = t.replace(/\r\n?/g, '\n').replace(/\f/g, '\n');
    t = t.split('\n').map(function (line) {
      return line.replace(/^[ \t]+|[ \t]+$/g, '');
    }).join('\n');

    // Tesseract 的中文结果常在汉字、数字、标点间插入空格：循环收敛，整理成自然的文本
    let prev;
    let guard = 0;
    do {
      prev = t;
      // 相邻汉字之间的空格
      t = t.replace(/([\u3400-\u9fff])[ \t]+(?=[\u3400-\u9fff])/g, '$1');
      // 汉字与数字之间
      t = t.replace(/([\u3400-\u9fff])[ \t]+(?=\d)/g, '$1');
      t = t.replace(/(\d)[ \t]+(?=[\u3400-\u9fff])/g, '$1');
      // 全角标点两侧
      t = t.replace(/([\u3400-\u9fff])[ \t]+([，。；：！？、])/g, '$1$2');
      t = t.replace(/([，。；：！？、])[ \t]+(?=[\u3400-\u9fff])/g, '$1');
      // 半角冒号：保留冒号后的一个空格（项目入口: https://…）
      t = t.replace(/([\u3400-\u9fff])[ \t]+(:)[ \t]*/g, '$1: ');
      // 汉字之间的间隔点
      t = t.replace(/([\u3400-\u9fff])[ \t]+([.·])[ \t]+(?=[\u3400-\u9fff])/g, '$1$2');
      guard += 1;
    } while (t !== prev && guard < 8);

    t = t.replace(/[ \t]{2,}/g, ' ');
    t = t.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n');
    return t.trim();
  }

  /**
   * 创建 Tesseract worker，全部资源指向扩展内置文件
   */
  function createOcrWorker(langs, onProgress) {
    if (typeof Tesseract === 'undefined' || !Tesseract.createWorker) {
      return Promise.reject(new Error('OCR 引擎未加载'));
    }
    const list = Array.isArray(langs) ? langs : String(langs).split('+');
    return Tesseract.createWorker(list, 1, {
      workerPath: extUrl(WORKER_PATH),
      corePath: extUrl(CORE_PATH),
      langPath: extUrl(LANG_PATH),
      workerBlobURL: false,
      gzip: true,
      logger: function (m) {
        if (typeof onProgress === 'function') onProgress(m);
      },
      errorHandler: function (err) {
        // 仅用于调试，避免未处理异常静默丢失
        console.error('[qr-ocr] tesseract worker error:', err);
      }
    }).then(function (worker) {
      return worker.setParameters({ preserve_interword_spaces: '1' }).then(function () {
        return worker;
      });
    });
  }

  function recognizeText(worker, canvas) {
    const input = prepareOcrCanvas(canvas);
    return worker.recognize(input).then(function (res) {
      return cleanOcrText(res && res.data ? res.data.text : '');
    });
  }

  global.QRRecognizer = {
    dataUrlToCanvas: dataUrlToCanvas,
    cropScreenshot: cropScreenshot,
    decodeQR: decodeQR,
    prepareOcrCanvas: prepareOcrCanvas,
    cleanOcrText: cleanOcrText,
    createOcrWorker: createOcrWorker,
    recognizeText: recognizeText
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);

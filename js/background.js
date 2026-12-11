/* RubikLab Custom Background Manager */
(function () {
  'use strict';

  const DB_NAME = 'rubiklab-bg';
  const DB_VERSION = 1;
  const STORE_NAME = 'images';
  const SETTINGS_KEY = 'rubiklab.bg.settings';
  const MAX_DIMENSION = 2560;
  const JPEG_QUALITY = 0.88;
  const THUMB_DIMENSION = 360;

  const DEFAULT_SETTINGS = {
    activeId: null,
    overlayOpacity: 45,
    blurPx: 0,
    slideshowEnabled: false,
    slideshowSec: 15
  };

  let settings = loadSettings();
  let images = [];
  let isOpen = false;
  let slideshowTimer = null;
  let dragDepth = 0;
  let toastTimer = null;

  let bgLayer = null;
  let bgOverlay = null;
  let dropOverlay = null;
  let toastEl = null;
  let backdropEl = null;
  let drawerEl = null;
  let fileInputEl = null;
  let galleryEl = null;
  let galleryCountEl = null;
  let overlaySliderEl = null;
  let overlayValEl = null;
  let blurSliderEl = null;
  let blurValEl = null;
  let slideshowCheckEl = null;
  let slideshowSecEl = null;
  let slideshowHintEl = null;
  let btnBackground = null;

  function clamp(num, min, max, fallback) {
    const n = Number(num);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return Object.assign({}, DEFAULT_SETTINGS);
      const parsed = JSON.parse(raw);
      return {
        activeId: parsed && typeof parsed.activeId === 'string' ? parsed.activeId : null,
        overlayOpacity: clamp(parsed && parsed.overlayOpacity, 0, 80, DEFAULT_SETTINGS.overlayOpacity),
        blurPx: clamp(parsed && parsed.blurPx, 0, 20, DEFAULT_SETTINGS.blurPx),
        slideshowEnabled: Boolean(parsed && parsed.slideshowEnabled),
        slideshowSec: clamp(parsed && parsed.slideshowSec, 3, 300, DEFAULT_SETTINGS.slideshowSec)
      };
    } catch (e) {
      return Object.assign({}, DEFAULT_SETTINGS);
    }
  }

  function saveSettings() {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch (e) {
      // Ignore storage errors if private mode blocks localStorage
    }
  }

  function openDB() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error('IndexedDB không được hỗ trợ'));
        return;
      }
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Lỗi mở IndexedDB'));
    });
  }

  async function dbGetAll() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = Array.isArray(req.result) ? req.result : [];
        list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async function dbPut(record) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(record);
      req.onsuccess = () => resolve(record);
      req.onerror = () => reject(req.error);
    });
  }

  async function dbDelete(id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  function loadImageFromFile(file) {
    return new Promise((resolve, reject) => {
      const objectUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(objectUrl);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('Không thể đọc ảnh'));
      };
      img.src = objectUrl;
    });
  }

  function renderScaledDataUrl(img, maxDim, quality) {
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!w || !h) throw new Error('Kích thước ảnh không hợp lệ');
    const scale = Math.min(1, maxDim / Math.max(w, h));
    const tw = Math.max(1, Math.round(w * scale));
    const th = Math.max(1, Math.round(h * scale));
    const canvas = document.createElement('canvas');
    canvas.width = tw;
    canvas.height = th;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#070a12';
    ctx.fillRect(0, 0, tw, th);
    ctx.drawImage(img, 0, 0, tw, th);
    return {
      dataUrl: canvas.toDataURL('image/jpeg', quality),
      width: tw,
      height: th
    };
  }

  async function processImageFile(file) {
    const img = await loadImageFromFile(file);
    const main = renderScaledDataUrl(img, MAX_DIMENSION, JPEG_QUALITY);
    const thumb = renderScaledDataUrl(img, THUMB_DIMENSION, 0.76);
    const id = 'bg-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
    return {
      id,
      name: file.name || 'Hình nền',
      dataUrl: main.dataUrl,
      thumbUrl: thumb.dataUrl,
      width: main.width,
      height: main.height,
      createdAt: Date.now()
    };
  }

  function isImageFile(file) {
    if (!file) return false;
    if (file.type && file.type.startsWith('image/')) return true;
    return /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(file.name || '');
  }

  function showToast(msg, isError) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.toggle('error', Boolean(isError));
    toastEl.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('show');
    }, 2800);
  }

  function applyBackgroundVisuals() {
    if (!bgLayer || !bgOverlay) return;
    const active = settings.activeId
      ? images.find((item) => item.id === settings.activeId)
      : null;

    if (active && active.dataUrl) {
      document.body.classList.add('has-custom-bg');
      bgLayer.style.backgroundImage = `url("${active.dataUrl}")`;
      bgLayer.style.filter = settings.blurPx > 0 ? `blur(${settings.blurPx}px)` : 'none';
      const alpha = (settings.overlayOpacity / 100).toFixed(2);
      bgOverlay.style.backgroundColor = `rgba(7, 10, 18, ${alpha})`;
      if (btnBackground) btnBackground.classList.add('has-bg');
    } else {
      document.body.classList.remove('has-custom-bg');
      bgLayer.style.backgroundImage = '';
      bgLayer.style.filter = 'none';
      if (btnBackground) btnBackground.classList.remove('has-bg');
    }
  }

  function syncControlsUI() {
    if (overlaySliderEl) overlaySliderEl.value = String(settings.overlayOpacity);
    if (overlayValEl) overlayValEl.textContent = `${settings.overlayOpacity}%`;
    if (blurSliderEl) blurSliderEl.value = String(settings.blurPx);
    if (blurValEl) blurValEl.textContent = `${settings.blurPx}px`;
    if (slideshowSecEl) slideshowSecEl.value = String(settings.slideshowSec);

    const canSlide = images.length >= 2;
    if (slideshowCheckEl) {
      slideshowCheckEl.disabled = !canSlide;
      slideshowCheckEl.checked = Boolean(settings.slideshowEnabled && canSlide);
    }
    if (slideshowHintEl) {
      slideshowHintEl.style.display = canSlide ? 'none' : 'block';
    }
  }

  function renderGallery() {
    if (!galleryEl) return;
    if (galleryCountEl) galleryCountEl.textContent = String(images.length);
    galleryEl.innerHTML = '';

    if (images.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'bg-gallery-empty';
      empty.textContent = 'Chưa có ảnh nào. Hãy thêm ảnh từ máy, kéo thả vào trang hoặc nhấn Ctrl+V.';
      galleryEl.appendChild(empty);
      return;
    }

    images.forEach((item) => {
      const card = document.createElement('div');
      card.className = 'bg-thumb-card' + (item.id === settings.activeId ? ' active' : '');
      card.title = item.name || 'Chọn làm hình nền';
      card.dataset.bgId = item.id;

      const img = document.createElement('img');
      img.className = 'bg-thumb-img';
      img.src = item.thumbUrl || item.dataUrl;
      img.alt = item.name || 'Hình nền';
      img.loading = 'lazy';
      card.appendChild(img);

      if (item.id === settings.activeId) {
        const badge = document.createElement('span');
        badge.className = 'bg-thumb-badge';
        badge.textContent = '✓ Đang dùng';
        card.appendChild(badge);
      }

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'bg-thumb-del';
      delBtn.title = 'Xóa ảnh này';
      delBtn.setAttribute('aria-label', 'Xóa ảnh');
      delBtn.textContent = '×';
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        deleteImage(item.id);
      });
      card.appendChild(delBtn);

      card.addEventListener('click', () => {
        applyImage(item.id);
      });

      galleryEl.appendChild(card);
    });
  }

  function restartSlideshow() {
    if (slideshowTimer) {
      clearInterval(slideshowTimer);
      slideshowTimer = null;
    }
    if (!settings.slideshowEnabled || images.length < 2) return;
    const intervalMs = Math.max(3, settings.slideshowSec) * 1000;
    slideshowTimer = setInterval(() => {
      if (images.length < 2) return;
      const curIdx = images.findIndex((x) => x.id === settings.activeId);
      const nextIdx = curIdx >= 0 ? (curIdx + 1) % images.length : 0;
      applyImage(images[nextIdx].id, true);
    }, intervalMs);
  }

  function applyImage(id, silent) {
    const found = images.find((x) => x.id === id);
    if (!found) return false;
    settings.activeId = found.id;
    saveSettings();
    applyBackgroundVisuals();
    renderGallery();
    if (!silent) {
      showToast('Đã đặt hình nền mới.');
    }
    return true;
  }

  function clearBackground() {
    settings.activeId = null;
    saveSettings();
    applyBackgroundVisuals();
    renderGallery();
    showToast('Đã khôi phục nền mặc định.');
  }

  async function deleteImage(id) {
    try {
      await dbDelete(id);
      images = images.filter((x) => x.id !== id);
      if (settings.activeId === id) {
        settings.activeId = null;
        saveSettings();
      }
      if (images.length < 2 && settings.slideshowEnabled) {
        settings.slideshowEnabled = false;
        saveSettings();
      }
      applyBackgroundVisuals();
      syncControlsUI();
      renderGallery();
      restartSlideshow();
      showToast('Đã xóa ảnh khỏi thư viện.');
    } catch (err) {
      showToast('Không thể xóa ảnh.', true);
    }
  }

  async function addFiles(fileList) {
    const valid = Array.from(fileList || []).filter(isImageFile);
    if (valid.length === 0) {
      showToast('Vui lòng chọn tệp hình ảnh hợp lệ.', true);
      return [];
    }

    const added = [];
    for (const file of valid) {
      try {
        const record = await processImageFile(file);
        await dbPut(record);
        images.unshift(record);
        added.push(record);
      } catch (err) {
        showToast(`Không thể xử lý ảnh "${file.name || ''}".`, true);
      }
    }

    if (added.length > 0) {
      const latest = added[added.length - 1];
      settings.activeId = latest.id;
      saveSettings();
      applyBackgroundVisuals();
      syncControlsUI();
      renderGallery();
      restartSlideshow();
      showToast(added.length === 1
        ? 'Đã thêm và áp dụng hình nền mới.'
        : `Đã thêm ${added.length} ảnh và áp dụng hình nền mới.`);
    }
    return added;
  }

  function openPanel() {
    isOpen = true;
    if (backdropEl) backdropEl.classList.add('open');
    if (drawerEl) drawerEl.classList.add('open');
  }

  function closePanel() {
    isOpen = false;
    if (backdropEl) backdropEl.classList.remove('open');
    if (drawerEl) drawerEl.classList.remove('open');
  }

  function togglePanel() {
    if (isOpen) closePanel();
    else openPanel();
  }

  function buildDOM() {
    // 1. Background layers as first children of body
    bgLayer = document.getElementById('rubikBgLayer');
    if (!bgLayer) {
      bgLayer = document.createElement('div');
      bgLayer.id = 'rubikBgLayer';
      bgLayer.setAttribute('aria-hidden', 'true');
      document.body.insertBefore(bgLayer, document.body.firstChild);
    }

    bgOverlay = document.getElementById('rubikBgOverlay');
    if (!bgOverlay) {
      bgOverlay = document.createElement('div');
      bgOverlay.id = 'rubikBgOverlay';
      bgOverlay.setAttribute('aria-hidden', 'true');
      document.body.insertBefore(bgOverlay, bgLayer.nextSibling);
    }

    // 2. Drop overlay
    dropOverlay = document.getElementById('rubikBgDropOverlay');
    if (!dropOverlay) {
      dropOverlay = document.createElement('div');
      dropOverlay.id = 'rubikBgDropOverlay';
      dropOverlay.innerHTML =
        '<div class="bg-drop-box">' +
          '<div class="bg-drop-icon">🖼️</div>' +
          '<div class="bg-drop-text">Thả ảnh vào đây để đặt làm hình nền</div>' +
        '</div>';
      document.body.appendChild(dropOverlay);
    }

    // 3. Toast
    toastEl = document.createElement('div');
    toastEl.className = 'bg-toast';
    toastEl.setAttribute('role', 'status');
    document.body.appendChild(toastEl);

    // 4. Drawer inside #bgPanelMount
    const mount = document.getElementById('bgPanelMount');
    if (!mount) return;
    mount.innerHTML = '';

    backdropEl = document.createElement('div');
    backdropEl.className = 'bg-backdrop';
    backdropEl.addEventListener('click', closePanel);

    drawerEl = document.createElement('aside');
    drawerEl.className = 'bg-drawer';
    drawerEl.setAttribute('aria-label', 'Quản lý hình nền');
    drawerEl.innerHTML = `
      <div class="bg-drawer-header">
        <div class="bg-drawer-title">🖼️ Hình nền tùy chỉnh</div>
        <button type="button" class="bg-close-btn" id="btnBgClose" title="Đóng">✕</button>
      </div>
      <div class="bg-drawer-body">
        <div class="bg-section">
          <div class="bg-section-title">Thêm & Chọn nguồn ảnh</div>
          <div class="bg-upload-actions">
            <input type="file" id="bgFileInput" class="bg-file-input-hidden" accept="image/*" multiple />
            <button type="button" id="btnBgUpload" class="btn-primary">📁 Thêm ảnh từ máy</button>
            <button type="button" id="btnBgDefault">↺ Mặc định</button>
          </div>
          <p class="bg-hint">Mẹo: Kéo thả ảnh vào bất kỳ đâu trên trang hoặc nhấn <strong>Ctrl+V</strong> để dán ảnh từ clipboard.</p>
        </div>

        <div class="bg-section">
          <div class="bg-section-title">Hiệu ứng hiển thị</div>
          <div class="bg-slider-row">
            <div class="bg-slider-head">
              <label for="bgOverlaySlider">Độ tối lớp phủ</label>
              <span class="bg-slider-val" id="bgOverlayVal">45%</span>
            </div>
            <input type="range" id="bgOverlaySlider" class="bg-range" min="0" max="80" step="1" value="45" />
          </div>
          <div class="bg-slider-row">
            <div class="bg-slider-head">
              <label for="bgBlurSlider">Độ mờ nền</label>
              <span class="bg-slider-val" id="bgBlurVal">0px</span>
            </div>
            <input type="range" id="bgBlurSlider" class="bg-range" min="0" max="20" step="1" value="0" />
          </div>
        </div>

        <div class="bg-section">
          <div class="bg-section-title">Trình chiếu tự động</div>
          <div class="bg-slideshow-row">
            <label class="bg-toggle-label">
              <input type="checkbox" id="bgSlideshowCheck" />
              <span>Tự động đổi ảnh mỗi</span>
            </label>
            <span class="bg-sec-wrap">
              <input type="number" id="bgSlideshowSec" class="bg-sec-input" min="3" max="300" value="15" />
              <span>giây</span>
            </span>
          </div>
          <p class="bg-hint" id="bgSlideshowHint">Thêm ít nhất 2 ảnh để bật trình chiếu tự động.</p>
        </div>

        <div class="bg-section">
          <div class="bg-section-title">Thư viện ảnh (<span id="bgGalleryCount">0</span>)</div>
          <div id="bgGalleryGrid" class="bg-gallery-grid"></div>
        </div>
      </div>
    `;

    mount.appendChild(backdropEl);
    mount.appendChild(drawerEl);

    fileInputEl = drawerEl.querySelector('#bgFileInput');
    galleryEl = drawerEl.querySelector('#bgGalleryGrid');
    galleryCountEl = drawerEl.querySelector('#bgGalleryCount');
    overlaySliderEl = drawerEl.querySelector('#bgOverlaySlider');
    overlayValEl = drawerEl.querySelector('#bgOverlayVal');
    blurSliderEl = drawerEl.querySelector('#bgBlurSlider');
    blurValEl = drawerEl.querySelector('#bgBlurVal');
    slideshowCheckEl = drawerEl.querySelector('#bgSlideshowCheck');
    slideshowSecEl = drawerEl.querySelector('#bgSlideshowSec');
    slideshowHintEl = drawerEl.querySelector('#bgSlideshowHint');

    drawerEl.querySelector('#btnBgClose').addEventListener('click', closePanel);
    drawerEl.querySelector('#btnBgUpload').addEventListener('click', () => {
      if (fileInputEl) fileInputEl.click();
    });
    drawerEl.querySelector('#btnBgDefault').addEventListener('click', clearBackground);

    fileInputEl.addEventListener('change', (e) => {
      if (e.target.files && e.target.files.length > 0) {
        addFiles(e.target.files);
        e.target.value = '';
      }
    });

    overlaySliderEl.addEventListener('input', (e) => {
      settings.overlayOpacity = clamp(e.target.value, 0, 80, 45);
      if (overlayValEl) overlayValEl.textContent = `${settings.overlayOpacity}%`;
      applyBackgroundVisuals();
      saveSettings();
    });

    blurSliderEl.addEventListener('input', (e) => {
      settings.blurPx = clamp(e.target.value, 0, 20, 0);
      if (blurValEl) blurValEl.textContent = `${settings.blurPx}px`;
      applyBackgroundVisuals();
      saveSettings();
    });

    slideshowCheckEl.addEventListener('change', (e) => {
      settings.slideshowEnabled = Boolean(e.target.checked);
      saveSettings();
      restartSlideshow();
    });

    slideshowSecEl.addEventListener('change', (e) => {
      settings.slideshowSec = clamp(e.target.value, 3, 300, 15);
      e.target.value = String(settings.slideshowSec);
      saveSettings();
      restartSlideshow();
    });
  }

  function hasFilesTransfer(e) {
    const dt = e && e.dataTransfer;
    if (!dt || !dt.types) return false;
    return Array.from(dt.types).includes('Files');
  }

  function bindGlobalEvents() {
    btnBackground = document.getElementById('btnBackground');
    if (btnBackground) {
      btnBackground.addEventListener('click', togglePanel);
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isOpen) {
        e.stopPropagation();
        closePanel();
      }
    });

    // Drag & Drop anywhere on page
    window.addEventListener('dragenter', (e) => {
      if (!hasFilesTransfer(e)) return;
      e.preventDefault();
      dragDepth += 1;
      if (dropOverlay) dropOverlay.classList.add('visible');
    });

    window.addEventListener('dragover', (e) => {
      if (!hasFilesTransfer(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    });

    window.addEventListener('dragleave', (e) => {
      if (!hasFilesTransfer(e)) return;
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0 && dropOverlay) {
        dropOverlay.classList.remove('visible');
      }
    });

    window.addEventListener('drop', (e) => {
      if (!hasFilesTransfer(e)) return;
      e.preventDefault();
      dragDepth = 0;
      if (dropOverlay) dropOverlay.classList.remove('visible');
      const files = e.dataTransfer && e.dataTransfer.files;
      if (files && files.length > 0) {
        addFiles(files);
      }
    });

    // Clipboard Paste (Ctrl+V)
    document.addEventListener('paste', (e) => {
      const active = document.activeElement;
      const tag = active ? active.tagName : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (active && active.isContentEditable)) {
        return;
      }

      const cd = e.clipboardData;
      if (!cd) return;

      const pastedFiles = [];
      if (cd.items) {
        for (const item of Array.from(cd.items)) {
          if (item.kind === 'file' && item.type && item.type.startsWith('image/')) {
            const f = item.getAsFile();
            if (f) pastedFiles.push(f);
          }
        }
      }
      if (pastedFiles.length === 0 && cd.files && cd.files.length > 0) {
        for (const f of Array.from(cd.files)) {
          if (isImageFile(f)) pastedFiles.push(f);
        }
      }

      if (pastedFiles.length > 0) {
        e.preventDefault();
        addFiles(pastedFiles);
      }
    });
  }

  async function init() {
    buildDOM();
    bindGlobalEvents();
    syncControlsUI();

    try {
      images = await dbGetAll();
    } catch (err) {
      images = [];
    }

    if (settings.activeId && !images.some((x) => x.id === settings.activeId)) {
      settings.activeId = null;
      saveSettings();
    }

    applyBackgroundVisuals();
    syncControlsUI();
    renderGallery();
    restartSlideshow();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.RubikBackground = {
    open: openPanel,
    close: closePanel,
    toggle: togglePanel,
    addFiles,
    applyImage: (id) => applyImage(id, false),
    clearBackground,
    getSettings: () => Object.assign({}, settings)
  };
})();

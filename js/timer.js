/* RubikLab csTimer-style Timer & Session Stats */
(function () {
  'use strict';

  var STORAGE_SESSIONS_KEY = 'rubiklab.timer.sessions';
  var STORAGE_PREFS_KEY = 'rubiklab.timer.prefs';
  var HOLD_THRESHOLD_MS = 300;
  var MAX_HISTORY = 100;

  var FALLBACK_PUZZLES = [
    { id: '2x2', name: '2x2x2' },
    { id: '3x3', name: '3x3x3' },
    { id: '4x4', name: '4x4x4' },
    { id: '5x5', name: '5x5x5' },
    { id: '6x6', name: '6x6x6' },
    { id: '7x7', name: '7x7x7' },
    { id: 'mirror2', name: 'Mirror 2x2' },
    { id: 'mirror', name: 'Mirror 3x3' },
    { id: 'pyraminx', name: 'Pyraminx' },
    { id: 'skewb', name: 'Skewb' },
    { id: 'megaminx', name: 'Megaminx' },
    { id: 'sq1', name: 'Square-1' },
    { id: 'clock', name: 'Clock' }
  ];

  var state = 'idle'; // 'idle' | 'inspecting' | 'holding' | 'ready' | 'running'
  var preHoldState = 'idle'; // 'idle' | 'inspecting'
  var holdTimerId = null;
  var rafId = null;
  var inspRafId = null;
  var runStartTime = 0;
  var inspStartTime = 0;
  var inspAlert8Fired = false;
  var inspAlert12Fired = false;
  var activeInspectionPenalty = 0; // 0 | 2000 | 'DNF'

  var armingInspectionKey = false;
  var armingInspectionPointerId = null;
  var activePointerId = null;
  var stopGuardKey = null;
  var ignoreNextPointerUp = false;

  var sessions = {};
  var prefs = {
    puzzleId: '3x3',
    typeByPuzzle: {},
    inspectionEnabled: false,
    soundEnabled: true
  };

  var currentScramble = '';
  var scrambleHistoryByPuzzle = {};
  var modalSolveIndex = null;
  var toastTimer = null;
  var audioCtx = null;

  var els = {};

  function getPuzzlesList() {
    if (window.RubikScramble && Array.isArray(window.RubikScramble.puzzles) && window.RubikScramble.puzzles.length) {
      return window.RubikScramble.puzzles;
    }
    return FALLBACK_PUZZLES;
  }

  function getTypesList(puzzleId) {
    if (window.RubikScramble && typeof window.RubikScramble.types === 'function') {
      try {
        var list = window.RubikScramble.types(puzzleId);
        if (Array.isArray(list) && list.length) return list;
      } catch (e) {}
    }
    return [{ id: 'wca', name: 'Mặc định (WCA)' }];
  }

  function loadState() {
    try {
      var rawSessions = localStorage.getItem(STORAGE_SESSIONS_KEY);
      if (rawSessions) {
        var parsed = JSON.parse(rawSessions);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          sessions = parsed;
        }
      }
    } catch (e) {
      sessions = {};
    }

    try {
      var rawPrefs = localStorage.getItem(STORAGE_PREFS_KEY);
      if (rawPrefs) {
        var parsedPrefs = JSON.parse(rawPrefs);
        if (parsedPrefs && typeof parsedPrefs === 'object') {
          if (typeof parsedPrefs.puzzleId === 'string') prefs.puzzleId = parsedPrefs.puzzleId;
          if (parsedPrefs.typeByPuzzle && typeof parsedPrefs.typeByPuzzle === 'object') {
            prefs.typeByPuzzle = parsedPrefs.typeByPuzzle;
          }
          prefs.inspectionEnabled = !!parsedPrefs.inspectionEnabled;
          prefs.soundEnabled = parsedPrefs.soundEnabled !== false;
        }
      }
    } catch (e) {}

    var puzzles = getPuzzlesList();
    if (!puzzles.some(function (p) { return p.id === prefs.puzzleId; })) {
      prefs.puzzleId = puzzles[0] ? puzzles[0].id : '3x3';
    }
  }

  function saveSessions() {
    try {
      localStorage.setItem(STORAGE_SESSIONS_KEY, JSON.stringify(sessions));
    } catch (e) {}
  }

  function savePrefs() {
    try {
      localStorage.setItem(STORAGE_PREFS_KEY, JSON.stringify(prefs));
    } catch (e) {}
  }

  function getSessionSolves(puzzleId) {
    var pid = puzzleId || prefs.puzzleId;
    if (!Array.isArray(sessions[pid])) sessions[pid] = [];
    return sessions[pid];
  }

  function getEffectiveMs(solve) {
    if (!solve || solve.penalty === 'DNF') return Infinity;
    var extra = solve.penalty === 2000 ? 2000 : 0;
    return solve.time_ms + extra;
  }

  function formatMs(ms, roundCentis) {
    if (ms === Infinity || ms === 'DNF') return 'DNF';
    if (ms === null || ms === undefined || isNaN(ms)) return '—';
    var clamped = Math.max(0, ms);
    var totalCs = roundCentis ? Math.round(clamped / 10) : Math.floor(clamped / 10);
    if (totalCs >= 6000) {
      var mins = Math.floor(totalCs / 6000);
      var rem = totalCs % 6000;
      var secs = Math.floor(rem / 100);
      var cs = rem % 100;
      return mins + ':' + (secs < 10 ? '0' : '') + secs + '.' + (cs < 10 ? '0' : '') + cs;
    }
    var s = Math.floor(totalCs / 100);
    var c = totalCs % 100;
    return s + '.' + (c < 10 ? '0' : '') + c;
  }

  function formatSolveDisplay(solve) {
    if (!solve) return '—';
    if (solve.penalty === 'DNF') return 'DNF';
    var base = formatMs(getEffectiveMs(solve), false);
    return solve.penalty === 2000 ? base + '+' : base;
  }

  function formatDateVi(iso) {
    if (!iso) return '—';
    try {
      var d = new Date(iso);
      return d.toLocaleString('vi-VN', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });
    } catch (e) {
      return String(iso);
    }
  }

  function computeWindowMo3(slice) {
    for (var i = 0; i < slice.length; i++) {
      if (slice[i].penalty === 'DNF') return Infinity;
    }
    var sum = 0;
    for (var j = 0; j < slice.length; j++) {
      sum += getEffectiveMs(slice[j]);
    }
    return sum / slice.length;
  }

  function computeWindowAo(slice) {
    var n = slice.length;
    var trim = Math.ceil(n * 0.05);
    var vals = [];
    var dnfCount = 0;
    for (var i = 0; i < n; i++) {
      var v = getEffectiveMs(slice[i]);
      if (v === Infinity) dnfCount++;
      vals.push(v);
    }
    if (dnfCount > trim) return Infinity;
    vals.sort(function (a, b) { return a - b; });
    var sum = 0;
    var count = n - trim * 2;
    for (var j = trim; j < n - trim; j++) {
      sum += vals[j];
    }
    return sum / count;
  }

  function computeRollingStat(solves, size, isMo3) {
    if (solves.length < size) {
      return { current: null, best: null };
    }
    var fn = isMo3 ? computeWindowMo3 : computeWindowAo;
    var best = Infinity;
    var hasNumeric = false;
    var latest = null;
    for (var i = 0; i <= solves.length - size; i++) {
      var val = fn(solves.slice(i, i + size));
      if (val !== Infinity) {
        hasNumeric = true;
        if (val < best) best = val;
      }
      if (i === solves.length - size) {
        latest = val;
      }
    }
    return {
      current: latest,
      best: hasNumeric ? best : Infinity
    };
  }

  function computeAllStats(solves) {
    var total = solves.length;
    var validSolves = [];
    var bestSingle = Infinity;
    var worstValid = -1;
    var hasDnf = false;
    var validSum = 0;

    for (var i = 0; i < total; i++) {
      var eff = getEffectiveMs(solves[i]);
      if (eff === Infinity) {
        hasDnf = true;
      } else {
        validSolves.push(eff);
        validSum += eff;
        if (eff < bestSingle) bestSingle = eff;
        if (eff > worstValid) worstValid = eff;
      }
    }

    var validCount = validSolves.length;
    var bestOut = total === 0 ? null : (validCount > 0 ? bestSingle : Infinity);
    var worstOut = total === 0 ? null : (hasDnf ? Infinity : worstValid);
    var meanOut = validCount > 0 ? (validSum / validCount) : (total > 0 ? Infinity : null);

    return {
      valid: validCount,
      total: total,
      best: bestOut,
      worst: worstOut,
      mean: meanOut,
      mo3: computeRollingStat(solves, 3, true),
      ao5: computeRollingStat(solves, 5, false),
      ao12: computeRollingStat(solves, 12, false),
      ao50: computeRollingStat(solves, 50, false),
      ao100: computeRollingStat(solves, 100, false)
    };
  }

  function showToast(msg) {
    if (!els.toast) return;
    els.toast.textContent = msg;
    els.toast.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      els.toast.classList.remove('show');
    }, 2200);
  }

  function playBeep(freq, durationMs, delayMs) {
    if (!prefs.soundEnabled) return;
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      var startAt = audioCtx.currentTime + (delayMs || 0) / 1000;
      var osc = audioCtx.createOscillator();
      var gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startAt);
      gain.gain.setValueAtTime(0.001, startAt);
      gain.gain.exponentialRampToValueAtTime(0.14, startAt + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, startAt + durationMs / 1000);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(startAt);
      osc.stop(startAt + durationMs / 1000 + 0.02);
    } catch (e) {}
  }

  function buildUI() {
    var root = document.getElementById('view-timer');
    if (!root) return;
    root.classList.add('timer-app');
    root.innerHTML = '' +
      '<div class="timer-card timer-topbar">' +
        '<div class="timer-selectors">' +
          '<label class="timer-field">Loại Rubik' +
            '<select id="timerPuzzleSelect" class="timer-select"></select>' +
          '</label>' +
          '<label class="timer-field">Kiểu Scramble' +
            '<select id="timerTypeSelect" class="timer-select"></select>' +
          '</label>' +
        '</div>' +
        '<div class="timer-toolbar-actions">' +
          '<button type="button" id="timerBtnPrevScramble" title="Quay lại scramble trước">◀ Scramble trước</button>' +
          '<button type="button" id="timerBtnNewScramble" class="btn-primary">🔀 Scramble mới</button>' +
          '<button type="button" id="timerBtnCopyScramble">📋 Sao chép</button>' +
          '<label class="timer-toggle-pill" id="timerInspectionToggleWrap" title="Bật/tắt đếm ngược kiểm tra WCA 15 giây">' +
            '<input type="checkbox" id="timerInspectionToggle" />' +
            '<span>Kiểm tra 15s (WCA)</span>' +
          '</label>' +
          '<label class="timer-toggle-pill" id="timerSoundToggleWrap" title="Âm báo tại mốc 8s và 12s">' +
            '<input type="checkbox" id="timerSoundToggle" />' +
            '<span>🔔 Âm báo</span>' +
          '</label>' +
        '</div>' +
      '</div>' +

      '<div class="timer-card timer-scramble-banner">' +
        '<div class="timer-scramble-meta" id="timerScrambleMeta">Scramble</div>' +
        '<div class="timer-scramble-text" id="timerScrambleText">Đang tạo scramble...</div>' +
      '</div>' +

      '<div class="timer-workspace">' +
        '<div class="timer-main-col">' +
          '<div class="timer-card timer-stage" id="timerStage">' +
            '<div class="timer-status-line" id="timerStatusLine">Giữ Space hoặc chạm giữ 0.3s để bắt đầu</div>' +
            '<div class="timer-digits" id="timerDigits">0.00</div>' +
            '<div class="timer-quick-actions" id="timerQuickActions">' +
              '<button type="button" class="timer-quick-btn" id="timerQuickPlus2" disabled>+2</button>' +
              '<button type="button" class="timer-quick-btn" id="timerQuickDnf" disabled>DNF</button>' +
              '<button type="button" class="timer-quick-btn btn-del" id="timerQuickDelete" disabled>Xóa</button>' +
            '</div>' +
            '<div class="timer-hint" id="timerHint">Khi đang chạy: nhấn phím bất kỳ để dừng • Esc để hủy lượt</div>' +
            '<div class="timer-net-card" id="timerNetCard">' +
              '<div class="timer-net-title">' +
                '<span>Sơ đồ Scramble</span>' +
                '<span id="timerNetPuzzleLabel">3x3x3</span>' +
              '</div>' +
              '<div class="timer-net-mount" id="timerNetMount"></div>' +
            '</div>' +
          '</div>' +
        '</div>' +

        '<aside class="timer-card timer-sidebar">' +
          '<div class="timer-section-head">' +
            '<span class="timer-section-title">Thống kê phiên (<span id="timerSessionName">3x3x3</span>)</span>' +
            '<div class="timer-session-actions">' +
              '<button type="button" id="timerBtnExport">📤 Xuất JSON</button>' +
              '<button type="button" id="timerBtnImport">📥 Nhập JSON</button>' +
              '<button type="button" id="timerBtnClearSession" class="btn-warning">🗑️ Xóa phiên</button>' +
              '<input type="file" id="timerImportInput" accept=".json,application/json" style="display:none" />' +
            '</div>' +
          '</div>' +

          '<div class="timer-stats-grid" id="timerStatsGrid"></div>' +

          '<div class="timer-chart-wrap">' +
            '<canvas id="timerChartCanvas"></canvas>' +
          '</div>' +

          '<div class="timer-section-head">' +
            '<span class="timer-section-title">Lịch sử thời gian</span>' +
            '<span style="font-size:0.74rem;color:var(--muted);" id="timerSolveCountBadge">0 lần</span>' +
          '</div>' +

          '<div class="timer-list-wrap" id="timerSolveList"></div>' +
        '</aside>' +
      '</div>' +

      '<div class="timer-modal-backdrop" id="timerDetailModal" role="dialog" aria-modal="true" aria-labelledby="timerModalTitle">' +
        '<div class="timer-modal">' +
          '<div class="timer-modal-head">' +
            '<h3 id="timerModalTitle">Chi tiết lần giải</h3>' +
            '<button type="button" id="timerModalClose">✕</button>' +
          '</div>' +
          '<div class="timer-modal-time" id="timerModalTime">0.00</div>' +
          '<div class="timer-modal-meta" id="timerModalMeta"></div>' +
          '<div class="timer-modal-scramble" id="timerModalScramble"></div>' +
          '<div class="timer-modal-actions">' +
            '<div class="btn-group">' +
              '<button type="button" id="timerModalPlus2">+2</button>' +
              '<button type="button" id="timerModalDnf">DNF</button>' +
              '<button type="button" id="timerModalDelete" class="btn-warning">Xóa lần này</button>' +
            '</div>' +
            '<button type="button" id="timerModalCopy">📋 Chép Scramble</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="timer-toast" id="timerToast"></div>';

    els = {
      root: root,
      puzzleSelect: document.getElementById('timerPuzzleSelect'),
      typeSelect: document.getElementById('timerTypeSelect'),
      btnPrevScramble: document.getElementById('timerBtnPrevScramble'),
      btnNewScramble: document.getElementById('timerBtnNewScramble'),
      btnCopyScramble: document.getElementById('timerBtnCopyScramble'),
      inspectionToggle: document.getElementById('timerInspectionToggle'),
      inspectionToggleWrap: document.getElementById('timerInspectionToggleWrap'),
      soundToggle: document.getElementById('timerSoundToggle'),
      soundToggleWrap: document.getElementById('timerSoundToggleWrap'),
      scrambleMeta: document.getElementById('timerScrambleMeta'),
      scrambleText: document.getElementById('timerScrambleText'),
      stage: document.getElementById('timerStage'),
      statusLine: document.getElementById('timerStatusLine'),
      digits: document.getElementById('timerDigits'),
      quickPlus2: document.getElementById('timerQuickPlus2'),
      quickDnf: document.getElementById('timerQuickDnf'),
      quickDelete: document.getElementById('timerQuickDelete'),
      hint: document.getElementById('timerHint'),
      netCard: document.getElementById('timerNetCard'),
      netPuzzleLabel: document.getElementById('timerNetPuzzleLabel'),
      netMount: document.getElementById('timerNetMount'),
      sessionName: document.getElementById('timerSessionName'),
      btnExport: document.getElementById('timerBtnExport'),
      btnImport: document.getElementById('timerBtnImport'),
      btnClearSession: document.getElementById('timerBtnClearSession'),
      importInput: document.getElementById('timerImportInput'),
      statsGrid: document.getElementById('timerStatsGrid'),
      chartCanvas: document.getElementById('timerChartCanvas'),
      solveCountBadge: document.getElementById('timerSolveCountBadge'),
      solveList: document.getElementById('timerSolveList'),
      modalBackdrop: document.getElementById('timerDetailModal'),
      modalTitle: document.getElementById('timerModalTitle'),
      modalTime: document.getElementById('timerModalTime'),
      modalMeta: document.getElementById('timerModalMeta'),
      modalScramble: document.getElementById('timerModalScramble'),
      modalClose: document.getElementById('timerModalClose'),
      modalPlus2: document.getElementById('timerModalPlus2'),
      modalDnf: document.getElementById('timerModalDnf'),
      modalDelete: document.getElementById('timerModalDelete'),
      modalCopy: document.getElementById('timerModalCopy'),
      toast: document.getElementById('timerToast')
    };
  }

  function populatePuzzleSelect() {
    var puzzles = getPuzzlesList();
    els.puzzleSelect.innerHTML = '';
    puzzles.forEach(function (p) {
      var opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = p.name;
      els.puzzleSelect.appendChild(opt);
    });
    els.puzzleSelect.value = prefs.puzzleId;
  }

  function populateTypeSelect() {
    var types = getTypesList(prefs.puzzleId);
    els.typeSelect.innerHTML = '';
    types.forEach(function (t) {
      var opt = document.createElement('option');
      opt.value = t.id;
      opt.textContent = t.name;
      els.typeSelect.appendChild(opt);
    });
    var savedType = prefs.typeByPuzzle[prefs.puzzleId];
    if (!savedType || !types.some(function (t) { return t.id === savedType; })) {
      savedType = types[0] ? types[0].id : 'wca';
      prefs.typeByPuzzle[prefs.puzzleId] = savedType;
    }
    els.typeSelect.value = savedType;
  }

  function getCurrentPuzzleName() {
    var puzzles = getPuzzlesList();
    for (var i = 0; i < puzzles.length; i++) {
      if (puzzles[i].id === prefs.puzzleId) return puzzles[i].name;
    }
    return prefs.puzzleId;
  }

  function getHistoryStack(puzzleId) {
    if (!scrambleHistoryByPuzzle[puzzleId]) scrambleHistoryByPuzzle[puzzleId] = [];
    return scrambleHistoryByPuzzle[puzzleId];
  }

  function renderScrambleAndNet() {
    var puzzleName = getCurrentPuzzleName();
    var types = getTypesList(prefs.puzzleId);
    var typeObj = types.find(function (t) { return t.id === els.typeSelect.value; });
    els.scrambleMeta.textContent = puzzleName + (typeObj ? ' • ' + typeObj.name : '');
    els.netPuzzleLabel.textContent = puzzleName;
    els.sessionName.textContent = puzzleName;

    els.scrambleText.className = 'timer-scramble-text';
    if (!window.RubikScramble || typeof window.RubikScramble.generate !== 'function') {
      els.scrambleText.textContent = currentScramble || 'Không có bộ tạo scramble (window.RubikScramble chưa sẵn sàng).';
    } else {
      els.scrambleText.textContent = currentScramble || '—';
      if (prefs.puzzleId === 'megaminx' || (currentScramble && currentScramble.indexOf('\n') !== -1)) {
        els.scrambleText.classList.add('megaminx');
      } else if (currentScramble && currentScramble.length > 95) {
        els.scrambleText.classList.add('compact');
      }
    }

    var stack = getHistoryStack(prefs.puzzleId);
    els.btnPrevScramble.disabled = stack.length === 0;

    renderNetPreview();
  }

  function renderNetPreview() {
    if (!els.netMount) return;
    if (!window.RubikScramble || typeof window.RubikScramble.renderNet !== 'function') {
      els.netMount.innerHTML = '<span style="color:var(--muted);font-size:0.76rem;">Không có bộ tạo scramble để vẽ sơ đồ.</span>';
      return;
    }
    try {
      window.RubikScramble.renderNet(prefs.puzzleId, currentScramble, els.netMount);
    } catch (e) {
      els.netMount.innerHTML = '<span style="color:var(--muted);font-size:0.76rem;">Không thể hiển thị sơ đồ scramble.</span>';
    }
  }

  function generateNewScramble(pushHistory) {
    var pid = prefs.puzzleId;
    var typeId = els.typeSelect.value || prefs.typeByPuzzle[pid] || 'wca';
    if (pushHistory && currentScramble) {
      var stack = getHistoryStack(pid);
      stack.push(currentScramble);
      if (stack.length > MAX_HISTORY) stack.shift();
    }
    if (window.RubikScramble && typeof window.RubikScramble.generate === 'function') {
      try {
        currentScramble = window.RubikScramble.generate(pid, typeId) || '';
      } catch (e) {
        currentScramble = '';
      }
    } else {
      currentScramble = '';
    }
    renderScrambleAndNet();
  }

  function goPrevScramble() {
    var stack = getHistoryStack(prefs.puzzleId);
    if (!stack.length) return;
    currentScramble = stack.pop();
    renderScrambleAndNet();
  }

  function copyText(text, okMsg) {
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        showToast(okMsg);
      }).catch(function () {
        fallbackCopy(text, okMsg);
      });
    } else {
      fallbackCopy(text, okMsg);
    }
  }

  function fallbackCopy(text, okMsg) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      showToast(okMsg);
    } catch (e) {
      showToast('Không thể sao chép tự động');
    }
  }

  function setStageVisual(visualState) {
    els.stage.classList.remove('state-holding', 'state-ready', 'state-inspecting');
    els.digits.classList.remove('holding', 'ready', 'inspecting', 'inspecting-danger', 'running');
    els.statusLine.classList.remove('warn', 'danger', 'ready');

    if (visualState === 'holding') {
      els.stage.classList.add('state-holding');
      els.digits.classList.add('holding');
    } else if (visualState === 'ready') {
      els.stage.classList.add('state-ready');
      els.digits.classList.add('ready');
    } else if (visualState === 'inspecting') {
      els.stage.classList.add('state-inspecting');
      els.digits.classList.add('inspecting');
    } else if (visualState === 'inspecting-danger') {
      els.stage.classList.add('state-inspecting');
      els.digits.classList.add('inspecting-danger');
    } else if (visualState === 'running') {
      els.digits.classList.add('running');
    }
  }

  function renderIdleDisplay() {
    var solves = getSessionSolves(prefs.puzzleId);
    var latest = solves.length ? solves[solves.length - 1] : null;
    setStageVisual('idle');

    if (!latest) {
      els.digits.textContent = '0.00';
      els.statusLine.textContent = prefs.inspectionEnabled
        ? 'Nhấn rồi thả Space (hoặc chạm) để bắt đầu kiểm tra 15s'
        : 'Giữ Space hoặc chạm giữ 0.3s để bắt đầu';
    } else {
      if (latest.penalty === 'DNF') {
        els.digits.innerHTML = 'DNF';
        els.statusLine.textContent = 'Lượt gần nhất: DNF (gốc ' + formatMs(latest.time_ms, false) + ')';
        els.statusLine.classList.add('danger');
      } else if (latest.penalty === 2000) {
        els.digits.innerHTML = formatMs(getEffectiveMs(latest), false) + '<span class="timer-penalty-tag plus2">+2</span>';
        els.statusLine.textContent = 'Lượt gần nhất đã cộng +2s (gốc ' + formatMs(latest.time_ms, false) + ')';
        els.statusLine.classList.add('warn');
      } else {
        els.digits.textContent = formatMs(latest.time_ms, false);
        els.statusLine.textContent = prefs.inspectionEnabled
          ? 'Nhấn rồi thả Space (hoặc chạm) để kiểm tra 15s'
          : 'Giữ Space hoặc chạm giữ 0.3s để bắt đầu lượt mới';
      }
    }
    updateQuickPenaltyButtons();
  }

  function updateQuickPenaltyButtons() {
    var solves = getSessionSolves(prefs.puzzleId);
    var latest = solves.length ? solves[solves.length - 1] : null;
    var disabled = !latest || state === 'running';
    els.quickPlus2.disabled = disabled;
    els.quickDnf.disabled = disabled;
    els.quickDelete.disabled = disabled;

    els.quickPlus2.classList.toggle('active-plus2', !!(latest && latest.penalty === 2000));
    els.quickDnf.classList.toggle('active-dnf', !!(latest && latest.penalty === 'DNF'));
  }

  function renderStatsAndList() {
    var solves = getSessionSolves(prefs.puzzleId);
    var stats = computeAllStats(solves);

    var cards = [
      { label: 'Số lần giải', val: stats.valid + '/' + stats.total, sub: '' },
      { label: 'Best', val: formatMs(stats.best, false), sub: '' },
      { label: 'Worst', val: formatMs(stats.worst, false), sub: '' },
      { label: 'Mean', val: formatMs(stats.mean, true), sub: 'Toàn phiên' },
      { label: 'Mo3', val: formatMs(stats.mo3.current, true), sub: 'Best: ' + formatMs(stats.mo3.best, true) },
      { label: 'Ao5', val: formatMs(stats.ao5.current, true), sub: 'Best: ' + formatMs(stats.ao5.best, true) },
      { label: 'Ao12', val: formatMs(stats.ao12.current, true), sub: 'Best: ' + formatMs(stats.ao12.best, true) },
      { label: 'Ao50', val: formatMs(stats.ao50.current, true), sub: 'Best: ' + formatMs(stats.ao50.best, true) },
      { label: 'Ao100', val: formatMs(stats.ao100.current, true), sub: 'Best: ' + formatMs(stats.ao100.best, true) }
    ];

    els.statsGrid.innerHTML = cards.map(function (c) {
      return '<div class="timer-stat-box">' +
        '<span class="timer-stat-label">' + c.label + '</span>' +
        '<span class="timer-stat-val">' + c.val + '</span>' +
        (c.sub ? '<span class="timer-stat-sub">' + c.sub + '</span>' : '') +
      '</div>';
    }).join('');

    els.solveCountBadge.textContent = solves.length + ' lần';

    if (!solves.length) {
      els.solveList.innerHTML = '<div class="timer-list-empty">Chưa có lần giải nào cho ' + getCurrentPuzzleName() + '.</div>';
    } else {
      var html = [];
      for (var i = solves.length - 1; i >= 0; i--) {
        var s = solves[i];
        var cls = s.penalty === 'DNF' ? 'is-dnf' : (s.penalty === 2000 ? 'is-plus2' : '');
        html.push(
          '<div class="timer-solve-row" data-idx="' + i + '">' +
            '<span class="timer-solve-idx">#' + (i + 1) + '</span>' +
            '<span class="timer-solve-time ' + cls + '">' + formatSolveDisplay(s) + '</span>' +
            '<div class="timer-solve-btns">' +
              '<button type="button" class="timer-mini-btn ' + (s.penalty === 2000 ? 'active-plus2' : '') + '" data-action="plus2" data-idx="' + i + '">+2</button>' +
              '<button type="button" class="timer-mini-btn ' + (s.penalty === 'DNF' ? 'active-dnf' : '') + '" data-action="dnf" data-idx="' + i + '">DNF</button>' +
              '<button type="button" class="timer-mini-btn del" data-action="del" data-idx="' + i + '" title="Xóa">×</button>' +
            '</div>' +
          '</div>'
        );
      }
      els.solveList.innerHTML = html.join('');
    }

    drawChart();
    updateQuickPenaltyButtons();
  }

  function drawChart() {
    var canvas = els.chartCanvas;
    if (!canvas) return;
    var rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    var dpr = window.devicePixelRatio || 1;
    var w = Math.round(rect.width * dpr);
    var h = Math.round(rect.height * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var cw = rect.width;
    var ch = rect.height;
    ctx.clearRect(0, 0, cw, ch);

    var solves = getSessionSolves(prefs.puzzleId);
    var validVals = [];
    for (var i = 0; i < solves.length; i++) {
      var eff = getEffectiveMs(solves[i]);
      if (eff !== Infinity) validVals.push(eff);
    }

    if (solves.length < 2 || validVals.length === 0) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 12px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        solves.length === 0 ? 'Biểu đồ thời gian sẽ hiển thị tại đây' : 'Cần ít nhất 2 lần giải để vẽ biểu đồ',
        cw / 2,
        ch / 2
      );
      return;
    }

    var minMs = Math.min.apply(null, validVals);
    var maxMs = Math.max.apply(null, validVals);
    if (maxMs - minMs < 500) {
      minMs = Math.max(0, minMs - 250);
      maxMs = maxMs + 250;
    } else {
      var padRange = (maxMs - minMs) * 0.12;
      minMs = Math.max(0, minMs - padRange);
      maxMs = maxMs + padRange;
    }

    var padL = 42;
    var padR = 10;
    var padT = 10;
    var padB = 14;
    var plotW = Math.max(10, cw - padL - padR);
    var plotH = Math.max(10, ch - padT - padB);

    function yFor(ms) {
      var ratio = (ms - minMs) / (maxMs - minMs || 1);
      return padT + plotH - ratio * plotH;
    }

    function xFor(idx) {
      if (solves.length === 1) return padL + plotW / 2;
      return padL + (idx / (solves.length - 1)) * plotW;
    }

    // Horizontal gridlines & Y labels
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 1;
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 10px Inter, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    for (var g = 0; g <= 2; g++) {
      var val = minMs + ((maxMs - minMs) * g) / 2;
      var gy = yFor(val);
      ctx.beginPath();
      ctx.moveTo(padL, gy);
      ctx.lineTo(cw - padR, gy);
      ctx.stroke();
      ctx.fillText(formatMs(val, false) + 's', padL - 5, gy);
    }

    // Valid line path
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    var started = false;
    for (var k = 0; k < solves.length; k++) {
      var em = getEffectiveMs(solves[k]);
      if (em === Infinity) {
        started = false;
        continue;
      }
      var px = xFor(k);
      var py = yFor(em);
      if (!started) {
        ctx.moveTo(px, py);
        started = true;
      } else {
        ctx.lineTo(px, py);
      }
    }
    ctx.stroke();

    // Points
    var pointRadius = solves.length > 40 ? 2 : 3;
    for (var m = 0; m < solves.length; m++) {
      var s = solves[m];
      var effMs = getEffectiveMs(s);
      var x = xFor(m);
      if (effMs === Infinity) {
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(x - 2.5, padT - 2, 5, 5);
      } else {
        var y = yFor(effMs);
        ctx.beginPath();
        ctx.arc(x, y, pointRadius, 0, Math.PI * 2);
        ctx.fillStyle = s.penalty === 2000 ? '#f59e0b' : '#38bdf8';
        ctx.fill();
      }
    }
  }

  function togglePenalty(idx, targetPenalty) {
    var solves = getSessionSolves(prefs.puzzleId);
    var s = solves[idx];
    if (!s) return;
    s.penalty = s.penalty === targetPenalty ? 0 : targetPenalty;
    saveSessions();
    if (state === 'idle') renderIdleDisplay();
    renderStatsAndList();
    if (modalSolveIndex === idx) openDetailModal(idx);
  }

  function deleteSolve(idx) {
    var solves = getSessionSolves(prefs.puzzleId);
    if (idx < 0 || idx >= solves.length) return;
    solves.splice(idx, 1);
    saveSessions();
    if (modalSolveIndex !== null) {
      if (modalSolveIndex === idx) closeDetailModal();
      else if (modalSolveIndex > idx) modalSolveIndex--;
    }
    if (state === 'idle') renderIdleDisplay();
    renderStatsAndList();
    showToast('Đã xóa lần giải');
  }

  function openDetailModal(idx) {
    var solves = getSessionSolves(prefs.puzzleId);
    var s = solves[idx];
    if (!s) return;
    modalSolveIndex = idx;
    els.modalTitle.textContent = 'Chi tiết lần giải #' + (idx + 1) + ' (' + getCurrentPuzzleName() + ')';
    els.modalTime.textContent = formatSolveDisplay(s);
    els.modalTime.style.color = s.penalty === 'DNF' ? 'var(--danger)' : (s.penalty === 2000 ? 'var(--warning)' : 'var(--accent)');
    var penaltyLabel = s.penalty === 'DNF' ? 'DNF' : (s.penalty === 2000 ? '+2 giây (gốc ' + formatMs(s.time_ms, false) + ')' : 'Không phạt');
    els.modalMeta.innerHTML =
      '<div><strong>Thời gian gốc:</strong> ' + formatMs(s.time_ms, false) + '</div>' +
      '<div><strong>Phạt:</strong> ' + penaltyLabel + '</div>' +
      '<div><strong>Ngày giờ:</strong> ' + formatDateVi(s.date) + '</div>';
    els.modalScramble.textContent = s.scramble || '(Không có scramble)';
    els.modalPlus2.classList.toggle('active-plus2', s.penalty === 2000);
    els.modalDnf.classList.toggle('active-dnf', s.penalty === 'DNF');
    els.modalBackdrop.classList.add('open');
  }

  function closeDetailModal() {
    modalSolveIndex = null;
    els.modalBackdrop.classList.remove('open');
  }

  function clearHoldTimer() {
    if (holdTimerId) {
      clearTimeout(holdTimerId);
      holdTimerId = null;
    }
  }

  function setFocusMode(enabled) {
    document.body.classList.toggle('timer-focus-mode', !!enabled);
  }

  function startInspection() {
    if (state !== 'idle') return;
    state = 'inspecting';
    inspStartTime = performance.now();
    inspAlert8Fired = false;
    inspAlert12Fired = false;
    activeInspectionPenalty = 0;
    updateInspectionTick();
  }

  function updateInspectionTick() {
    if (state !== 'inspecting' && !(preHoldState === 'inspecting' && (state === 'holding' || state === 'ready'))) {
      if (inspRafId) cancelAnimationFrame(inspRafId);
      inspRafId = null;
      return;
    }

    var elapsed = performance.now() - inspStartTime;
    if (elapsed >= 8000 && !inspAlert8Fired) {
      inspAlert8Fired = true;
      playBeep(660, 120, 0);
    }
    if (elapsed >= 12000 && !inspAlert12Fired) {
      inspAlert12Fired = true;
      playBeep(880, 100, 0);
      playBeep(880, 100, 150);
    }

    if (elapsed > 17000) {
      activeInspectionPenalty = 'DNF';
    } else if (elapsed >= 15000) {
      activeInspectionPenalty = 2000;
    } else {
      activeInspectionPenalty = 0;
    }

    if (state === 'inspecting') {
      if (elapsed > 17000) {
        setStageVisual('inspecting-danger');
        els.digits.textContent = 'DNF';
        els.statusLine.textContent = 'Quá 17 giây kiểm tra (DNF) • Nhấn Esc để hủy';
        els.statusLine.classList.add('danger');
      } else if (elapsed >= 15000) {
        setStageVisual('inspecting-danger');
        els.digits.textContent = '+2';
        els.statusLine.textContent = 'Quá 15 giây (+2s) • Giữ Space/chạm 0.3s để bắt đầu!';
        els.statusLine.classList.add('danger');
      } else {
        var rem = Math.ceil((15000 - elapsed) / 1000);
        setStageVisual(elapsed >= 12000 ? 'inspecting-danger' : 'inspecting');
        els.digits.textContent = String(rem);
        if (elapsed >= 12000) {
          els.statusLine.textContent = '⚠️ 12 giây! Nhanh tay bắt đầu!';
          els.statusLine.classList.add('danger');
        } else if (elapsed >= 8000) {
          els.statusLine.textContent = '⏰ Đã qua 8 giây kiểm tra';
          els.statusLine.classList.add('warn');
        } else {
          els.statusLine.textContent = 'Đang kiểm tra (WCA 15s) • Giữ Space/chạm 0.3s để giải';
        }
      }
    }

    inspRafId = requestAnimationFrame(updateInspectionTick);
  }

  function cancelInspection() {
    clearHoldTimer();
    if (inspRafId) {
      cancelAnimationFrame(inspRafId);
      inspRafId = null;
    }
    activeInspectionPenalty = 0;
    preHoldState = 'idle';
    state = 'idle';
    setFocusMode(false);
    renderIdleDisplay();
  }

  function beginHold() {
    if (state === 'holding' || state === 'ready' || state === 'running') return;
    preHoldState = state === 'inspecting' ? 'inspecting' : 'idle';
    state = 'holding';
    clearHoldTimer();
    setStageVisual('holding');
    if (preHoldState === 'idle') {
      els.digits.textContent = '0.00';
    }
    els.statusLine.textContent = 'Đang giữ... (chờ đèn xanh)';

    holdTimerId = setTimeout(function () {
      if (state !== 'holding') return;
      state = 'ready';
      setStageVisual('ready');
      els.statusLine.textContent = 'Sẵn sàng! Thả ra để bắt đầu';
      els.statusLine.classList.add('ready');
    }, HOLD_THRESHOLD_MS);
  }

  function cancelHold() {
    clearHoldTimer();
    if (state !== 'holding' && state !== 'ready') return;
    if (preHoldState === 'inspecting') {
      state = 'inspecting';
      updateInspectionTick();
    } else {
      state = 'idle';
      renderIdleDisplay();
    }
  }

  function releaseHold() {
    clearHoldTimer();
    if (state === 'ready') {
      startRunning();
    } else if (state === 'holding') {
      cancelHold();
    }
  }

  function startRunning() {
    var inspPen = preHoldState === 'inspecting' ? activeInspectionPenalty : 0;
    if (inspRafId) {
      cancelAnimationFrame(inspRafId);
      inspRafId = null;
    }
    activeInspectionPenalty = inspPen;
    preHoldState = 'idle';
    state = 'running';
    runStartTime = performance.now();
    setFocusMode(true);
    setStageVisual('running');
    els.statusLine.textContent = inspPen === 'DNF'
      ? 'Đang giải (phạt DNF do quá 17s kiểm tra)'
      : (inspPen === 2000 ? 'Đang giải (+2s kiểm tra)' : '');
    updateQuickPenaltyButtons();
    tickRunning();
  }

  function tickRunning() {
    if (state !== 'running') return;
    var elapsed = performance.now() - runStartTime;
    els.digits.textContent = formatMs(elapsed, false);
    rafId = requestAnimationFrame(tickRunning);
  }

  function stopRunning(discard) {
    if (state !== 'running') return;
    var elapsed = Math.max(10, Math.round(performance.now() - runStartTime));
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    state = 'idle';
    setFocusMode(false);

    if (discard) {
      activeInspectionPenalty = 0;
      renderIdleDisplay();
      showToast('Đã hủy lượt giải');
      return;
    }

    var solves = getSessionSolves(prefs.puzzleId);
    var solveObj = {
      time_ms: elapsed,
      penalty: activeInspectionPenalty || 0,
      scramble: currentScramble || '',
      date: new Date().toISOString()
    };
    activeInspectionPenalty = 0;
    solves.push(solveObj);
    saveSessions();

    renderIdleDisplay();
    renderStatsAndList();
    generateNewScramble(true);
  }

  function isModalOpen() {
    if (els.modalBackdrop && els.modalBackdrop.classList.contains('open')) return true;
    var bgModal = document.querySelector('#bgPanelMount .open, .bg-drawer.open, .bg-modal.open, [role="dialog"].open');
    return !!bgModal;
  }

  function isEditableElement(el) {
    if (!el) return false;
    var tag = el.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (el.isContentEditable) return true;
    return false;
  }

  function isTimerInputActive() {
    if (document.body.dataset.view !== 'timer') return false;
    if (isModalOpen()) return false;
    if (isEditableElement(document.activeElement)) return false;
    return true;
  }

  function handleKeyDown(e) {
    if (els.modalBackdrop && els.modalBackdrop.classList.contains('open')) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeDetailModal();
      }
      return;
    }

    if (state === 'running') {
      if (e.repeat) return;
      if (['Shift', 'Control', 'Alt', 'Meta'].indexOf(e.key) !== -1) return;
      e.preventDefault();
      stopGuardKey = e.code || e.key;
      stopRunning(e.key === 'Escape');
      return;
    }

    if (!isTimerInputActive()) return;

    if (state === 'inspecting' && e.key === 'Escape') {
      e.preventDefault();
      cancelInspection();
      return;
    }

    if (e.code === 'Space' || e.key === ' ') {
      e.preventDefault();
      if (e.repeat) return;
      if (state === 'idle') {
        if (prefs.inspectionEnabled) {
          armingInspectionKey = true;
        } else {
          beginHold();
        }
      } else if (state === 'inspecting') {
        beginHold();
      }
    }
  }

  function handleKeyUp(e) {
    if (stopGuardKey) {
      if ((e.code && e.code === stopGuardKey) || e.key === stopGuardKey || e.code === 'Space') {
        stopGuardKey = null;
        if (e.code === 'Space' || e.key === ' ') e.preventDefault();
        return;
      }
      stopGuardKey = null;
    }

    if (e.code === 'Space' || e.key === ' ') {
      if (!isTimerInputActive()) {
        armingInspectionKey = false;
        if (state === 'holding' || state === 'ready') cancelHold();
        return;
      }
      e.preventDefault();
      if (armingInspectionKey && state === 'idle') {
        armingInspectionKey = false;
        startInspection();
        return;
      }
      if (state === 'holding' || state === 'ready') {
        releaseHold();
      }
    }
  }

  function handlePointerDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.target && e.target.closest('button, a, select, input, label, .timer-net-card, .timer-quick-actions')) {
      return;
    }

    if (state === 'running') {
      e.preventDefault();
      ignoreNextPointerUp = true;
      stopRunning(false);
      return;
    }

    if (!isTimerInputActive()) return;

    if (state === 'idle') {
      if (prefs.inspectionEnabled) {
        armingInspectionPointerId = e.pointerId;
      } else {
        activePointerId = e.pointerId;
        beginHold();
      }
    } else if (state === 'inspecting') {
      activePointerId = e.pointerId;
      beginHold();
    }
  }

  function handlePointerUpOrCancel(e) {
    if (ignoreNextPointerUp) {
      ignoreNextPointerUp = false;
      return;
    }
    if (armingInspectionPointerId !== null && e.pointerId === armingInspectionPointerId) {
      armingInspectionPointerId = null;
      if (e.type !== 'pointercancel' && state === 'idle' && isTimerInputActive()) {
        startInspection();
      }
      return;
    }
    if (activePointerId !== null && e.pointerId === activePointerId) {
      activePointerId = null;
      if (state === 'holding' || state === 'ready') {
        if (e.type === 'pointercancel') cancelHold();
        else releaseHold();
      }
    }
  }

  function exportSessionsJSON() {
    var payload = {
      app: 'RubikLab',
      version: 1,
      exportedAt: new Date().toISOString(),
      sessions: sessions
    };
    var json = JSON.stringify(payload, null, 2);
    var blob = new Blob([json], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'rubiklab-timer-sessions-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    showToast('Đã xuất dữ liệu phiên JSON');
  }

  function sanitizeSolveItem(item) {
    if (!item || typeof item !== 'object') return null;
    var t = Number(item.time_ms);
    if (!isFinite(t) || t < 0) return null;
    var pen = 0;
    if (item.penalty === 2000 || item.penalty === '+2') pen = 2000;
    else if (item.penalty === 'DNF') pen = 'DNF';
    return {
      time_ms: Math.round(t),
      penalty: pen,
      scramble: typeof item.scramble === 'string' ? item.scramble : '',
      date: typeof item.date === 'string' ? item.date : new Date().toISOString()
    };
  }

  function importSessionsJSON(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var parsed = JSON.parse(String(reader.result || ''));
        var map = null;
        if (Array.isArray(parsed)) {
          map = {};
          map[prefs.puzzleId] = parsed;
        } else if (parsed && typeof parsed === 'object') {
          map = (parsed.sessions && typeof parsed.sessions === 'object' && !Array.isArray(parsed.sessions))
            ? parsed.sessions
            : parsed;
        }
        if (!map) throw new Error('Invalid JSON structure');

        var importedCount = 0;
        Object.keys(map).forEach(function (pid) {
          var arr = map[pid];
          if (!Array.isArray(arr)) return;
          var target = getSessionSolves(pid);
          var existingKeys = {};
          target.forEach(function (s) {
            existingKeys[s.date + '|' + s.time_ms + '|' + s.scramble] = true;
          });
          arr.forEach(function (raw) {
            var clean = sanitizeSolveItem(raw);
            if (!clean) return;
            var key = clean.date + '|' + clean.time_ms + '|' + clean.scramble;
            if (!existingKeys[key]) {
              target.push(clean);
              existingKeys[key] = true;
              importedCount++;
            }
          });
        });

        saveSessions();
        renderIdleDisplay();
        renderStatsAndList();
        showToast('Đã nhập ' + importedCount + ' lần giải');
      } catch (e) {
        showToast('Tệp JSON không hợp lệ');
      }
    };
    reader.readAsText(file);
  }

  function bindEvents() {
    els.puzzleSelect.addEventListener('change', function () {
      if (state === 'inspecting') cancelInspection();
      prefs.puzzleId = els.puzzleSelect.value;
      savePrefs();
      populateTypeSelect();
      generateNewScramble(false);
      renderIdleDisplay();
      renderStatsAndList();
      els.puzzleSelect.blur();
    });

    els.typeSelect.addEventListener('change', function () {
      prefs.typeByPuzzle[prefs.puzzleId] = els.typeSelect.value;
      savePrefs();
      generateNewScramble(false);
      els.typeSelect.blur();
    });

    els.btnNewScramble.addEventListener('click', function () {
      generateNewScramble(true);
      els.btnNewScramble.blur();
    });

    els.btnPrevScramble.addEventListener('click', function () {
      goPrevScramble();
      els.btnPrevScramble.blur();
    });

    els.btnCopyScramble.addEventListener('click', function () {
      copyText(currentScramble, 'Đã sao chép scramble!');
      els.btnCopyScramble.blur();
    });

    els.inspectionToggle.checked = prefs.inspectionEnabled;
    els.inspectionToggleWrap.classList.toggle('active', prefs.inspectionEnabled);
    els.inspectionToggle.addEventListener('change', function () {
      prefs.inspectionEnabled = els.inspectionToggle.checked;
      els.inspectionToggleWrap.classList.toggle('active', prefs.inspectionEnabled);
      savePrefs();
      if (state === 'inspecting' && !prefs.inspectionEnabled) cancelInspection();
      else if (state === 'idle') renderIdleDisplay();
      els.inspectionToggle.blur();
    });

    els.soundToggle.checked = prefs.soundEnabled;
    els.soundToggleWrap.classList.toggle('active', prefs.soundEnabled);
    els.soundToggle.addEventListener('change', function () {
      prefs.soundEnabled = els.soundToggle.checked;
      els.soundToggleWrap.classList.toggle('active', prefs.soundEnabled);
      savePrefs();
      els.soundToggle.blur();
    });

    els.quickPlus2.addEventListener('click', function () {
      var solves = getSessionSolves(prefs.puzzleId);
      if (solves.length) togglePenalty(solves.length - 1, 2000);
      els.quickPlus2.blur();
    });

    els.quickDnf.addEventListener('click', function () {
      var solves = getSessionSolves(prefs.puzzleId);
      if (solves.length) togglePenalty(solves.length - 1, 'DNF');
      els.quickDnf.blur();
    });

    els.quickDelete.addEventListener('click', function () {
      var solves = getSessionSolves(prefs.puzzleId);
      if (solves.length) deleteSolve(solves.length - 1);
      els.quickDelete.blur();
    });

    els.solveList.addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-action]');
      if (btn) {
        e.stopPropagation();
        var idx = parseInt(btn.dataset.idx, 10);
        var act = btn.dataset.action;
        if (act === 'plus2') togglePenalty(idx, 2000);
        else if (act === 'dnf') togglePenalty(idx, 'DNF');
        else if (act === 'del') deleteSolve(idx);
        btn.blur();
        return;
      }
      var row = e.target.closest('.timer-solve-row[data-idx]');
      if (row) {
        openDetailModal(parseInt(row.dataset.idx, 10));
      }
    });

    els.btnClearSession.addEventListener('click', function () {
      var solves = getSessionSolves(prefs.puzzleId);
      if (!solves.length) {
        showToast('Phiên hiện tại đang trống');
        return;
      }
      if (window.confirm('Xóa toàn bộ ' + solves.length + ' lần giải của ' + getCurrentPuzzleName() + '?')) {
        sessions[prefs.puzzleId] = [];
        saveSessions();
        renderIdleDisplay();
        renderStatsAndList();
        showToast('Đã xóa phiên ' + getCurrentPuzzleName());
      }
      els.btnClearSession.blur();
    });

    els.btnExport.addEventListener('click', function () {
      exportSessionsJSON();
      els.btnExport.blur();
    });

    els.btnImport.addEventListener('click', function () {
      els.importInput.value = '';
      els.importInput.click();
      els.btnImport.blur();
    });

    els.importInput.addEventListener('change', function () {
      if (els.importInput.files && els.importInput.files[0]) {
        importSessionsJSON(els.importInput.files[0]);
      }
    });

    // Modal bindings
    els.modalClose.addEventListener('click', closeDetailModal);
    els.modalBackdrop.addEventListener('click', function (e) {
      if (e.target === els.modalBackdrop) closeDetailModal();
    });
    els.modalPlus2.addEventListener('click', function () {
      if (modalSolveIndex !== null) togglePenalty(modalSolveIndex, 2000);
    });
    els.modalDnf.addEventListener('click', function () {
      if (modalSolveIndex !== null) togglePenalty(modalSolveIndex, 'DNF');
    });
    els.modalDelete.addEventListener('click', function () {
      if (modalSolveIndex !== null) deleteSolve(modalSolveIndex);
    });
    els.modalCopy.addEventListener('click', function () {
      if (modalSolveIndex !== null) {
        var s = getSessionSolves(prefs.puzzleId)[modalSolveIndex];
        if (s && s.scramble) copyText(s.scramble, 'Đã sao chép scramble!');
      }
    });

    // Timer controls
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('keyup', handleKeyUp, true);
    els.stage.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointerup', handlePointerUpOrCancel);
    window.addEventListener('pointercancel', handlePointerUpOrCancel);
    window.addEventListener('blur', function () {
      armingInspectionKey = false;
      armingInspectionPointerId = null;
      activePointerId = null;
      if (state === 'holding' || state === 'ready') cancelHold();
    });
    window.addEventListener('resize', function () {
      if (document.body.dataset.view === 'timer') {
        drawChart();
      }
    });

    window.addEventListener('rubiklab:viewchange', function (e) {
      var view = e && e.detail ? e.detail.view : document.body.dataset.view;
      if (view !== 'timer') {
        if (state === 'running') stopRunning(true);
        else if (state === 'inspecting' || state === 'holding' || state === 'ready') cancelInspection();
      } else {
        if (!currentScramble && window.RubikScramble) {
          populatePuzzleSelect();
          populateTypeSelect();
          generateNewScramble(false);
        }
        requestAnimationFrame(drawChart);
      }
    });
  }

  function init() {
    loadState();
    buildUI();
    populatePuzzleSelect();
    populateTypeSelect();
    bindEvents();
    generateNewScramble(false);
    renderIdleDisplay();
    renderStatsAndList();
    requestAnimationFrame(drawChart);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.RubikTimer = {
    refreshScramble: function () {
      populatePuzzleSelect();
      populateTypeSelect();
      generateNewScramble(false);
    },
    getState: function () { return state; },
    getSessions: function () { return sessions; },
    getCurrentPuzzle: function () { return prefs.puzzleId; }
  };
})();

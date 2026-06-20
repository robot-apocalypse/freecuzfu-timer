(function () {
  const $ = id => document.getElementById(id);

  const modeNav = document.getElementById('mode-nav');
  const timeDisplay = $('time-display');
  const phaseLabel = $('phase-label');
  const roundCounter = $('round-counter');
  const simpleSettings = $('simple-settings');
  const intervalSettings = $('interval-settings');
  const simpleInput = $('simple-input');
  const startBtn = $('start-btn');
  const resetBtn = $('reset-btn');

  let mode = 'simple';
  let running = false;
  let rafId = null;
  let endTime = null;
  let pausedRemaining = null;

  let ivPhases = [];
  let ivIndex = 0;

  const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

  function beep(freq, dur, delay = 0) {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.frequency.value = freq;
    osc.type = 'sine';
    const t = audioCtx.currentTime + delay;
    gain.gain.setValueAtTime(0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.start(t);
    osc.stop(t + dur + 0.01);
  }

  function shortBeep(delay = 0) { beep(880, 0.1, delay); }
  function intervalBeep() { beep(660, 0.12, 0); beep(660, 0.12, 0.2); }
  function longBeep(delay = 0) { beep(440, 0.6, delay); }

  function parseDuration(str) {
    str = str.trim();
    const parts = str.split(':');
    if (parts.length === 2) {
      return Math.max(0, (parseInt(parts[0], 10) || 0) * 60 + (parseInt(parts[1], 10) || 0));
    }
    return Math.max(0, parseInt(str, 10) || 0);
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return m + ':' + String(s).padStart(2, '0');
  }

  function setDisplay(sec, label, labelClass, round) {
    timeDisplay.textContent = formatTime(sec);
    phaseLabel.textContent = label;
    phaseLabel.className = labelClass ? 'phase-label ' + labelClass : '';
    roundCounter.textContent = round || '';
  }

  function buildIntervalPhases() {
    const rounds = Math.max(1, parseInt($('rounds-input').value, 10) || 3);
    const work = parseDuration($('work-input').value);
    const rest = parseDuration($('rest-input').value);
    const delay = Math.max(0, parseInt($('delay-input').value, 10) || 0);
    const skipLast = $('skip-rest').checked;
    const phases = [];
    if (delay > 0) phases.push({ label: 'GET READY', cls: 'ready', dur: delay, round: null, last: false });
    for (let i = 1; i <= rounds; i++) {
      phases.push({ label: 'WORK', cls: 'work', dur: work, round: i + ' of ' + rounds, last: false });
      const isLastRest = i === rounds;
      if (!(isLastRest && skipLast) && rest > 0) {
        phases.push({ label: 'REST', cls: 'rest', dur: rest, round: i + ' of ' + rounds, last: isLastRest && skipLast === false });
      }
    }
    phases[phases.length - 1].last = true;
    return phases;
  }

  function startPhase(index, remaining) {
    ivIndex = index;
    const phase = ivPhases[index];
    const dur = remaining !== undefined ? remaining : phase.dur;
    endTime = performance.now() + dur * 1000;
    pausedRemaining = null;
    running = true;
    startBtn.textContent = 'Pause';
    startBtn.classList.remove('paused');
    timeDisplay.classList.add('running');
    tick();
  }

  let lastWarnedSec = Infinity;

  function tick() {
    const now = performance.now();
    const remaining = Math.max(0, (endTime - now) / 1000);
    const sec = Math.ceil(remaining);

    if (mode === 'simple') {
      setDisplay(sec, '', '', '');
      if (sec <= 3 && sec > 0 && sec < lastWarnedSec) {
        lastWarnedSec = sec;
        shortBeep();
      }
      if (remaining <= 0) {
        setDisplay(0, '', '', '');
        longBeep();
        stopTimer(false);
        return;
      }
    } else {
      const phase = ivPhases[ivIndex];
      setDisplay(sec, phase.label, phase.cls, phase.round ? 'Round ' + phase.round : '');
      if (sec <= 3 && sec > 0 && sec < lastWarnedSec) {
        lastWarnedSec = sec;
        shortBeep();
      }
      if (remaining <= 0) {
        if (phase.last) {
          setDisplay(0, phase.label, phase.cls, phase.round ? 'Round ' + phase.round : '');
          longBeep();
          stopTimer(false);
          return;
        } else {
          intervalBeep();
          lastWarnedSec = Infinity;
          startPhase(ivIndex + 1);
          return;
        }
      }
    }

    rafId = requestAnimationFrame(tick);
  }

  function stopTimer(reset) {
    running = false;
    if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
    startBtn.textContent = 'Start';
    startBtn.classList.remove('paused');
    timeDisplay.classList.remove('running');
    if (reset) {
      lastWarnedSec = Infinity;
      endTime = null;
      pausedRemaining = null;
    }
  }

  function resetSimple() {
    stopTimer(true);
    const dur = parseDuration(simpleInput.value);
    setDisplay(dur, '', '', '');
  }

  function resetInterval() {
    stopTimer(true);
    ivPhases = buildIntervalPhases();
    ivIndex = 0;
    const first = ivPhases[0];
    setDisplay(first.dur, first.label, first.cls, first.round ? 'Round ' + first.round : '');
  }

  function initSimple() {
    const dur = parseDuration(simpleInput.value);
    setDisplay(dur, '', '', '');
  }

  function initInterval() {
    ivPhases = buildIntervalPhases();
    ivIndex = 0;
    const first = ivPhases[0];
    setDisplay(first.dur, first.label, first.cls, first.round ? 'Round ' + first.round : '');
  }

  modeNav.addEventListener('click', e => {
    const btn = e.target.closest('.mode-btn');
    if (!btn || btn.dataset.mode === mode) return;
    stopTimer(true);
    mode = btn.dataset.mode;
    modeNav.querySelectorAll('.mode-btn').forEach(b => b.classList.toggle('active', b === btn));
    if (mode === 'simple') {
      simpleSettings.hidden = false;
      intervalSettings.hidden = true;
      initSimple();
    } else {
      simpleSettings.hidden = true;
      intervalSettings.hidden = false;
      initInterval();
    }
  });

  startBtn.addEventListener('click', () => {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    if (!running) {
      if (mode === 'simple') {
        const rem = pausedRemaining !== null ? pausedRemaining : parseDuration(simpleInput.value);
        if (rem <= 0) return;
        endTime = performance.now() + rem * 1000;
        pausedRemaining = null;
        running = true;
        startBtn.textContent = 'Pause';
        startBtn.classList.remove('paused');
        timeDisplay.classList.add('running');
        tick();
      } else {
        if (!ivPhases.length) ivPhases = buildIntervalPhases();
        const rem = pausedRemaining !== null ? pausedRemaining : ivPhases[ivIndex].dur;
        if (rem <= 0) { ivIndex++; }
        startPhase(ivIndex, pausedRemaining !== null ? pausedRemaining : undefined);
      }
    } else {
      const now = performance.now();
      pausedRemaining = Math.max(0, (endTime - now) / 1000);
      stopTimer(false);
      startBtn.textContent = 'Resume';
      startBtn.classList.add('paused');
    }
  });

  resetBtn.addEventListener('click', () => {
    if (mode === 'simple') resetSimple();
    else resetInterval();
  });

  simpleInput.addEventListener('focus', function () { this.select(); });
  simpleInput.addEventListener('change', () => {
    if (!running) initSimple();
  });

  document.querySelectorAll('.adj-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      if (running) return;
      const delta = parseInt(btn.dataset.delta, 10);
      const cur = parseDuration(simpleInput.value);
      const next = Math.max(5, Math.min(5999, cur + delta));
      simpleInput.value = formatTime(next);
      initSimple();
    });
  });

  ['rounds-input', 'work-input', 'rest-input', 'delay-input', 'skip-rest'].forEach(id => {
    $(id).addEventListener('change', () => {
      if (!running) initInterval();
    });
  });

  initSimple();
}());

// PWA install
(function () {
  if (window.matchMedia('(display-mode: standalone)').matches) return;

  const btn = document.getElementById('install-btn');
  let prompt;

  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
  if (isIOS) {
    btn.textContent = '⊕ Install';
    btn.hidden = false;
    btn.addEventListener('click', () => alert('Tap the Share icon ⎋, then "Add to Home Screen".'));
    return;
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    prompt = e;
    btn.hidden = false;
  });

  window.addEventListener('appinstalled', () => { btn.hidden = true; prompt = null; });

  btn.addEventListener('click', async () => {
    if (!prompt) return;
    prompt.prompt();
    const { outcome } = await prompt.userChoice;
    if (outcome === 'accepted') btn.hidden = true;
    prompt = null;
  });
}());

/**
 * DrumSense Chrome Extension — Popup & Side Panel UI Controller
 * Persists hit transcript & settings in chrome.storage.local.
 */

(function () {
  const { DRUM_META, ALL_PARTS, synth, detector } = window.DrumSenseAudio;
  const TRANSCRIPT_KEY = 'drumsense_ext_transcript_v1';
  const SETTINGS_KEY = 'drumsense_ext_settings_v1';
  const MAX_ENTRIES = 300;
  const DEFAULT_STUDIO_URL = 'https://ais-pre-csjcskutqnapq4v3tzu2sb-900371504094.us-east1.run.app';

  const isSidePanel = document.body.dataset.mode === 'sidepanel';
  if (isSidePanel) document.body.classList.add('sidepanel-mode');

  // Elements
  const btnSidePanel = document.getElementById('btn-sidepanel');
  const btnOpenStudio = document.getElementById('btn-open-studio');
  const btnMicToggle = document.getElementById('btn-mic-toggle');
  const chkSoundReplace = document.getElementById('chk-sound-replace');
  const rngSens = document.getElementById('rng-sens');
  const detectedPartEl = document.getElementById('detected-part');
  const detectedMetaEl = document.getElementById('detected-meta');
  const vuFillEl = document.getElementById('vu-fill');
  const micErrorEl = document.getElementById('mic-error');
  const micErrorTextEl = document.getElementById('mic-error-text');
  const btnGrantMic = document.getElementById('btn-grant-mic');
  const padGridEl = document.getElementById('pad-grid');

  const bpmValueEl = document.getElementById('bpm-value');
  const bpmSliderEl = document.getElementById('bpm-slider');
  const btnBpmDown = document.getElementById('btn-bpm-down');
  const btnBpmUp = document.getElementById('btn-bpm-up');
  const btnMetroToggle = document.getElementById('btn-metro-toggle');
  const beatDots = Array.from(document.querySelectorAll('.beat-dot'));

  const txCountEl = document.getElementById('tx-count');
  const txListEl = document.getElementById('tx-list');
  const btnTxCopy = document.getElementById('btn-tx-copy');
  const btnTxClear = document.getElementById('btn-tx-clear');

  let transcript = [];
  let bpm = 100;
  let metroTimer = null;
  let beatIndex = 0;
  let vuRaf = null;
  const padEls = {};

  function hasChromeStorage() {
    return typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
  }

  function loadState() {
    if (hasChromeStorage()) {
      chrome.storage.local.get([TRANSCRIPT_KEY, SETTINGS_KEY], (res) => {
        transcript = Array.isArray(res[TRANSCRIPT_KEY]) ? res[TRANSCRIPT_KEY] : [];
        const s = res[SETTINGS_KEY] || {};
        if (typeof s.bpm === 'number') setBpm(s.bpm, false);
        if (typeof s.sensitivity === 'number') {
          detector.sensitivity = s.sensitivity;
          rngSens.value = String(Math.round(s.sensitivity * 100));
        }
        if (typeof s.soundReplace === 'boolean') {
          detector.soundReplace = s.soundReplace;
          chkSoundReplace.checked = s.soundReplace;
        }
        renderTranscript();
      });

      chrome.storage.onChanged.addListener((changes, area) => {
        if (area === 'local' && changes[TRANSCRIPT_KEY]) {
          transcript = Array.isArray(changes[TRANSCRIPT_KEY].newValue)
            ? changes[TRANSCRIPT_KEY].newValue
            : [];
          renderTranscript();
        }
      });
    } else {
      try {
        transcript = JSON.parse(localStorage.getItem(TRANSCRIPT_KEY) || '[]');
      } catch {
        transcript = [];
      }
      renderTranscript();
    }
  }

  function saveSettings() {
    const payload = {
      bpm,
      sensitivity: detector.sensitivity,
      soundReplace: detector.soundReplace
    };
    if (hasChromeStorage()) {
      chrome.storage.local.set({ [SETTINGS_KEY]: payload });
    }
  }

  function saveTranscript() {
    if (hasChromeStorage()) {
      chrome.storage.local.set({ [TRANSCRIPT_KEY]: transcript });
    } else {
      try {
        localStorage.setItem(TRANSCRIPT_KEY, JSON.stringify(transcript));
      } catch {
        // Ignore quota errors
      }
    }
  }

  function appendEntry(entry) {
    transcript = [entry, ...transcript].slice(0, MAX_ENTRIES);
    saveTranscript();
    renderTranscript();
  }

  function flashPad(part) {
    const el = padEls[part];
    if (!el) return;
    el.classList.add('hit');
    setTimeout(() => el.classList.remove('hit'), 130);
  }

  function formatTime(epochMs) {
    const d = new Date(epochMs);
    const t = d.toLocaleTimeString([], {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
    const ms = String(d.getMilliseconds()).padStart(3, '0');
    return `${t}.${ms}`;
  }

  function showDetected(entry) {
    const meta = DRUM_META[entry.instrument];
    detectedPartEl.textContent = meta.name;
    detectedPartEl.style.color = meta.color;
    detectedMetaEl.textContent =
      entry.source === 'mic'
        ? `${entry.confidence}% • ${entry.peakFreqHz} Hz • ${entry.peakDb} dB`
        : `${entry.source.toUpperCase()} HIT`;
  }

  function renderTranscript() {
    txCountEl.textContent = `${transcript.length} logged`;
    txListEl.textContent = '';

    if (transcript.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'tx-empty';
      empty.textContent = 'No hits logged yet. Tap pads, press keys, or enable Mic.';
      txListEl.appendChild(empty);
      return;
    }

    const visible = transcript.slice(0, 60);
    for (const item of visible) {
      const meta = DRUM_META[item.instrument] || DRUM_META.snare;
      const row = document.createElement('div');
      row.className = 'tx-row';

      const left = document.createElement('div');
      left.className = 'tx-left';

      const time = document.createElement('span');
      time.className = 'tx-time';
      time.textContent = formatTime(item.timestamp);

      const part = document.createElement('span');
      part.className = 'tx-part';
      part.style.color = meta.color;
      part.textContent = meta.short;

      left.appendChild(time);
      left.appendChild(part);

      const right = document.createElement('span');
      right.className = 'tx-right';
      right.textContent =
        item.source === 'mic'
          ? `MIC • ${item.confidence}% • ${item.peakFreqHz}Hz`
          : item.source.toUpperCase();

      row.appendChild(left);
      row.appendChild(right);
      txListEl.appendChild(row);
    }
  }

  // Build 8 Drum Pads
  for (const part of ALL_PARTS) {
    const meta = DRUM_META[part];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pad';

    const dot = document.createElement('span');
    dot.className = 'pad-dot';
    dot.style.background = meta.color;

    const name = document.createElement('span');
    name.className = 'pad-name';
    name.textContent = meta.short;

    const key = document.createElement('span');
    key.className = 'pad-key';
    key.textContent = `[${meta.key}]`;

    btn.appendChild(dot);
    btn.appendChild(name);
    btn.appendChild(key);
    btn.addEventListener('click', () => triggerPad(part, 'pad'));

    padEls[part] = btn;
    padGridEl.appendChild(btn);
  }

  function triggerPad(part, source) {
    synth.play(part, 0.92);
    flashPad(part);
    const entry = {
      id: `ext_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
      instrument: part,
      confidence: 100,
      peakFreqHz: 0,
      centroidHz: 0,
      peakDb: -6,
      source
    };
    showDetected(entry);
    appendEntry(entry);
  }

  // Keyboard shortcuts
  const KEY_MAP = {
    KeyB: 'kick',
    Space: 'kick',
    KeyS: 'snare',
    KeyD: 'snare',
    KeyH: 'hihatClosed',
    KeyO: 'hihatOpen',
    KeyT: 'tomHigh',
    KeyY: 'tomLow',
    KeyC: 'crash',
    KeyR: 'ride'
  };

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
    const part = KEY_MAP[e.code];
    if (part) {
      e.preventDefault();
      triggerPad(part, 'key');
    }
  });

  // Mic listener
  detector.onHit((hit) => {
    flashPad(hit.instrument);
    showDetected(hit);
    appendEntry(hit);
  });

  function pollVu() {
    if (detector.isListening) {
      vuFillEl.style.width = `${Math.round(detector.vuLevel * 100)}%`;
      vuRaf = requestAnimationFrame(pollVu);
    } else {
      vuFillEl.style.width = '0%';
      vuRaf = null;
    }
  }

  async function toggleMic() {
    micErrorEl.hidden = true;
    if (detector.isListening) {
      detector.stop();
      btnMicToggle.textContent = 'Start Mic';
      btnMicToggle.className = 'btn btn-primary';
      if (vuRaf) cancelAnimationFrame(vuRaf);
      vuFillEl.style.width = '0%';
      return;
    }
    const res = await detector.start();
    if (res.ok) {
      btnMicToggle.textContent = 'Stop Mic';
      btnMicToggle.className = 'btn btn-active';
      pollVu();
    } else {
      micErrorTextEl.textContent =
        res.errorName === 'NotAllowedError'
          ? 'Microphone permission blocked in popup. Grant it once in a dedicated tab:'
          : `Microphone error: ${res.message}`;
      micErrorEl.hidden = false;
    }
  }

  btnMicToggle.addEventListener('click', toggleMic);
  btnGrantMic.addEventListener('click', () => {
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
      chrome.runtime.sendMessage({ type: 'DRUMSENSE_OPEN_MIC_PERMISSION' });
    }
  });

  chkSoundReplace.addEventListener('change', () => {
    detector.soundReplace = chkSoundReplace.checked;
    saveSettings();
  });

  rngSens.addEventListener('input', () => {
    detector.sensitivity = Number(rngSens.value) / 100;
    saveSettings();
  });

  // Metronome
  function setBpm(next, persist = true) {
    bpm = Math.max(40, Math.min(220, Math.round(next)));
    bpmValueEl.textContent = String(bpm);
    bpmSliderEl.value = String(bpm);
    if (metroTimer) {
      stopMetro();
      startMetro();
    }
    if (persist) saveSettings();
  }

  function tickMetro() {
    const isAccent = beatIndex % 4 === 0;
    synth.playClick(isAccent);
    beatDots.forEach((dot, idx) => {
      dot.classList.remove('active', 'accent');
      if (idx === beatIndex % 4) {
        dot.classList.add('active');
        if (isAccent) dot.classList.add('accent');
      }
    });
    beatIndex++;
  }

  function startMetro() {
    synth.getContext();
    beatIndex = 0;
    tickMetro();
    metroTimer = setInterval(tickMetro, (60 / bpm) * 1000);
    btnMetroToggle.textContent = 'Stop';
    btnMetroToggle.className = 'btn btn-danger';
  }

  function stopMetro() {
    if (metroTimer) {
      clearInterval(metroTimer);
      metroTimer = null;
    }
    beatDots.forEach((d) => d.classList.remove('active', 'accent'));
    btnMetroToggle.textContent = 'Start';
    btnMetroToggle.className = 'btn btn-primary';
  }

  btnMetroToggle.addEventListener('click', () => (metroTimer ? stopMetro() : startMetro()));
  btnBpmDown.addEventListener('click', () => setBpm(bpm - 5));
  btnBpmUp.addEventListener('click', () => setBpm(bpm + 5));
  bpmSliderEl.addEventListener('input', () => setBpm(Number(bpmSliderEl.value)));

  // Transcript Actions
  btnTxCopy.addEventListener('click', async () => {
    if (transcript.length === 0) return;
    const text = transcript
      .map((item) => {
        const meta = DRUM_META[item.instrument] || DRUM_META.snare;
        const extra =
          item.source === 'mic'
            ? `MIC | ${item.confidence}% | ${item.peakFreqHz} Hz | ${item.peakDb} dB`
            : item.source.toUpperCase();
        return `[${new Date(item.timestamp).toLocaleTimeString()}] ${meta.short} | ${extra}`;
      })
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      const old = btnTxCopy.textContent;
      btnTxCopy.textContent = 'Copied!';
      setTimeout(() => (btnTxCopy.textContent = old), 1400);
    } catch {
      // Ignore copy errors
    }
  });

  btnTxClear.addEventListener('click', () => {
    transcript = [];
    saveTranscript();
    renderTranscript();
  });

  // Side panel & Full Studio links
  if (btnSidePanel) {
    if (isSidePanel) {
      btnSidePanel.hidden = true;
    } else {
      btnSidePanel.addEventListener('click', () => {
        if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
          chrome.runtime.sendMessage({ type: 'DRUMSENSE_OPEN_SIDE_PANEL' });
          window.close();
        }
      });
    }
  }

  btnOpenStudio.addEventListener('click', (e) => {
    e.preventDefault();
    if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.create) {
      chrome.tabs.create({ url: DEFAULT_STUDIO_URL });
    } else {
      window.open(DEFAULT_STUDIO_URL, '_blank', 'noopener,noreferrer');
    }
  });

  window.addEventListener('beforeunload', () => {
    stopMetro();
    detector.stop();
  });

  loadState();
})();

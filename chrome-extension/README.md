# DrumSense Chrome Extension (Manifest V3)

A lightweight, offline-capable Chrome extension companion for **DrumSense** featuring:

- **Live Acoustic Drum Detection**: 2048-pt FFT Web Audio analysis identifying Kick, Snare, Closed/Open Hi-Hat, High/Low Tom, Crash, and Ride in real time with confidence %, peak Hz, and dB.
- **8-Pad Synthesized Drum Kit**: Click or play with keyboard shortcuts (`B`/`Space`, `S`/`D`, `H`, `O`, `T`, `Y`, `C`, `R`).
- **Sound Replace**: Trigger synthesized drum sounds from incoming mic hits.
- **BPM Metronome**: 40–220 BPM with accented beat 1.
- **Persistent Transcript History**: Saves up to 300 hits locally via `chrome.storage.local` with copy/clear controls and a live toolbar badge count.
- **Chrome Side Panel**: Keep DrumSense open beside YouTube drum lessons, backing tracks, or sheet music (`Alt+Shift+S`).

## Install Locally (Load Unpacked)

1. Open Google Chrome and go to `chrome://extensions`.
2. Turn on **Developer mode** (top-right toggle).
3. Click **Load unpacked**.
4. Select this `chrome-extension` folder (containing `manifest.json`).
5. Pin **DrumSense** from the Extensions puzzle menu in your toolbar.

## Shortcuts

- `Alt + Shift + D` — Open DrumSense Quick Deck popup
- `Alt + Shift + S` — Open DrumSense Side Panel
- `Space` / `B` Kick, `S` / `D` Snare, `H` Closed Hat, `O` Open Hat, `T` Hi Tom, `Y` Low Tom, `C` Crash, `R` Ride

## Microphone Tip

Chrome auto-closes popups during the first microphone permission prompt. If the popup shows a permission notice, click **Allow Microphone in Tab** once (or use the **Side Panel**), grant access, and you're set.

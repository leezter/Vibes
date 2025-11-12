# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Vibes is an offline browser-based DJ application built with vanilla JavaScript and the Web Audio API. It provides a two-deck mixer with advanced features like scratching, hot cues, waveform visualization, and BPM detection — all running entirely client-side with no server dependency beyond initial static file serving.

## Development Commands

### Starting the Development Server

```powershell
# Using npm scripts (recommended)
npm run dev

# Direct commands (alternatives)
npx http-server -c-1 -p 5173 .
python -m http.server 5173
```

The application runs at `http://localhost:5173` after starting the server.

### Important Notes
- The application is a Progressive Web App (PWA) with a service worker for offline functionality
- No build step required — uses native ES modules
- All processing happens client-side; no backend server needed beyond static file serving
- Works best in Chromium-based browsers; Firefox and Safari are also supported

## Architecture

### Core Audio System

The audio architecture uses a three-layer approach:

1. **AudioEngine** (`src/audio/AudioEngine.js`): Central audio context and master bus
   - Initializes AudioContext
   - Registers AudioWorklets (TimeWorklet, ScratchProcessor)
   - Manages master gain and output routing
   - Connects individual decks to master bus

2. **Deck** (`src/audio/Deck.js`): Per-deck audio player with advanced features
   - BufferSource-based playback with precise timing control
   - EQ chain: lowshelf (100Hz) → peaking (1kHz) → highshelf (10kHz) → lowpass filter
   - Dual-path audio: normal BufferSource playback + AudioWorklet-based scratch
   - Scratch system uses `scratchGain` to crossfade between BufferSource and worklet output
   - Implements complex cue behavior (main cue, temp cue, hold/release)
   - Hot cues (8 per deck)
   - Precise playback position tracking via `_playStartContextTime` and `_playStartTrackOffset`
   - Operation lock (`_opLock`) to serialize play/pause/seek operations and prevent race conditions

3. **AudioWorklets** (`src/audio/Worklets/`):
   - `ScratchProcessor.js`: Real-time sample-accurate scratching with variable playback rate
   - Supports "fling" gestures with exponential decay (physics-based vinyl simulation)
   - Handles buffer management and position tracking entirely in audio thread

### Deck Playback State Machine

The Deck class maintains precise playback state using:
- `playing`: boolean flag for current playback state
- `pausedAt`: track position when paused (in seconds)
- `_playStartContextTime`: AudioContext.currentTime when current source started
- `_playStartTrackOffset`: track position (seconds) corresponding to `_playStartContextTime`

Position calculation:
```javascript
if (playing) {
  position = _playStartTrackOffset + (ctx.currentTime - _playStartContextTime) * playbackRate
} else {
  position = pausedAt
}
```

### Scratch and Fling System

Scratching is implemented via an AudioWorklet that reads from an in-memory buffer:

1. **Scratch Start**:
   - Deck sends buffer data to worklet via `postMessage`
   - Worklet begins real-time playback at specified position/rate
   - `scratchGain` ramps up; normal source continues in background

2. **Scratch Move**:
   - UI calculates playback rate based on pointer/touch movement
   - Rate is sent to worklet, which adjusts sample playback speed

3. **Fling**:
   - When pointer is released with velocity, a "fling" command is sent
   - Worklet applies exponential decay: `rate(t) = rate₀ * e^(-t/τ)`
   - Optional resume after fling: deck can schedule BufferSource resume with crossfade
   - Forward fling (rate > 1.0): resumes at 1.0x when fling decays to normal speed
   - Backward fling (rate < 0): optionally uses acceleration ramp to smoothly transition to forward playback

4. **Early Resume Scheduling**:
   - For seamless transitions, deck pre-calculates when fling will decay to target rate
   - Schedules BufferSource start slightly before fling ends with crossfade overlap
   - Uses `resumeAtPositionWithAccelAt()` for precise timing

### UI Components

- **DeckUI** (`src/ui/components/DeckUI.js`): Main deck interface builder
  - Wires Deck instance to DOM
  - Implements pointer-based scratch detection (converts XY movement to angular velocity)
  - Manages fling gesture detection with configurable thresholds
  - Handles waveform canvas rendering
  - Connects to analysis worker for BPM/peak detection

- **Platter** (`src/ui/components/Platter.js`): Visual platter component
  - Animated rotating disk with grooves, strobe markers, spindle
  - Supports custom images (drag & drop onto platter)
  - Tonearm visualization
  - RPM-based or direct angle control

- **MixerUI** (`src/ui/components/MixerUI.js`): Crossfader and channel controls
  - Per-deck gain, EQ (3-band), filter knobs
  - Crossfader with curve control
  - Dual VU meters per deck (L/R channels)

### Analysis and Storage

- **AnalyzerWorker** (`src/analysis/AnalyzerWorker.js`): Web Worker for audio analysis
  - Runs off main thread to avoid UI blocking
  - Computes multi-scale waveform peaks for visualization
  - Simple BPM estimation via autocorrelation
  - Spectral flux calculation (onset detection stub)

- **IndexedDB Storage** (`src/storage/db.js`):
  - Caches analysis results per file (keyed by name/size/lastModified)
  - Stores track metadata
  - Reduces redundant analysis on reload

### Entry Point

- **main.js** (`src/main.js`): Application bootstrap
  - Initializes AudioEngine and UI components
  - Sets up global keyboard shortcuts (Space = play/pause, Q = cue, 1/2/9 = hot cues)
  - Registers service worker for PWA offline support
  - Creates debug panel with runtime-adjustable parameters:
    - `PRELOAD_LEAD`: audio thread preload time (default 16ms)
    - `CROSSFADE`: crossfade duration for scratch/source transitions (default 40ms)
    - Fling parameters: `minRate`, `minDegPerSec`, `tau`, `speedMult`
    - Scratch sensitivity: `sensitivity`, `maxRateBase`
    - Acceleration duration after fling

## Key Implementation Details

### Cue Behavior

The Deck implements complex cue semantics matching professional DJ equipment:

**When Playing:**
- Pressing cue button: sets temp cue at current position, immediately returns to it and plays
- Holding cue: continues playing from temp cue
- Releasing cue: returns to temp cue and pauses

**When Stopped:**
- Tapping cue: moves playhead to main cue (no playback)
- Holding cue (>180ms): starts playing from main cue
- Releasing during hold: stops and returns to main cue

### Timing Parameters

The deck uses two critical timing parameters accessible via debug panel:

- **PRELOAD_LEAD** (default 16ms): How far ahead to schedule BufferSource starts
  - Gives audio thread time to prepare
  - Too low: risk of audio glitches
  - Too high: increased latency

- **CROSSFADE** (default 40ms): Duration of gain ramps when switching between scratch and normal playback
  - Prevents clicks and pops
  - Smooth transitions between audio sources

### Operation Lock Pattern

To prevent race conditions during rapid user input, Deck uses an `_opLock` flag:
- Set at start of play/pause/seek operations
- Released after 8ms delay
- Debounce threshold: 40ms between actions
- Ensures only one operation modifies playback state at a time

### AudioWorklet Communication

The scratch worklet communicates bidirectionally via `MessagePort`:

**Main → Worklet:**
- `setBuffer`: sends Float32Array channels and sample rate
- `startScratch`: position (seconds) + initial playback rate
- `setPosition`: update position during scratch
- `setRate`: update playback rate during scratch
- `setHold`: pause sample advancement (scratch hold)
- `fling`: initiate exponential decay with rate₀ and τ
- `stopScratch`: terminate scratch session

**Worklet → Main:**
- `flingEnd`: notifies when fling has decayed below threshold, includes final position

## File Structure

```
/
├── index.html              # Main HTML shell
├── manifest.json           # PWA manifest
├── sw.js                   # Service worker for offline support
├── package.json            # Project metadata and scripts
├── styles/
│   └── app.css             # Global styles
└── src/
    ├── main.js             # Entry point, app bootstrap
    ├── audio/
    │   ├── AudioEngine.js  # Central audio context and routing
    │   ├── Deck.js         # Per-deck player logic (720 lines)
    │   └── Worklets/
    │       ├── Timeworklet.js
    │       └── ScratchProcessor.js
    ├── analysis/
    │   ├── peaks.js        # Waveform peak computation
    │   └── AnalyzerWorker.js
    ├── storage/
    │   └── db.js           # IndexedDB wrapper
    └── ui/
        └── components/
            ├── DeckUI.js   # Deck interface builder
            ├── Platter.js  # Platter visual component
            └── MixerUI.js  # Mixer interface
```

## Common Development Scenarios

### Adding New Audio Effects

1. Create filter/effect nodes in Deck constructor
2. Insert into signal chain: `source → [effects] → eqLow → ... → gain`
3. Add UI controls in DeckUI or MixerUI
4. Wire controls to deck methods that adjust node parameters

### Modifying Scratch Behavior

1. **UI-side gesture detection**: Edit pointer event handlers in `DeckUI.js` (lines ~60-200)
2. **Worklet-side sample playback**: Edit `ScratchProcessor.js` process() method
3. **Fling physics**: Adjust `FlingCfg` parameters via debug panel or in DeckUI defaults

### Debugging Audio Issues

1. Enable browser Web Audio debugging (Chrome DevTools → Performance)
2. Check console for `[Deck]`, `[AudioEngine]` debug logs
3. Use debug panel sliders to adjust timing parameters in real-time
4. Monitor `_playStartContextTime` and `getPosition()` for timing accuracy

### Working with AudioWorklets

- Worklets must be registered before creating AudioWorkletNodes
- Registration happens in `AudioEngine._maybeRegisterWorklet()`
- Worklet files cannot import ES modules; use self-contained code
- Communication is message-passing only (structured clones)
- AudioWorkletProcessor runs in audio rendering thread (real-time constraints)

## Browser Compatibility

- **Chrome/Edge**: Full support including AudioWorklets
- **Firefox**: Full support
- **Safari**: Supported; may require vendor prefixes for some Web Audio features
- **Mobile**: Touch events supported; performance varies by device

## Security and Privacy

- All audio processing is local; no data leaves the browser
- No analytics or tracking
- IndexedDB storage is domain-scoped
- Service worker caches only application shell, not user audio files

## Future Extension Points

The codebase includes scaffolding for future features:
- BPM sync engine (placeholder in Deck)
- Advanced time-stretching (pitch-independent tempo)
- MIDI controller mapping
- Tag parsing (ID3v2/ID3v1)
- Beatgrid quantization
- Loop controls
- Effects (reverb, delay, etc.)

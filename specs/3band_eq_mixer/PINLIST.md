# Pinned Files: 3-Band EQ Implementation

## Overview
This document tracks the critical files that must be kept in context during EQ implementation. These files are either modification targets, integration points, or reference implementations for patterns to follow.

---

## Primary Implementation Targets

### 1. src/audio/Deck.js (720 lines)
**Why Critical**: Core implementation target containing existing EQ nodes

**Key Sections**:
- Lines 19-43: Current EQ initialization (lowshelf, peaking, highshelf filters)
  - `this.eqLow/Mid/High` BiquadFilterNode instances
  - Current frequencies: 100 Hz, 1 kHz, 10 kHz
  - Signal chain: eqLow → eqMid → eqHigh → filter → gain
  
- Lines 714-715: setEQ() method for gain control
  - Direct value assignment (no smoothing)
  - Need to replace with AudioParam automation

- Lines 157-223: Scratch node setup and buffer management
  - Shows integration pattern for AudioWorklet
  - EQ must not interfere with scratch crossfades

- Lines 407-555: Play/pause/resume methods with timing logic
  - Operation lock pattern (_opLock) to prevent race conditions
  - EQ parameter updates must respect this pattern

**Modifications Needed**:
- Replace basic BiquadFilter setup with EQProcessor class
- Add parameter smoothing to setEQ() method
- Implement mode switching (Classic/Isolator)
- Add cascaded filters for Isolator mode

---

### 2. src/ui/components/MixerUI.js (214 lines)
**Why Critical**: UI integration point for EQ knobs

**Key Sections**:
- Lines 8-49: createKnob() component factory
  - Pointer drag tracking (lines 26-28: sensitivity -0.004 vertical, +0.001 horizontal)
  - Center detent snap logic (line 30: within ±2% range)
  - Keyboard navigation (lines 36-39: arrow keys ±0.01 step)
  - Pattern to extend for EQ-specific knobs

- Lines 68-78: Current EQ knob placeholders
  - Inert knobs labeled HI/MID/LOW
  - Need to wire onChange callbacks to Deck.setEQ()
  - Add dB taper mapping and visual feedback

- Lines 52-63: Fader/gain state management pattern
  - Shows how to connect UI state to audio engine
  - Replicate for EQ with smoothing

**Modifications Needed**:
- Extend createKnob() for EQ variant with:
  - dB range mapping (−12 to +12 Classic, −∞ to +6 Isolator)
  - Frequency band color coding (Low=blue, Mid=yellow, Hi=red)
  - Kill state visual indicator
  - dB value tooltip
  
- Add mode toggle UI component
- Wire knobs to Deck.setEQ() with proper dB conversion

---

## Reference Implementation Patterns

### 3. src/ui/components/DeckUI.js (785 lines)
**Why Critical**: Reference for advanced pointer interaction and debug UI

**Key Sections**:
- Lines 60-318: Platter drag interaction with scratch
  - Advanced pointer tracking with acceleration
  - Fling gesture detection (lines 294-310)
  - Pattern for smooth UI ↔ audio parameter updates

- Lines 79-90: Debug parameter exposure via window.VibesDebugFling
  - Shows pattern for runtime-adjustable parameters
  - Can replicate for EQ debug knobs (smoothing time, Q values)

**Why Reference Only**:
- No direct modifications needed
- Use as pattern for:
  - Smooth parameter interpolation
  - Debug panel integration
  - Advanced gesture handling (if adding +/− buttons for mobile)

---

### 4. src/audio/AudioEngine.js (55 lines)
**Why Critical**: AudioContext initialization and lifecycle

**Key Sections**:
- Lines 14-26: AudioContext initialization
  - Sample rate detection (browser chooses best rate)
  - Master gain setup
  - Shows where to detect sample rate changes (if needed)

- Lines 28-45: AudioWorklet registration pattern
  - Used for ScratchProcessor
  - Reference if implementing custom EQ worklet (fallback for zipper noise)

**Modifications Needed**:
- None expected (unless implementing custom AudioWorklet for parameter smoothing)
- May need to add sample rate change detection (low priority)

---

## Testing & Documentation

### 5. src/analysis/AnalyzerWorker.js (expected, not fully reviewed)
**Why Critical**: Web Worker pattern for off-thread processing

**Potential Use**:
- Extend for automated EQ testing (null tests, frequency response)
- Run heavy DSP validation without blocking main thread
- Generate test reports (THD+N, frequency accuracy)

**Modifications Needed** (Phase 6):
- Add EQ test harness using OfflineAudioContext
- Implement automated test suite (null, sweep, kill effectiveness)

---

### 6. CLAUDE.md (architecture documentation)
**Why Critical**: Project documentation requiring updates

**Key Sections**:
- Lines 22-93: Audio architecture overview
  - Currently documents basic EQ (lines 35-38)
  - Need to expand with:
    - New EQProcessor class architecture
    - Parameter smoothing implementation
    - Classic vs Isolator mode behavior
    - Performance characteristics (CPU usage, latency)

**Modifications Needed** (Phase 6):
- Add detailed EQ implementation section
- Document filter topology choices (TPT/SVF vs RBJ)
- Explain parameter smoothing strategy
- Update signal chain diagrams

---

## Supporting Files

### 7. styles/app.css (142 lines)
**Why Relevant**: Visual styling for knobs and UI elements

**Key Sections**:
- Lines 4-13: CSS color variables
  - Use for EQ band color coding
  - May need new variables for kill indicator (--danger-red)

- Lines 68-73: Knob styling
  - Diameter, rotation transform, visual appearance
  - May need EQ-specific variants with dB tick marks

- Lines 137-141: Responsive breakpoints
  - Ensure EQ knobs remain usable at 768px (tablet) and 320px (mobile)

**Modifications Needed**:
- Add EQ-specific CSS classes (.eq-knob-low/mid/hi)
- Style mode toggle button
- Add kill indicator animation (red glow/pulse)

---

### 8. index.html (expected location)
**Why Relevant**: Semantic HTML structure and accessibility

**Potential Modifications**:
- Verify mixer section has proper ARIA roles
- May add mode toggle outside mixer section (settings panel)
- Ensure semantic HTML for screen reader compatibility

---

## File Priority for Context Windows

**Phase 2 (DSP POC)**:
1. src/audio/Deck.js (primary modification target)
2. src/audio/AudioEngine.js (reference for AudioContext)
3. src/ui/components/MixerUI.js (UI integration point)

**Phase 3 (Full DSP)**:
1. src/audio/Deck.js (continued implementation)
2. src/audio/AudioEngine.js (sample rate handling)

**Phase 4 (UI Enhancement)**:
1. src/ui/components/MixerUI.js (primary modification target)
2. styles/app.css (visual styling)
3. src/ui/components/DeckUI.js (reference for advanced interactions)

**Phase 5 (Isolator Mode)**:
1. src/audio/Deck.js (cascaded filter topology)
2. src/ui/components/MixerUI.js (mode toggle UI)

**Phase 6 (Polish)**:
1. CLAUDE.md (documentation updates)
2. src/analysis/AnalyzerWorker.js (automated testing)
3. All primary files for final review

---

## New Files to Create

**Phase 2**:
- `/src/audio/EQProcessor.js` (new) - Encapsulated 3-band EQ class
- `/src/audio/__tests__/EQProcessor.test.js` (new) - Automated test suite

**Phase 4**:
- `/src/ui/components/EQKnob.js` (optional) - Specialized knob component if createKnob() extension becomes too complex

**Phase 6**:
- `/docs/EQ_IMPLEMENTATION.md` (optional) - Detailed technical documentation for future reference

# Problem Definition: High-Quality 3-Band EQ

## Background
The Vibes DJ application currently has basic 3-band EQ implemented using BiquadFilter nodes with minimal configuration (src/audio/Deck.js lines 19-38). The existing EQ:
- Uses default frequency centers and Q values
- Has simple linear gain control (no dB mapping)
- Lacks parameter smoothing (potential zipper noise)
- No "kill" functionality for isolator-style mixing
- No visual feedback for EQ state

Professional DJ mixers provide sophisticated EQ with:
- Perceptual dB scaling with center detents
- Two modes: Classic (gentle tone-shaping) and Isolator (aggressive filtering with kill capability)
- Smooth, artifact-free parameter changes
- Precise visual feedback (dB values, kill indicators)

## Problem Statement
Upgrade the per-deck EQ system to production-grade quality with real-time safe DSP, smooth parameter changes (no zipper noise), professional frequency/Q tuning, dual mode operation (Classic/Isolator), and polished tactile UI controls that match the expectations of experienced DJs.

## In Scope / Out of Scope

### In Scope
- **DSP Enhancement**:
  - Implement parameter smoothing with ~20ms time constant
  - Choose and implement TPT/SVF or RBJ biquad topology
  - Tune frequency centers and Q values for professional sound
  - Add Isolator mode with −80 dB kill capability
  
- **UI/UX**:
  - Perceptual dB taper mapping (0.5 → 0 dB center detent)
  - Visual feedback (tooltips, dB labels, kill indicators)
  - Mode toggle (Classic ↔ Isolator)
  - Tactile knob feel (center detent snap, smooth rotation)
  
- **Two Modes**:
  - Classic: ±12 dB range, gentle Q (0.7-0.9)
  - Isolator: −∞ to +6 dB, steep response, kill functionality
  
- **Performance**:
  - Zero added latency (IIR filters only)
  - Real-time safe (no allocations in audio callback)
  - Sample-rate aware (44.1-192 kHz stability)
  - 60 FPS UI updates during interaction

### Out of Scope
- Advanced features (graphic EQ, spectral analyzer, auto-EQ)
- Preset system (may be added later)
- MIDI controller mapping (separate feature)
- Multi-band dynamics/compression
- Offline processing or rendering

## Constraints / Requirements

### Technical Constraints
- **Web Audio API limitations**: Must work within browser audio context constraints
- **Real-time processing**: Audio callback cannot allocate memory or block
- **Sample rate variability**: Must handle 44.1, 48, 96, 192 kHz contexts
- **Browser compatibility**: Chrome, Firefox, Safari (desktop + mobile)
- **No external DSP libraries**: Keep codebase lightweight (native Web Audio API preferred)

### Performance Requirements
- **CPU usage**: <0.5% per stereo channel @ 48 kHz on modest hardware
- **Latency**: Zero added latency (IIR only)
- **UI responsiveness**: <10ms perceived lag from knob drag to visual update
- **Frame rate**: Maintain 60 FPS during knob interaction
- **Audio quality**: No zipper noise, artifacts ≤−80 dBFS

### Audio Quality Requirements
- **Frequency accuracy**: ±5% of specified center frequencies
- **Gain accuracy**: ±0.5 dB of target gain
- **Kill effectiveness**: ≤−80 dB attenuation in Isolator mode
- **Transparency**: At 0 dB (all bands), null test within −120 dBFS
- **Stability**: No oscillation or denormals at extreme settings

### UX Requirements
- **Precision control**: Ability to dial in ±0.5 dB adjustments
- **Center detent feel**: Obvious 0 dB position without being obtrusive
- **Mode clarity**: Immediately obvious which mode is active
- **Safety**: Prevent accidental kills during performance
- **Accessibility**: Keyboard navigable, screen reader compatible

## Success Criteria

### Must-Have (Critical Success Factors)
✅ **Audio Quality**:
- Turning any knob produces audible, musical change with no clicks
- Classic mode: ±12 dB effective, gentle Q, transparent tone-shaping
- Isolator mode: effectively mutes target band at minimum (≤−80 dB)
- No zipper noise during parameter changes (artifacts ≤−80 dBFS)

✅ **Performance**:
- Zero added latency (report 0 to AudioContext)
- Stable at all supported sample rates (44.1-192 kHz)
- CPU usage <0.5% per stereo channel @ 48 kHz
- 60 FPS UI maintained during knob interaction

✅ **UX**:
- Knobs respond instantly (<10ms perceived latency)
- Center detent at 0 dB is obvious and feels natural
- dB value visible during interaction
- Mode toggle is clear and prevents accidental switches

### Should-Have (Quality Indicators)
- Can dial in ±0.5 dB adjustments consistently
- Works identically on Chrome, Firefox, Safari
- Touch device support with precision control
- Visual EQ state feedback (color zones, kill indicators)
- Smooth coefficient updates without clicks

### Could-Have (Nice to Have)
- EQ curve visualizer (real-time frequency response)
- User-saved presets with quick-load
- A/B comparison (bypass toggle)
- Haptic feedback on mobile devices
- Visual headroom meter post-EQ

## Current Hypotheses / Ideas

### DSP Approach
**Hypothesis**: TPT/SVF (Zavalishin) topology will provide better modulation stability and smoother parameter changes than RBJ biquads.

**Reasoning**: 
- TPT filters are designed for time-varying parameters
- Numerically more robust at extreme settings
- Used in professional VST plugins

**Alternative**: RBJ biquads with careful coefficient smoothing could work, but requires more edge case handling.

### UI Architecture
**Hypothesis**: Hybrid SVG + Canvas knob component will balance development ease with performance.

**Reasoning**:
- SVG for static structure (easy to style, accessible)
- Canvas for dynamic visual feedback (smooth animations)
- Best of both approaches

**Alternative**: Pure Canvas for maximum performance, or pure SVG for simplicity.

### Parameter Smoothing
**Hypothesis**: Exponential one-pole smoother with 20ms time constant will eliminate zipper noise without audible lag.

**Reasoning**:
- 20ms is fast enough to feel instant but slow enough to smooth clicks
- One-pole is computationally cheap
- Can run per-parameter in JavaScript or use AudioParam automation

**Alternative**: AudioParam `setTargetAtTime()` with native smoothing (less control but browser-optimized).

### Isolator Kill Mode
**Hypothesis**: Cascading two identical filters per band will achieve −80 dB attenuation without numerical instability.

**Reasoning**:
- 2× shelf/bell gives ~40 dB each = 80 dB total
- Avoids extreme Q values that could cause instability
- Computationally acceptable (<1% CPU increase)

**Alternative**: Single filter with very high Q (risky, may oscillate or denormal).

# Risk Assessment: 3-Band EQ Implementation

## High Severity Risks

### R1: Zipper Noise with Native BiquadFilterNode
**Severity**: High | **Probability**: Medium | **Owner**: Backend/DSP

**Description**: 
AudioParam.setTargetAtTime() may not provide sufficient smoothing for rapid knob movements, resulting in audible clicks or zipper noise. Web Audio spec guarantees "smooth" updates but doesn't specify time constant or algorithm.

**Impact**: 
- Fails "no zipper noise" success criterion
- Degrades audio quality, making app unusable for professional DJs
- User complaints about clicks/pops during mixing

**Early Detection**:
- Phase 2 POC specifically tests this with sine wave + gain sweep
- Automated THD+N measurement (target: <0.01% / -80 dBFS)

**Mitigation Strategy**:
1. **Early validation**: Test in Phase 2 with multiple browsers
2. **Alternative approaches**: Try exponentialRampToValueAtTime() vs setTargetAtTime()
3. **Fallback plan**: Implement custom AudioWorkletProcessor with one-pole smoother
4. **Cross-browser testing**: Different implementations may have different smoothing quality

**Contingency Plan**: 
If native smoothing fails, budget +2 days for custom AudioWorklet implementation with explicit exponential smoother.

---

### R2: dB-to-Gain Conversion Mismatch (Frontend ↔ Backend)
**Severity**: High | **Probability**: High | **Owner**: Frontend + Backend

**Description**: 
Frontend knob sends dB values (−12 to +12), but audio engine expects specific units. Mismatched units could cause incorrect filtering, clipping, or silent output.

**Impact**: 
- EQ doesn't work at all or produces wrong frequency response
- User confusion when knob position doesn't match audible effect
- Potential clipping if linear gain miscalculated

**Early Detection**:
- Unit tests for dB ↔ linear conversion utility
- Integration test: set knob to +6 dB, measure actual filter gain

**Mitigation Strategy**:
1. **Clear API contract**: Define setEQBand(band, dB) where backend handles all conversion
2. **JSDoc param types**: Document expected units (e.g., @param {number} dB - decibels, not linear)
3. **Edge case unit tests**: Test −∞, 0 dB, +12 dB, fractional values
4. **Visual validation**: Display filter.gain.value in debug panel to verify conversion

**Contingency Plan**: 
Create conversion utility module shared by frontend and backend to ensure consistency.

---

## Medium Severity Risks

### R3: Knob Drag Performance on Low-End Devices
**Severity**: Medium | **Probability**: Medium | **Owner**: Frontend

**Description**: 
High-frequency pointer events (60+ Hz) during drag may cause frame drops on older mobile devices (Android 4.x era, iPhone 6), making rotation feel sluggish.

**Impact**: 
- Poor UX on budget devices
- Knob rotation lags behind finger movement
- User perception of app being "broken" on older hardware

**Early Detection**:
- Frame rate measurement during knob drag (target: ≥55 FPS)
- Test on iPhone SE 2020, mid-range Android device

**Mitigation Strategy**:
1. **Throttle updates**: Use requestAnimationFrame (max 60 Hz) instead of raw pointer events
2. **Debounce audio updates**: Send to audio engine max 30 times/sec (30ms intervals)
3. **Performance budget**: Profile on target devices early (Phase 4)
4. **CSS optimization**: Use will-change, transform-only animations

**Contingency Plan**: 
Add "Low-End Device Mode" that reduces visual update rate to 30 FPS if performance issues persist.

---

### R4: Detent Snap Feels "Sticky" for Kill Transitions
**Severity**: Medium | **Probability**: Medium | **Owner**: Frontend

**Description**: 
When dragging from −6 dB toward −∞ kill in Isolator mode, the 0 dB detent (if reused) could interfere, or lack of detent at kill point feels imprecise.

**Impact**: 
- DJs overshoot or undershoot kill position
- Frustrating UX requiring multiple attempts to hit −∞
- Accidental kills when trying to cut to −6 dB

**Early Detection**:
- User testing with beta DJs in Phase 4-5
- Measure "time to kill" and "kill accuracy" metrics

**Mitigation Strategy**:
1. **Mode-specific detents**: Classic (0 dB only), Isolator (0 dB + magnetic snap at −∞)
2. **Adjustable snap threshold**: Expose in debug panel for A/B testing
3. **Visual feedback**: Clear indicator when approaching kill zone (red glow)
4. **Hold-to-kill**: Require 200ms hold at minimum before killing (optional safety)

**Contingency Plan**: 
Provide user preference toggle: "Snap to Kill" (on/off) in settings.

---

### R5: CPU Budget Exceeded on Low-End Hardware
**Severity**: Medium | **Probability**: Low | **Owner**: Backend/DSP

**Description**: 
Cascaded filters for Isolator mode (12 total BiquadFilterNode instances across 2 decks) may exceed 0.5% CPU budget per channel on older hardware or mobile devices.

**Impact**: 
- Audio dropouts, buffer underruns
- Poor user experience on mid-range devices
- Negative reviews citing performance issues

**Early Detection**:
- CPU profiling in Phase 2 POC on baseline hardware (Intel i5-8250U)
- Test on Chromebook and mid-range Android device in Phase 5

**Mitigation Strategy**:
1. **Measure early**: Phase 2 includes CPU profiling on baseline hardware
2. **Adaptive quality**: Provide "Low CPU Mode" that disables cascading (single filter, −60 dB kill)
3. **Lazy initialization**: Only instantiate Isolator filters when mode is active
4. **Browser optimization**: Rely on SIMD-accelerated BiquadFilterNode implementations

**Contingency Plan**: 
If CPU exceeds budget, simplify Isolator to single-filter topology with −60 dB kill (acceptable for most users).

---

### R6: Scratch System Phase Cancellation with EQ Active
**Severity**: Medium | **Probability**: Low | **Owner**: Backend/DSP

**Description**: 
Deck uses dual-path audio (BufferSource + ScratchProcessor worklet). If EQ is positioned differently in each path, phase differences could cause artifacts during crossfades.

**Impact**: 
- Audible clicks/pops during scratch engage/disengage
- Nullifies smooth crossfade implementation (Deck.js lines 419-450)
- Degrades core DJ scratch feature

**Early Detection**:
- Verify current signal topology (both paths → eqLow) ✓ Already correct!
- Phase 2 includes scratch engagement test with EQ active
- Oscilloscope validation of crossfade region

**Mitigation Strategy**:
1. **Preserve topology**: Do not modify signal routing (EQ remains upstream of both paths)
2. **Phase-matched coefficients**: Ensure cascaded filters in Isolator use identical settings
3. **Crossfade testing**: Automated test with scratch + EQ active
4. **Increase crossfade duration**: Extend from 40ms to 60ms if phase settling needed

**Contingency Plan**: 
If phase issues arise, increase CROSSFADE parameter or add all-pass filter for phase compensation.

---

## Low Severity Risks

### R7: Accessibility - Screen Reader Verbosity
**Severity**: Low | **Probability**: Medium | **Owner**: Frontend

**Description**: 
Rapidly changing aria-valuenow during drag may flood screen reader users with announcements ("Low -3.2 dB, Low -3.5 dB..."), causing poor UX.

**Impact**: 
- Annoying for screen reader users
- WCAG 2.1 AA compliance concerns
- Poor accessibility reviews

**Mitigation Strategy**:
1. **Debounce announcements**: Only announce value on drag end (pointerup), not during move
2. **Use aria-live="polite"**: Prevents interruption of other announcements
3. **500ms debounce**: If announcing during drag, debounce to max 2 Hz
4. **Test with NVDA/JAWS**: Validate with actual screen readers

**Contingency Plan**: 
Provide "Reduced Announcements" accessibility preference.

---

### R8: AudioContext Sample Rate Changes Mid-Session
**Severity**: Low | **Probability**: Very Low | **Owner**: Backend/DSP

**Description**: 
If user changes audio device (e.g., switches from speakers to headphones), browser may create new AudioContext with different sample rate. Filter coefficients are sample-rate dependent.

**Impact**: 
- EQ frequency centers shift, Q values change
- Poor audio quality until page reload
- User confusion about "broken" EQ

**Mitigation Strategy**:
1. **Dynamic recomputation**: Calculate coefficients as function of ctx.sampleRate
2. **Test at multiple rates**: Phase 2 includes 44.1, 48, 96, 192 kHz validation
3. **Detect rate changes**: Monitor AudioContext.sampleRate (if API supports)
4. **Document limitation**: If unsupported, document "restart app if switching devices"

**Contingency Plan**: 
Low impact - most users don't change devices mid-session; document workaround if needed.

---

### R9: Mode Switch Confusion (Classic ↔ Isolator)
**Severity**: Low | **Probability**: Low | **Owner**: Frontend

**Description**: 
User switches Classic→Isolator mid-set, suddenly has −∞ capability, panics or accidentally kills audio during performance.

**Impact**: 
- Embarrassing audio dropouts during live set
- User blames app for "bug"
- Negative reviews

**Mitigation Strategy**:
1. **Large visual warning**: Modal or toast notification when switching modes
2. **Preserve dB values**: Knobs maintain dB positions, not rotation angles
3. **Require confirmation**: "Switch to Isolator mode with KILL capability?"
4. **Visual mode indicator**: Obvious badge/LED showing active mode

**Contingency Plan**: 
Add "Lock Mode" preference that disables mode switching during playback.

---

## Risk Summary Matrix

| Risk ID | Description | Severity | Probability | Phase | Mitigation Owner |
|---------|-------------|----------|-------------|-------|------------------|
| R1 | Zipper noise | High | Medium | 2 | Backend/DSP |
| R2 | dB conversion mismatch | High | High | 3 | Frontend + Backend |
| R3 | Drag performance | Medium | Medium | 4 | Frontend |
| R4 | Detent feel | Medium | Medium | 4-5 | Frontend |
| R5 | CPU budget | Medium | Low | 2, 5 | Backend/DSP |
| R6 | Phase cancellation | Medium | Low | 2 | Backend/DSP |
| R7 | Screen reader verbosity | Low | Medium | 4 | Frontend |
| R8 | Sample rate changes | Low | Very Low | 2 | Backend/DSP |
| R9 | Mode switch confusion | Low | Low | 5 | Frontend |

---

## Risk Mitigation Schedule

**Phase 2 (POC)**:
- Test R1 (zipper noise) with automated THD+N measurement
- Profile R5 (CPU usage) on baseline hardware
- Validate R6 (phase cancellation) with scratch test
- Verify R8 (sample rate) stability at multiple rates

**Phase 3 (Full DSP)**:
- Address R2 (dB conversion) with unit tests and integration tests

**Phase 4 (UI)**:
- Test R3 (drag performance) on target mobile devices
- Validate R4 (detent feel) with beta users
- Verify R7 (screen reader) with NVDA/JAWS

**Phase 5 (Isolator)**:
- Confirm R5 (CPU) with cascaded filters
- Test R9 (mode confusion) with user testing

**Phase 6 (Polish)**:
- Final validation of all risks
- Document any residual risks in CLAUDE.md

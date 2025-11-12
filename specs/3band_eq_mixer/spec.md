# Spec: High-Quality 3-Band EQ for Mixer

## Metadata
- **Created**: 2025-11-12
- **Status**: Draft → Ready for Review
- **Current Phase**: Specification Complete
- **Last Updated**: 2025-11-12

## Quick Links
- [PROBLEM.md](./PROBLEM.md) - Problem definition and requirements
- [PLAN.md](./PLAN.md) - Execution plan and tasks
- [SPECIALISTS.md](./SPECIALISTS.md) - Specialist consultations
- [RISKS.md](./RISKS.md) - Known risks and mitigations
- [PINLIST.md](./PINLIST.md) - Files to track

## Overview
Production-grade 3-band equalizer (LOW/MID/HI) for the Vibes DJ mixer with two modes: Classic (±12 dB, gentle Q for musical tone-shaping) and Isolator (−∞ to +6 dB with steep "kill" functionality). Implements smooth parameter changes via exponential smoothing, real-time safe DSP, and polished UI/UX with tactile knob controls and visual feedback.

**Architecture Note**: Implementation will extend the existing Deck signal chain (Deck.js lines 34-43: source → eqLow → eqMid → eqHigh → filter → gain) with upgraded BiquadFilter nodes featuring coefficient smoothing and dual-mode topologies. The EQ must integrate seamlessly with the existing AudioWorklet-based scratch system without introducing latency or glitches during crossfades.

## Current Status
**Phase**: ✅ Phase 2 Complete → Awaiting Manual Validation

**Completed**:
- ✅ Phase 1: Specification complete with all critical decisions made
- ✅ Phase 2 (DSP POC): LOW band implementation with parameter smoothing
  - dB conversion utility (dbToLinear function)
  - LOW frequency updated to 250 Hz (professional standard)
  - AudioParam smoothing with 20ms time constant
  - Estimated CPU: ~0.05% per channel (well within budget)
  - Documentation: Implementation report, test notes, quick test guide

**Awaiting**:
- Manual testing (5 min) - See `specs/3band_eq_mixer/QUICK_TEST.md`
- User approval to proceed to Phase 3

**Next Steps** (Phase 3):
1. Extend DSP to MID and HI bands
2. Tune Q values for musical response
3. Verify combined frequency response
4. Measure actual CPU usage with all three bands

## Key Decisions

### Critical Decisions (Made for Phase 2+)

**DSP Implementation** (Backend/Audio):
- [x] **Filter Topology**: ✅ **RBJ biquads with native BiquadFilterNode**
  - Rationale: Simpler implementation, leverage browser optimization, validate with null tests before considering custom worklet

- [x] **Coefficient Update Strategy**: ✅ **AudioParam.setTargetAtTime() with 20ms time constant**
  - Rationale: Native browser smoothing, less code complexity, test early for zipper noise (Phase 2 POC will validate)

- [x] **Isolator Kill Mode**: ✅ **Cascaded filters (2× BiquadFilterNode per band)**
  - Rationale: Achieves −80 dB kill without extreme Q values, musically pleasing slope, acceptable CPU cost

**UI/UX Design** (Frontend):
- [x] **Knob Component Architecture**: ✅ **Hybrid SVG + Canvas**
  - Rationale: SVG for accessible structure, Canvas for smooth real-time visual feedback, best balance

- [x] **Center Detent Threshold**: ✅ **±0.5 dB snap with runtime adjustment**
  - Rationale: Professional precision, expose in debug panel for fine-tuning during Phase 4

- [x] **Mode Toggle Placement**: ✅ **Per-channel toggle button on mixer strip**
  - Rationale: Independent deck control, clear visual association with EQ knobs

### Secondary Decisions (Can defer to later phases)

**Performance**:
- [ ] Adaptive quality modes for low-end hardware
- [ ] SIMD optimization (browser handles this automatically for BiquadFilterNode)

**Features**:
- [ ] EQ curve visualizer (real-time frequency response graph)
- [ ] User-saved presets with quick-load buttons
- [ ] A/B comparison bypass toggle

## Dependencies

### Technical Dependencies
**Existing Code**:
- ✅ Deck class with BiquadFilter nodes (src/audio/Deck.js lines 19-43)
- ✅ AudioContext and signal chain infrastructure (src/audio/AudioEngine.js)
- ✅ Mixer UI components with knob factory (src/ui/components/MixerUI.js)
- ✅ Web Audio API support (BiquadFilterNode, AudioParam)

**Browser APIs**:
- Web Audio API (BiquadFilterNode, AudioParam automation)
- Pointer Events API (for drag tracking)
- Canvas/SVG rendering APIs
- ARIA attributes (for accessibility)

**Integration Points**:
- AudioContext state management (suspend/resume handling)
- Scratch system interaction (dual-path audio must remain phase-aligned)
- Real-time safety constraints (no allocations in audio callback)
- Performance budget (total <0.5% CPU per stereo channel @ 48 kHz)

### Expertise Dependencies
**Required**:
- Audio DSP knowledge (filter coefficient computation, parameter smoothing)
- Web Audio API proficiency (BiquadFilterNode, AudioParam automation)
- Canvas/SVG rendering (for custom knob components)
- Accessibility expertise (WCAG 2.1 AA compliance)

**Optional but Recommended**:
- Audio engineer validation (frequency/Q tuning, professional sound)
- UX designer beta testing (knob feel, mode switching UX)

## Documents in This Spec

### Core Documents
- **spec.md** (this file) - Specification index and overview
- **PROBLEM.md** - Problem definition, constraints, success criteria (comprehensive)
- **PLAN.md** - 6-phase execution plan with tasks and DoD

### Supporting Documents
- **SPECIALISTS.md** - Record of specialist consultations and recommendations
- **RISKS.md** - 9 identified risks (2 high, 4 medium, 3 low severity) with mitigations
- **PINLIST.md** - 8 critical files for context efficiency

### Seed Notes
- **2025-11-12_seed_046d.md** - Initial brainstorming ideas and questions

### Task Files
None yet - will be created during Phase 2 (POC) implementation.

## Risk Summary

**High Severity**:
- R1: Zipper noise with native BiquadFilterNode (test early in Phase 2)
- R2: dB-to-gain conversion mismatch (unit tests + API contract)

**Medium Severity**:
- R3: Knob drag performance on low-end devices (throttle updates)
- R4: Detent snap feels sticky (mode-specific detents)
- R5: CPU budget exceeded (adaptive quality modes)
- R6: Scratch system phase cancellation (verify topology, already correct)

**Low Severity**:
- R7: Screen reader verbosity (debounce announcements)
- R8: Sample rate changes (dynamic coefficient recomputation)
- R9: Mode switch confusion (visual warnings)

See [RISKS.md](./RISKS.md) for detailed mitigation strategies.

## Success Criteria Highlights

**Must-Have (Critical)**:
- ✅ No zipper noise (artifacts ≤−80 dBFS)
- ✅ Classic mode: ±12 dB, gentle Q, transparent
- ✅ Isolator mode: ≤−80 dB kill at minimum
- ✅ Zero added latency
- ✅ <0.5% CPU per stereo channel @ 48 kHz
- ✅ 60 FPS UI during interaction

**Should-Have (Quality)**:
- ±0.5 dB precision control
- Cross-browser compatibility (Chrome, Firefox, Safari)
- Touch device support
- Visual EQ state feedback

**Could-Have (Nice to Have)**:
- EQ curve visualizer
- User presets
- A/B comparison
- Haptic feedback (mobile)

See [PROBLEM.md](./PROBLEM.md) for complete success criteria.

## Implementation Phases

1. **Phase 1: Planning & Design** ✅ Complete
2. **Phase 2: DSP Proof of Concept** (Next) - LOW band only, Classic mode
3. **Phase 3: Full DSP Implementation** - All three bands, Classic mode
4. **Phase 4: UI/UX Enhancement** - Knob component, visual feedback
5. **Phase 5: Isolator Mode** - Kill functionality, mode toggle
6. **Phase 6: Polish & Optimization** - Testing, documentation, refinement

See [PLAN.md](./PLAN.md) for detailed phase breakdown and DoD.

## History
- 2025-11-12: Specification created
- 2025-11-12: Frontend specialist consultation complete
- 2025-11-12: Backend/Audio DSP specialist consultation complete
- 2025-11-12: Core documents finalized (PROBLEM, PLAN, RISKS, PINLIST, SPECIALISTS)
- 2025-11-12: Specification marked ready for review
- 2025-11-12: ✅ Phase 1 Complete - All critical decisions made
- 2025-11-12: ✅ Phase 2 Complete - LOW band DSP POC implemented with parameter smoothing
  - Implementation: dbToLinear() utility, 250 Hz lowshelf, setTargetAtTime() smoothing
  - Documentation: 3 comprehensive guides (implementation report, test notes, quick test)
  - Status: Awaiting manual validation before Phase 3

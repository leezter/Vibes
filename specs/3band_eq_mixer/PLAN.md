# Execution Plan: 3-Band EQ Implementation

## Current Goal
Implement production-grade 3-band EQ (LOW/MID/HI) for Vibes DJ mixer with two modes (Classic/Isolator), smooth parameter changes, and professional UI/UX.

## Strategy
**Phased implementation** starting with DSP core, then UI enhancement, then advanced features:

1. **Phase 1**: DSP foundation (Classic mode only, single band POC)
2. **Phase 2**: Full DSP implementation (all three bands, parameter smoothing)
3. **Phase 3**: UI/UX enhancement (knob component, visual feedback)
4. **Phase 4**: Isolator mode and kill functionality
5. **Phase 5**: Polish and optimization

**Risk mitigation**: Start with minimal viable implementation (Classic mode), validate audio quality and performance, then add complexity.

## Phase Breakdown

### Phase 1: Planning & Design ✓ (Current)
**Objective**: Complete specification and gather specialist input

**Definition of Done**:
- [x] PROBLEM.md finalized
- [x] Specialist consultations complete (Frontend + Backend/Audio)
- [ ] RISKS.md created with identified risks
- [ ] PINLIST.md created with key files
- [ ] Success criteria defined and measurable
- [ ] DSP approach chosen (TPT/SVF vs RBJ)

**Tasks**:
- [x] Create specification structure
- [x] Consult frontend specialist for UI/UX guidance
- [x] Consult backend/audio specialist for DSP architecture
- [ ] Document risks and mitigation strategies
- [ ] Identify files to pin for context efficiency

### Phase 2: DSP Proof of Concept
**Objective**: Validate DSP approach with single-band LOW EQ in Classic mode

**Definition of Done**:
- [ ] LOW band shelf filter implemented with chosen topology
- [ ] Parameter smoothing working (no zipper noise)
- [ ] dB mapping function implemented and tested
- [ ] Null test passes at 0 dB (within −120 dBFS)
- [ ] Sample rate stability verified (44.1, 48, 96 kHz)
- [ ] CPU usage measured and within budget

**Tasks**:
- [ ] Implement chosen filter topology (TPT/SVF or RBJ)
- [ ] Create parameter smoothing utility (exponential one-pole)
- [ ] Add dB-to-linear conversion with perceptual taper
- [ ] Test on multiple sample rates
- [ ] Measure CPU usage and optimize if needed
- [ ] Create audio test harness (sine sweep, null test)

### Phase 3: Full DSP Implementation (Classic Mode)
**Objective**: Extend to all three bands with proper frequency/Q tuning

**Definition of Done**:
- [ ] LOW (250 Hz shelf), MID (1 kHz bell), HI (4 kHz shelf) all working
- [ ] Independent gain control per band
- [ ] Coefficient updates without clicks/pops
- [ ] Frequency response matches specifications (±5% accuracy)
- [ ] All bands tested with sine sweep and null tests
- [ ] Integration with existing Deck signal chain verified

**Tasks**:
- [ ] Implement MID peaking filter
- [ ] Implement HI shelf filter
- [ ] Tune Q values for musical response (0.7-0.9)
- [ ] Wire all three bands into Deck signal chain
- [ ] Create combined frequency response test
- [ ] Verify stereo processing (L/R independence)

### Phase 4: UI/UX Enhancement
**Objective**: Build polished knob component with visual feedback

**Definition of Done**:
- [ ] Knob component built (Canvas/SVG/Hybrid)
- [ ] Perceptual dB taper implemented (0.5 → 0 dB)
- [ ] Center detent feel implemented (snap within ±0.5 dB)
- [ ] Tooltip showing current dB value during drag
- [ ] Color zones for boost/cut indication
- [ ] 60 FPS maintained during interaction
- [ ] Touch device support with precision control

**Tasks**:
- [ ] Choose and implement knob architecture (SVG+Canvas hybrid recommended)
- [ ] Implement drag tracking with acceleration curves
- [ ] Add center detent snap logic
- [ ] Create dB value tooltip component
- [ ] Add color coding (green ±3 dB, yellow ±6 dB, red extreme)
- [ ] Test on touch devices (mobile/tablet)
- [ ] Add keyboard navigation (arrow keys for ±1 dB)

### Phase 5: Isolator Mode & Kill Functionality
**Objective**: Add Isolator mode with steep response and −∞ kill capability

**Definition of Done**:
- [ ] Mode toggle UI implemented (Classic ↔ Isolator)
- [ ] Isolator range: −∞ to +6 dB per band
- [ ] Kill effectiveness: ≤−80 dB attenuation verified
- [ ] Steeper response than Classic (cascaded filters or higher Q)
- [ ] "KILL" visual indicator when at minimum
- [ ] Mode switch preserves dB values (not rotation angles)
- [ ] Kill test passes (pink noise energy reduction ≥80 dB)

**Tasks**:
- [ ] Implement mode toggle button/switch
- [ ] Create cascaded filter topology for steep slope
- [ ] Adjust gain mapping for Isolator range
- [ ] Add kill indicator visual (icon, border flash, etc.)
- [ ] Test kill effectiveness with pink noise
- [ ] Add confirmation/hold-to-switch to prevent accidents
- [ ] Verify coefficient stability at −∞ gain

### Phase 6: Polish & Optimization
**Objective**: Final refinements, testing, and documentation

**Definition of Done**:
- [ ] All acceptance criteria met
- [ ] Performance benchmarks passed
- [ ] Cross-browser testing complete (Chrome, Firefox, Safari)
- [ ] Documentation updated (CLAUDE.md, inline comments)
- [ ] Code review complete
- [ ] No known bugs or regressions

**Tasks**:
- [ ] Run full test suite (audio quality, performance, UI)
- [ ] Optimize CPU usage if needed (SIMD, algorithmic improvements)
- [ ] Test on mid-range hardware (5-year-old laptop)
- [ ] Add optional features (EQ curve visualizer, presets)
- [ ] Update CLAUDE.md with EQ implementation details
- [ ] Create inline documentation for DSP code
- [ ] Final code review and cleanup

## Sprint Board
**Current Sprint**: Specification & Planning (Phase 1)

**Active Tasks**:
- [x] Create specification structure
- [x] Consult frontend specialist
- [x] Consult backend/audio specialist
- [ ] Create RISKS.md with consolidated risks
- [ ] Create PINLIST.md with key files
- [ ] Make DSP topology decision (TPT/SVF vs RBJ)
- [ ] Make UI architecture decision (Canvas vs SVG vs Hybrid)

**Blocked**: None

**Next Sprint**: DSP Proof of Concept (Phase 2)

## Checkpoints / Milestones

### Milestone 1: Specification Complete ⏳
- [ ] All core documents finalized
- [ ] Risks documented
- [ ] Key decisions made
- [ ] Pinlist created
- **Target**: End of current session

### Milestone 2: POC Validated
- [ ] Single-band LOW EQ working smoothly
- [ ] No zipper noise verified
- [ ] Performance within budget
- **Target**: After Phase 2

### Milestone 3: Classic Mode Complete
- [ ] All three bands operational
- [ ] Audio quality tests passing
- [ ] UI controls functional
- **Target**: After Phase 4

### Milestone 4: Production Ready
- [ ] Isolator mode implemented
- [ ] All acceptance criteria met
- [ ] Cross-browser tested
- **Target**: After Phase 6

## Recommended Specialists

**For Implementation**:
- **Frontend Specialist**: Phase 4 (UI/UX enhancement) - knob component, visual feedback
- **Backend/Audio Specialist**: Phase 2-3, 5 (DSP implementation) - filter topology, parameter smoothing, kill mode
- **Testing Specialist**: Phase 6 (polish) - automated audio quality tests, performance benchmarks

**For Consultation**:
- Audio engineer (optional): Validate frequency/Q tuning for professional sound
- UX designer (optional): Beta test knob feel and mode switching UX

# Specialist Consultations: 3-Band EQ Implementation

## Overview
This document records specialist consultations conducted during the specification phase and recommendations for when to involve each specialist during implementation.

---

## Initial Consultation (2025-11-12)

### Purpose
Specification creation and requirements gathering for production-grade 3-band EQ implementation.

---

## Specialist 1: Frontend Specialist

### Rationale for Involvement
- EQ requires sophisticated UI/UX (tactile knob controls, visual feedback)
- Mode switching and kill indicators need clear visual design
- Accessibility requirements (keyboard navigation, screen reader support)
- Performance optimization for 60 FPS knob drag animations
- Mobile/touch device interaction patterns

### Contributions

**spec.md**:
- Emphasized UI/UX aspect in overview refinement
- Identified 6 key frontend decisions (knob reusability, visual feedback, mode switching UI, touch gestures, accessibility, scale markers)
- Noted dependencies on existing MixerUI.js knob component

**PROBLEM.md**:
- Drafted frontend perspective on current mixer UI limitations
- Defined UI/UX constraints (layout preservation, touch targets, color scheme)
- Specified interaction requirements (pointer/mouse/keyboard/touch patterns)
- Created visual feedback and accessibility success criteria

**PLAN.md Tasks**:
- Design EQ knob variant component (2-3 hours)
- Build mode toggle UI (1-2 hours)
- Integrate EQ controls into MixerUI (2-3 hours)
- Add visual feedback polish (1-2 hours)
- Mobile/responsive optimization (1-2 hours)

**RISKS.md**:
- R2: dB-to-gain conversion mismatch (joint with backend)
- R3: Knob drag performance on low-end devices
- R4: Detent snap feels "sticky" for kill transitions
- R7: Screen reader verbosity during drag

**PINLIST.md**:
- MixerUI.js (primary modification target)
- app.css (visual styling)
- DeckUI.js (reference for advanced pointer interactions)
- Deck.js (backend API contract verification)
- index.html (accessibility audit)

### Key Insights
- **Hybrid Canvas/SVG approach** recommended for knobs (performance + accessibility balance)
- **Perceptual taper** critical for professional feel (0.5 → 0 dB center detent)
- **Mode confusion** is a real UX risk requiring clear visual warnings
- **Touch precision** needs special attention (pinch-to-zoom metaphor for fine control)

---

## Specialist 2: Backend Specialist (Audio DSP Architecture)

### Rationale for Involvement
- EQ is fundamentally a DSP implementation challenge
- Real-time safety and performance requirements (Web Audio API)
- Filter topology decisions (TPT/SVF vs RBJ biquads)
- Parameter smoothing to prevent zipper noise
- Integration with existing Deck signal chain and scratch system

### Contributions

**spec.md**:
- Added architecture note emphasizing signal chain integration
- Identified 5 critical DSP decisions (filter topology, coefficient update strategy, kill implementation, signal chain integration, sample rate dependency)
- Noted dependencies on AudioContext state management, scratch system interaction, real-time safety, performance budget

**PROBLEM.md**:
- Comprehensive analysis of current Deck.js EQ implementation (lines 19-43)
- Identified technical issues (no smoothing, suboptimal tuning, no kill functionality)
- Defined real-time safety constraints (no allocation, no blocking, no exceptions)
- Created measurable DSP success criteria (null test, zipper noise, kill effectiveness, frequency accuracy, CPU usage)

**PLAN.md Tasks**:
- Research BiquadFilterNode coefficient smoothing (1-2 hours)
- Implement dB-to-linear conversion utility (2 hours)
- Create LOW shelf filter with smoothing (3 hours)
- Build automated null test harness (2 hours)
- Measure CPU usage baseline (1 hour)
- (Plus Phase 3 and 5 DSP tasks)

**RISKS.md**:
- R1: Zipper noise with native BiquadFilterNode (high severity)
- R5: CPU budget exceeded on low-end hardware
- R6: Scratch system phase cancellation with EQ active
- R8: AudioContext sample rate changes mid-session

**PINLIST.md**:
- Deck.js (core signal chain, current EQ implementation)
- AudioEngine.js (AudioContext initialization, sample rate handling)
- Deck.js scratch system sections (crossfade implementation)
- AnalyzerWorker.js (testing infrastructure)
- CLAUDE.md (architecture documentation)

### Key Insights
- **RBJ biquads + native AudioParam** recommended for initial POC (simpler than custom worklet)
- **Cascaded filters** preferred for Isolator kill mode (2× 40 dB = 80 dB total)
- **setTargetAtTime()** likely sufficient for smoothing (test early in Phase 2)
- **Signal topology is already correct** (EQ upstream of both BufferSource and ScratchProcessor)
- **Proposed EQProcessor class** to encapsulate complexity and provide clean API

---

## Specialist Recommendations for Implementation Phases

### Phase 2: DSP Proof of Concept
**Primary**: Backend Specialist (Audio DSP)
- Guide filter topology selection (TPT/SVF vs RBJ)
- Review coefficient computation and smoothing implementation
- Validate null test and zipper noise measurements
- Advise on CPU profiling and optimization

**Supporting**: None required yet

---

### Phase 3: Full DSP Implementation
**Primary**: Backend Specialist (Audio DSP)
- Review frequency/Q tuning for MID and HI bands
- Validate combined frequency response tests
- Ensure stereo channel independence

**Supporting**: None required yet

---

### Phase 4: UI/UX Enhancement
**Primary**: Frontend Specialist
- Guide knob component architecture (Canvas/SVG hybrid)
- Review dB taper mapping and center detent implementation
- Validate touch device interaction patterns
- Ensure accessibility compliance (WCAG 2.1 AA)

**Supporting**: UX Designer (optional)
- Beta test knob feel and mode switching UX
- Validate color zones and kill indicators with actual DJs

---

### Phase 5: Isolator Mode & Kill Functionality
**Primary**: Backend Specialist (Audio DSP)
- Review cascaded filter topology implementation
- Validate numerical stability at extreme gain (-120 dB)
- Verify kill effectiveness tests (≥80 dB attenuation)

**Primary**: Frontend Specialist
- Design mode toggle UI and placement
- Implement kill visual indicators
- Add confirmation/hold-to-switch logic

**Supporting**: Audio Engineer (optional)
- Validate that kill behavior sounds professional
- Verify frequency/Q choices for DJ mixing context

---

### Phase 6: Polish & Optimization
**Primary**: Testing Specialist (if available)
- Create automated test suite (audio quality, performance, UI)
- Run cross-browser compatibility tests
- Performance benchmarking on target devices

**Supporting**: All previous specialists for final review

---

## Specialist Contact Protocol

### When to Consult
- **Blocking decisions**: Any decision that affects multiple phases (e.g., filter topology choice)
- **Risk mitigation failures**: If a high-severity risk materializes (e.g., zipper noise persists)
- **Success criteria failures**: If any automated test fails repeatedly
- **Architecture changes**: If signal chain or component structure needs modification

### How to Consult
Use appropriate slash command:
- `/dan:plan_refine_with_specialists` - Refine existing PROBLEM.md or PLAN.md with specialist input
- `/dan:plan_execute_specialists` - Get specialist assistance during implementation (creates task files)
- `/brainstorm` - Open-ended exploration of alternatives (no file creation)

### Consultation Checklist
Before consulting specialist, prepare:
- Clear problem statement (what's not working or needs decision)
- Context (which phase, what's been tried)
- Specific question or decision needed
- Any relevant error messages, test results, or measurements

---

## Specialist Expertise Map

### Frontend Specialist
**Strengths**:
- UI/UX design and interaction patterns
- Canvas/SVG rendering and animation
- Touch device optimization
- Accessibility (WCAG compliance)
- Performance tuning (60 FPS, requestAnimationFrame)

**Use For**:
- Knob component design
- Visual feedback systems
- Mode toggle placement and styling
- Touch gesture handling
- Screen reader compatibility

---

### Backend Specialist (Audio DSP)
**Strengths**:
- Web Audio API architecture
- DSP algorithms (filter design, coefficient computation)
- Real-time performance optimization
- Signal chain design
- Browser compatibility (audio-specific)

**Use For**:
- Filter topology decisions
- Parameter smoothing implementation
- CPU usage optimization
- Automated audio quality testing
- Sample rate handling

---

### Testing Specialist (Optional, Phase 6)
**Strengths**:
- Automated test infrastructure
- Performance benchmarking
- Cross-browser testing
- Test coverage analysis

**Use For**:
- Creating comprehensive test suite
- Setting up CI/CD for audio tests
- Performance regression detection

---

### Audio Engineer (Optional, Phase 4-5)
**Strengths**:
- Professional audio production experience
- DJ mixer knowledge
- Frequency response tuning
- Musical context validation

**Use For**:
- Validating EQ sounds "professional"
- Tuning frequency centers and Q values
- Beta testing with actual DJ workflows
- Kill mode behavior validation

---

## Consultation History

### 2025-11-12: Initial Specification
**Specialists**: Frontend + Backend (Audio DSP)
**Outcome**: 
- Comprehensive PROBLEM.md, PLAN.md, RISKS.md, PINLIST.md created
- Key decisions identified and documented
- 9 risks identified with mitigation strategies
- 8 critical files pinned for context efficiency
- Phased implementation plan with clear DoD per phase

**Next Consultation**: Phase 2 (after POC) to review filter topology and smoothing results

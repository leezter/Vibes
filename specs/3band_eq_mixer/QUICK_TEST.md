# Quick Test Guide - Phase 2 LOW Band EQ

## 🚀 Quick Start (5 minutes)

### 1. Start Server
```bash
cd /home/theda/Personal/lee/Vibes
npm run dev
```

### 2. Open Browser
Navigate to: `http://localhost:5173`

### 3. Load Test Track
- Drag & drop any audio file onto the waveform area
- Or use the file picker
- Recommended: Electronic music with strong bass

### 4. Open Browser Console
Press `F12` → Console tab

---

## ✅ Test 1: Basic Functionality (1 minute)

```javascript
// Get deck reference
const deck = window.deckA;  // or window.deckB

// Start playback
deck.play();

// Test unity gain (should be transparent)
deck.setEQLow(0);
// Listen: No change from original

// Test boost
deck.setEQLow(6);
// Listen: Bass increase (kick drums, bass guitar)

// Test cut
deck.setEQLow(-6);
// Listen: Bass reduction (thinner sound)

// Reset
deck.setEQLow(0);
```

**Pass criteria**: Smooth transitions, clear audible changes

---

## ✅ Test 2: Zipper Noise (30 seconds)

```javascript
// Rapid random changes
for (let i = 0; i < 20; i++) {
  setTimeout(() => {
    const db = Math.random() * 24 - 12;
    deck.setEQLow(db);
  }, i * 50);
}
```

**Pass criteria**: NO clicks, pops, or zipper noise

**If failed**: Document exact conditions and report for Phase 3 fallback

---

## ✅ Test 3: dB Conversion (10 seconds)

```javascript
// Test edge cases
console.log('0 dB:', Math.pow(10, 0/20));     // Should be 1.0
console.log('+6 dB:', Math.pow(10, 6/20));    // Should be 2.0
console.log('+12 dB:', Math.pow(10, 12/20));  // Should be ~3.98
console.log('-6 dB:', Math.pow(10, -6/20));   // Should be 0.5
console.log('-12 dB:', Math.pow(10, -12/20)); // Should be ~0.25
```

**Pass criteria**: Values within 0.01 tolerance

---

## ✅ Test 4: Extreme Range (30 seconds)

```javascript
// Test full range
const testValues = [12, 6, 0, -6, -12, 0];
let i = 0;

const interval = setInterval(() => {
  if (i >= testValues.length) {
    clearInterval(interval);
    return;
  }
  const db = testValues[i];
  deck.setEQLow(db);
  console.log(`Set to ${db} dB`);
  i++;
}, 2000);
```

**Pass criteria**: No distortion, clean transitions at all levels

---

## ✅ Test 5: Sample Rate Check (5 seconds)

```javascript
console.log('AudioContext sample rate:', deck.ctx.sampleRate, 'Hz');
console.log('LOW frequency:', deck.eqLow.frequency.value, 'Hz');
console.log('LOW Q:', deck.eqLow.Q.value);
console.log('LOW type:', deck.eqLow.type);
```

**Expected output**:
```
AudioContext sample rate: 48000 Hz (or 44100)
LOW frequency: 250 Hz
LOW Q: 1 (or default)
LOW type: lowshelf
```

---

## 📊 Results Template

Copy this to Phase 2 test notes:

```
### Test Results

**Tester**: [Your name]
**Date**: [Date]
**Browser**: [Chrome/Edge/Firefox + version]
**Sample Rate**: [Hz]

#### Test 1: Basic Functionality
- [ ] Pass
- [ ] Fail
- Notes: _______________

#### Test 2: Zipper Noise
- [ ] Pass (no artifacts)
- [ ] Fail (artifacts observed)
- Notes: _______________

#### Test 3: dB Conversion
- [ ] Pass (accurate)
- [ ] Fail (inaccurate)
- Notes: _______________

#### Test 4: Extreme Range
- [ ] Pass (no distortion)
- [ ] Fail (distortion observed)
- Notes: _______________

#### Test 5: Sample Rate
- [ ] Pass (correct values)
- [ ] Fail (incorrect values)
- Notes: _______________

**Overall Result**: [ ] APPROVED / [ ] NEEDS REVISION
```

---

## 🔍 Troubleshooting

### "deck is undefined"
```javascript
// Check if deck exists
console.log(window.deckA, window.deckB);

// If missing, check main.js exports
// Deck instances should be exposed globally
```

### "setEQLow is not a function"
```javascript
// Verify method exists
console.log(typeof deck.setEQLow);  // Should be "function"

// Check file was reloaded (clear cache)
location.reload(true);
```

### No audio output
```javascript
// Check if track is loaded
console.log('Buffer:', deck.buffer);

// Check if playing
console.log('Playing:', deck.playing);

// Start playback
deck.play();
```

### Can't hear EQ changes
```javascript
// Verify gain is not muted
console.log('Current LOW gain:', deck.eqLow.gain.value);

// Try extreme value
deck.setEQLow(12);  // Should be very obvious
```

---

## 🎯 Success Criteria

Phase 2 is **APPROVED** if:
- ✅ All 5 tests pass
- ✅ No zipper noise observed
- ✅ dB conversion accurate
- ✅ Sample rate correct
- ✅ No distortion at extremes

Phase 2 **NEEDS REVISION** if:
- ❌ Zipper noise detected → Phase 3 worklet fallback
- ❌ dB conversion inaccurate → Fix formula
- ❌ Distortion at extremes → Adjust Q or frequency

---

## 📝 Notes

- Testing should take <5 minutes total
- Use headphones for best results
- Test with various music genres if possible
- Document any unexpected behavior
- Compare to professional DJ mixer if available

---

**Quick test prepared by**: Claude Code
**Last updated**: 2025-11-12

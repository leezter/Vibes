// Deck.js - per-deck player implementation using Web Audio API
// Features: load buffer, play/pause, cue, pitch, basic loop, hot cues

/**
 * Convert decibels to linear gain factor
 * @param {number} db - Gain in decibels (typically -12 to +12 for EQ)
 * @returns {number} Linear gain factor (0 to ~4)
 *
 * Formula: linearGain = 10^(dB/20)
 * Examples:
 *   0 dB   → 1.0   (unity gain, no change)
 *   +6 dB  → 2.0   (double amplitude)
 *   +12 dB → 3.98  (approximately 4× amplitude)
 *   -6 dB  → 0.5   (half amplitude)
 *   -12 dB → 0.25  (quarter amplitude)
 *   -∞ dB  → 0.0   (silence)
 */
function dbToLinear(db) {
  if (!isFinite(db)) return 0.0; // handle -Infinity
  return Math.pow(10, db / 20);
}

export class Deck {
  constructor(engine, id){
    this.engine = engine; // AudioEngine instance
    this.id = id; // 'A' or 'B'
    this.ctx = engine.ctx;

    this.buffer = null;
    this.source = null;
    this.playing = false;
    this.startTime = 0; // context time when playback started
    this.pausedAt = 0; // position in seconds when paused
    this.playbackRate = 1;

    // Nodes
    this.gain = this.ctx.createGain();
    this.eqHigh = this.ctx.createBiquadFilter(); this.eqHigh.type='highshelf';
    this.eqMid = this.ctx.createBiquadFilter(); this.eqMid.type='peaking';
    this.eqLow = this.ctx.createBiquadFilter(); this.eqLow.type='lowshelf';
    this.filter = this.ctx.createBiquadFilter(); this.filter.type='lowpass';
    // Phase 2: Enhanced EQ with professional DJ tuning
    // LOW: 250 Hz lowshelf (RBJ biquad topology)
    // MID: 1 kHz peaking (unchanged for now)
    // HI:  10 kHz highshelf (unchanged for now)
    try{
      this.eqLow.frequency.value = 250;    // Phase 2: Professional DJ LOW frequency (was 100 Hz)
      this.eqMid.frequency.value = 1000;   // mid band centered at ~1kHz
      this.eqMid.Q.value = 1;              // moderate bandwidth for mid peaking
      this.eqHigh.frequency.value = 10000; // high shelf boost/cut around 10kHz
      // disable aggressive lowpass by default (allow full audible bandwidth)
      this.filter.frequency.value = Math.min(20000, this.ctx.sampleRate/2);
      this.filter.Q.value = 0.707;
    }catch(e){ /* setting filter params may fail on some older browsers; ignore */ }

    // chain: source -> eqLow -> eqMid -> eqHigh -> filter -> gain -> master
  this.gain.gain.value = 1.0;
  this.eqLow.gain.value = 0;
  this.eqMid.gain.value = 0;
  this.eqHigh.gain.value = 0;

    this.eqLow.connect(this.eqMid);
    this.eqMid.connect(this.eqHigh);
    this.eqHigh.connect(this.filter);
    this.filter.connect(this.gain);

  // per-deck scratch gain (worklet output -> eqLow via scratchGain)
  this.scratchGain = this.ctx.createGain();
  this.scratchGain.gain.value = 0; // start silent until scratch active
  // we will connect scratchGain to eqLow in _ensureScratchNode when node created

  engine.connectDeck(this.gain);

    // UI hooks
    this.onUpdate = ()=>{};

    // analysis and cues
    this.cues = {}; // hot cue storage: cueId -> seconds
    this.loops = [];
    this.fileMeta = null;
    // main cue (single per track for now). null means not set yet.
    this.mainCue = null; // seconds
    this._tempCuePlaying = false;
    this._tempCue = null;
    this._cueHoldTimer = null;
    this._cueHoldWaiting = false;
    this._lastAction = 0;
    // operation lock to serialize play/pause/seek operations
    this._opLock = false;
    // precise playback bookkeeping: record when playback started in AudioContext time
    this._playStartContextTime = null;
    // and the track-offset (seconds) corresponding to that context time
    this._playStartTrackOffset = 0;
    // scratch node (AudioWorklet) and control port
    this.scratchNode = null;
    this._scratchPort = null;
    // timing knobs (defaults)
    this.PRELOAD_LEAD = 0.016; // seconds
    this.CROSSFADE = 0.04; // seconds

    // fling bookkeeping (direction/rate) to inform fallback behavior on flingEnd
    this._lastFlingDir = 0;   // -1 backward, 0 none, +1 forward
    this._lastFlingRate = 0;  // last fling rate requested
  }

  // Immediately stop audio output and set pausedAt to current position without debounce/op lock.
  stopImmediate(){
    try{
      const pos = this.getPosition();
      if(this.source){ try{ this.source.onended = null; this.source.stop(); }catch(e){} this.source = null; }
      this.pausedAt = Math.max(0, Math.min(this.buffer?this.buffer.duration:Infinity, pos));
      this.playing = false;
      // clear bookkeeping
      this._playStartContextTime = null;
      this._playStartTrackOffset = 0;
      this.startTime = 0;
      if(typeof this.onUpdate === 'function') this.onUpdate({type:'pause', deck:this.id});
    }catch(e){ console.warn('[Deck] stopImmediate error', e); }
  }

  async loadFile(file){
    const arrayBuffer = await file.arrayBuffer();
    this.fileMeta = {name:file.name,size:file.size,lastModified:file.lastModified};
    this.buffer = await this.ctx.decodeAudioData(arrayBuffer.slice(0));
    // track a buffer key for validating the worklet-side buffer
    this._bufferKey = this._makeBufferKey();
    this._scratchNeedsBuffer = true;
    // If the scratch port already exists, push the new buffer immediately
    try{ if(this._scratchPort) { this._sendScratchBuffer(); this._scratchNeedsBuffer = false; } }catch(e){}
  // when a buffer is loaded, prepare scratch node if audioWorklet available
  // add small delay to ensure worklet registration is complete
  setTimeout(() => {
    try{ this._ensureScratchNode(); }catch(e){ console.debug('[Deck] scratch node setup failed', e && e.message); }
    // If scratch node already exists, update its buffer to the newly loaded track
    try{ if(this._scratchPort){ this._sendScratchBuffer(); this._scratchNeedsBuffer = false; } }catch(e){ console.debug('[Deck] failed to send buffer to scratch after load', e && e.message); }
  }, 100);
    this.pausedAt = 0;
    this.playing = false;
    // notify UI to draw waveform via analysis worker externally
    this.onUpdate({type:'loaded',deck:this.id,meta:this.fileMeta,duration:this.buffer.duration});
  }

  _makeSource(){
    if(!this.buffer) return null;
    // ensure any previous source is stopped and cleared to avoid duplicate audio
    if(this.source){
      try{ this.source.onended = null; this.source.stop(); }catch(e){}
      this.source = null;
    }
    const s = this.ctx.createBufferSource();
    s.buffer = this.buffer;
    s.playbackRate.value = this.playbackRate;
    // route source through a per-source gain so we can crossfade when resuming from scratch
    try{
      const sg = this.ctx.createGain(); sg.gain.value = 1.0;
      s.connect(sg);
      sg.connect(this.eqLow);
      this.sourceGain = sg;
    }catch(e){
      // fallback: connect directly
      s.connect(this.eqLow);
      this.sourceGain = null;
    }
    s.onended = ()=>{ // only act if this source is still the active one
      if(this.source === s){
        this.playing = false;
        this.source = null;
        // clear play bookkeeping
        this._playStartContextTime = null;
        this._playStartTrackOffset = 0;
        this.startTime = 0;
        this.onUpdate({type:'ended',deck:this.id});
      }
    };
    this.source = s;
    return s;
  }

  _ensureScratchNode(){
    if(this.scratchNode) return;
    if(!this.ctx || !this.ctx.audioWorklet) {
      console.warn('[Deck] AudioWorklet not available for scratch node');
      return;
    }
    try{
      console.debug('[Deck] creating scratch-processor node');
      // create a node with up to 2 outputs (stereo)
      const node = new AudioWorkletNode(this.ctx, 'scratch-processor', {numberOfOutputs:1, outputChannelCount:[2]});
      // connect node to deck's processing chain via scratchGain -> eqLow
      node.connect(this.scratchGain);
      this.scratchGain.connect(this.eqLow);
      this.scratchNode = node;
      this._scratchPort = node.port;
      // listen for fling end notifications
      this._scratchPort.onmessage = (ev)=>{
        const d = ev.data || {};
        if(d.cmd === 'flingEnd'){
          // When fling ends, keep the position as reported; if deck was previously playing, optionally resume source
          try{
            if(typeof d.positionSeconds === 'number') this.pausedAt = d.positionSeconds;
          }catch(_e){}
          try{ if(typeof this.onUpdate==='function') this.onUpdate({type:'flingEnd', deck:this.id, position:this.pausedAt}); }catch(_e){}
          // Fade scratch down softly
          try{
            const now = this.ctx.currentTime; this.scratchGain.gain.cancelScheduledValues(now);
            this.scratchGain.gain.setValueAtTime(this.scratchGain.gain.value, now);
            this.scratchGain.gain.linearRampToValueAtTime(0.0, now + 0.04);
          }catch(_e){}
          // If asked to resume after fling and deck was playing before scratch, schedule a resume
          try{
            if(this._resumeAfterFling){
              const pos = (typeof d.positionSeconds === 'number') ? d.positionSeconds : this.pausedAt;
              // small delay to avoid overlap with scratch fade
              setTimeout(()=>{
                const accel = Math.max(0, Number(this._resumeAfterFlingAccelSec)||0);
                // Forward fling fallback: continue seamlessly at 1.0x (no accel ramp)
                if(this._lastFlingDir > 0){
                  this.resumeAtPosition(pos);
                } else if(accel > 0 && typeof this.resumeAtPositionWithAccel === 'function'){
                  // Backward (or unknown) fling: prefer accel if configured
                  this.resumeAtPositionWithAccel(pos, accel);
                } else {
                  this.resumeAtPosition(pos);
                }
                this._resumeAfterFling = false; this._resumeAfterFlingAccelSec = 0;
              }, 10);
            }
          }catch(_e){}
        }
      };
      console.debug('[Deck] scratch node created successfully');
      // if buffer already decoded, send channels
      if(this.buffer){ this._sendScratchBuffer(); this._scratchNeedsBuffer = false; }
    }catch(e){ 
      console.warn('[Deck] failed to create scratch node', e); 
      // retry once after a short delay in case worklet registration is still pending
      if(!this._scratchRetried){
        this._scratchRetried = true;
        setTimeout(() => {
          console.debug('[Deck] retrying scratch node creation');
          this._ensureScratchNode();
        }, 500);
      }
    }
  }

  // Post the current AudioBuffer to the scratch worklet so scratching uses the active track
  _sendScratchBuffer(){
    if(!this._scratchPort || !this.buffer) return;
    try{
      const ch0 = this.buffer.getChannelData(0).slice(0);
      const ch1 = (this.buffer.numberOfChannels>1) ? this.buffer.getChannelData(1).slice(0) : ch0.slice(0);
      this._scratchPort.postMessage({cmd:'setBuffer', channels:[ch0,ch1], sampleRate:this.buffer.sampleRate}, [ch0.buffer, ch1.buffer]);
      console.debug('[Deck] sent buffer to scratch processor (update)');
      // remember what we sent
      this._scratchSentKey = this._bufferKey || this._makeBufferKey();
    }catch(e){ console.warn('[Deck] _sendScratchBuffer failed', e); }
  }

  // Compute a simple key for the current buffer used to detect stale worklet buffers
  _makeBufferKey(){
    try{
      if(this.fileMeta){ return `${this.fileMeta.name}|${this.fileMeta.size}|${this.fileMeta.lastModified}`; }
      if(this.buffer){ return `${this.buffer.sampleRate}|${this.buffer.length}|${Math.round(this.buffer.duration*1000)}`; }
    }catch(_e){}
    return String(Date.now());
  }

  // API for UI to control scratch
  scratchStart(positionSeconds, playbackRate){
    console.debug('[Deck] scratchStart', this.id, 'pos:', positionSeconds, 'rate:', playbackRate);
    // Ensure worklet has the current track buffer before starting scratch
    try{
      const key = this._bufferKey || this._makeBufferKey();
      if(this._scratchNeedsBuffer || !this._scratchSentKey || this._scratchSentKey !== key){
        this._sendScratchBuffer();
        this._scratchNeedsBuffer = false;
      }
    }catch(_e){}
    if(this._scratchPort) this._scratchPort.postMessage({cmd:'startScratch', position: positionSeconds, playbackRate});
    // set scratch output audible with a tiny ramp to avoid clicks
    try{
      if(this.scratchGain){
        const now = this.ctx.currentTime;
        this.scratchGain.gain.cancelScheduledValues(now);
        const cur = this.scratchGain.gain.value;
        this.scratchGain.gain.setValueAtTime(cur, now);
        this.scratchGain.gain.linearRampToValueAtTime(1.0, now + 0.008);
      }
    }catch(e){}
  }
  scratchSetPosition(positionSeconds){ if(this._scratchPort) this._scratchPort.postMessage({cmd:'setPosition', position: positionSeconds}); }
  scratchSetRate(playbackRate){ if(this._scratchPort) this._scratchPort.postMessage({cmd:'setRate', playbackRate}); }
  scratchSetHold(holding){ if(this._scratchPort) this._scratchPort.postMessage({cmd:'setHold', holding: !!holding}); }
  scratchStop(){
    if(this._scratchPort) this._scratchPort.postMessage({cmd:'stopScratch'});
    // fade scratch output down slightly to avoid clicks
    try{
      if(this.scratchGain){
        const now = this.ctx.currentTime; this.scratchGain.gain.cancelScheduledValues(now); this.scratchGain.gain.setValueAtTime(this.scratchGain.gain.value, now);
        this.scratchGain.gain.linearRampToValueAtTime(0.0, now + 0.02);
      }
    }catch(e){ }
  }

  // Start a fling: coasting with initial rate and tau decay time constant (seconds)
  // If resumeAfter is true and this deck was previously playing, resume BufferSource playback at fling end.
  // Optional: resumeAccelSec (>0) ramps playbackRate from near 0 to current deck rate over the given seconds.
  // Optional: resumeStartPos specifies the track position at the start of the fling (for accurate early resume alignment).
  scratchFling(rate, tau=0.45, resumeAfter=false, resumeAccelSec=0, resumeStartPos=undefined){
    if(!this._scratchPort) return;
    this._resumeAfterFling = !!resumeAfter;
    this._resumeAfterFlingAccelSec = Math.max(0, Number(resumeAccelSec)||0);
    this._resumeScheduledEarly = false;
    // remember last fling direction/rate for fallback logic
    this._lastFlingRate = Number(rate)||0;
    this._lastFlingDir = (this._lastFlingRate > 0) ? 1 : (this._lastFlingRate < 0 ? -1 : 0);
    // store fling prediction data to allow early resume scheduling
    this._flingPredict = {
      startCtxTime: this.ctx.currentTime,
      startPos: (typeof resumeStartPos === 'number') ? resumeStartPos : this.getPosition(),
      rate0: Number(rate)||0,
      tau: Math.max(0.01, Number(tau)||0.45)
    };
    console.debug('[Deck] scratchFling', this.id, 'rate:', rate, 'tau:', tau, 'resumeAfter:', this._resumeAfterFling);
    try{ if(typeof this.onUpdate==='function') this.onUpdate({type:'flingStart', deck:this.id, rate, tau, position:this.getPosition()}); }catch(_e){}
    try{
      const now = this.ctx.currentTime; this.scratchGain.gain.cancelScheduledValues(now);
      // ensure scratch audible for the fling duration
      const cur = this.scratchGain.gain.value; this.scratchGain.gain.setValueAtTime(cur, now);
      this.scratchGain.gain.linearRampToValueAtTime(1.0, now + 0.008);
    }catch(_e){}
  this._scratchPort.postMessage({cmd:'fling', rate, tau});

    // schedule early resume (overlap)
    try{
      if(this._resumeAfterFling){
        const r0 = Number(this._flingPredict.rate0)||0;
        const tau = this._flingPredict.tau;
        const startCtx = this._flingPredict.startCtxTime;
        const pos0 = this._flingPredict.startPos;
        // forward fling: crossfade to normal at the moment rate decays to 1.0x (no accel ramp)
        if(r0 > 1.02){
          const tCross = tau * Math.log(r0 / 1.0);
          const startAtCtxTime = startCtx + Math.max(0, tCross);
          const posAtStart = pos0 + (r0 * tau * (1 - Math.exp(-Math.max(0, tCross) / tau)));
          const delayMs = Math.max(0, (startAtCtxTime - this.ctx.currentTime) * 1000);
          setTimeout(()=>{
            try{
              if(!this.buffer) return;
              if(!this._resumeAfterFling) return;
              try{ if(typeof this.onUpdate==='function') this.onUpdate({type:'flingOverlapStart', deck:this.id, startAtCtxTime, overlapSec: (typeof this.CROSSFADE==='number'?this.CROSSFADE:0.04), accelSec: 0, direction:'forward'}); }catch(_e){}
              if(typeof this.resumeAtPositionWithAccelAt === 'function'){
                this.resumeAtPositionWithAccelAt(posAtStart, 0, startAtCtxTime, (typeof this.CROSSFADE==='number'?this.CROSSFADE:0.04));
              }else{
                this.resumeAtPosition(posAtStart);
              }
              this._resumeScheduledEarly = true; this._resumeAfterFling = false; this._resumeAfterFlingAccelSec = 0;
            }catch(e){ console.debug('[Deck] early forward resume scheduling error', e && e.message); }
          }, Math.round(delayMs));
        }
        // backward fling: begin accel ramp overlap shortly before fling would end, if accelSec > 0
        else if(r0 < -0.001 && this._resumeAfterFlingAccelSec > 0){
          const absR = Math.abs(r0);
          const rateThresh = 0.02; // when |rate| falls below this, consider fling ended
          const tEnd = tau * Math.max(0, Math.log(absR / rateThresh));
          const overlap = 0.5; // seconds before end to begin acceleration
          const tStart = Math.max(0, tEnd - overlap);
          const startAtCtxTime = startCtx + tStart;
          const posAtStart = pos0 + (r0 * tau * (1 - Math.exp(-tStart / tau)));
          const delayMs = Math.max(0, (startAtCtxTime - this.ctx.currentTime) * 1000);
          setTimeout(()=>{
            try{
              if(!this.buffer) return;
              if(!this._resumeAfterFling) return;
              try{ if(typeof this.onUpdate==='function') this.onUpdate({type:'flingOverlapStart', deck:this.id, startAtCtxTime, overlapSec: overlap, accelSec: this._resumeAfterFlingAccelSec, direction:'backward'}); }catch(_e){}
              if(typeof this.resumeAtPositionWithAccelAt === 'function'){
                this.resumeAtPositionWithAccelAt(posAtStart, this._resumeAfterFlingAccelSec, startAtCtxTime, overlap);
              }else{
                this.resumeAtPositionWithAccel(posAtStart, this._resumeAfterFlingAccelSec);
              }
              this._resumeScheduledEarly = true; this._resumeAfterFling = false; this._resumeAfterFlingAccelSec = 0;
            }catch(e){ console.debug('[Deck] early backward resume scheduling error', e && e.message); }
          }, Math.round(delayMs));
        }
      }
    }catch(e){ /* ignore */ }
  }

  play(){
    const nowMs = Date.now();
    if(nowMs - this._lastAction < 40) return; // debounce rapid clicks
    this._lastAction = nowMs;
    console.debug(`[Deck ${this.id}] play requested - playing=${this.playing}, pausedAt=${this.pausedAt}`);
    if(this.playing) return;
    if(this._opLock){ console.debug(`[Deck ${this.id}] play blocked by op lock`); return; }
    this._opLock = true;
    try{
      // ensure any lingering source is stopped before creating a new one
      if(this.source){ try{ this.source.onended = null; this.source.stop(); }catch(e){} this.source = null; }
      const s = this._makeSource();
  if(!s){ console.warn(`[Deck ${this.id}] play aborted: no source created`); this._playStartContextTime = null; this._playStartTrackOffset = 0; return; }
  const offset = this.pausedAt;
  this._playStartTrackOffset = offset;
  this._playStartContextTime = this.ctx.currentTime;
  this.startTime = this._playStartContextTime;
      let _started = false;
      try{
        if(s && typeof s.start === 'function'){ s.start(0, offset); _started = true; }
        else { console.error('[Deck] start aborted: source invalid', s); }
      }catch(e){
        console.error('[Deck] start failed', e);
      }
      if(_started){
        this.playing = true;
        this.onUpdate({type:'play',deck:this.id});
      }else{
        // failed to start -> clear play bookkeeping
        this._playStartContextTime = null;
        this._playStartTrackOffset = 0;
        this.startTime = 0;
      }
    }finally{
      // release lock shortly after to allow subsequent actions; keep small guard window
      setTimeout(()=>{ this._opLock = false; }, 8);
    }
  }

  // helper to start playback at a given position (seconds) - used to resume after scratch
  resumeAtPosition(seconds){
    // Directly create and start a fresh BufferSource at `seconds`.
    if(!this.buffer) return;
    try{
      if(!this.buffer) return;
      const startPos = Math.max(0, Math.min(seconds, this.buffer.duration));
      this.pausedAt = startPos;
      // create a new source and ensure it routes through a sourceGain
      const s = this._makeSource();
      if(!s) return;
  const now = this.ctx.currentTime;
  const CROSSFADE = (typeof this.CROSSFADE === 'number') ? this.CROSSFADE : 0.04;
  const PRELOAD_LEAD = (typeof this.PRELOAD_LEAD === 'number') ? this.PRELOAD_LEAD : 0.016;
      // ensure sourceGain exists and start the source slightly in the future to give audio thread lead time
  const startTime = Math.max(now + PRELOAD_LEAD, now + 0.001);
      try{
        // prepare sourceGain fade: start silent at startTime - small epsilon, then ramp to 1 over CROSSFADE
        if(this.sourceGain){
          this.sourceGain.gain.cancelScheduledValues(startTime - 0.002);
          this.sourceGain.gain.setValueAtTime(0.0, startTime - 0.002);
          this.sourceGain.gain.linearRampToValueAtTime(1.0, startTime + CROSSFADE);
        }
      }catch(e){}
      // schedule scratch gain fade down starting at startTime
      try{
        if(this.scratchGain){
          this.scratchGain.gain.cancelScheduledValues(startTime - 0.002);
          const cur = this.scratchGain.gain.value || 1.0;
          this.scratchGain.gain.setValueAtTime(cur, startTime - 0.002);
          this.scratchGain.gain.linearRampToValueAtTime(0.0, startTime + CROSSFADE);
        }
      }catch(e){}
      // start the source at scheduled startTime at requested position
      try{
        s.start(startTime, startPos);
        this._playStartTrackOffset = startPos;
        this._playStartContextTime = startTime;
        this.startTime = startTime;
        this.playing = true;
        this.onUpdate({type:'play',deck:this.id});
      }catch(e){ console.error('[Deck] resumeAtPosition scheduled start failed', e); this.playing = false; }
      // as a final safety, ensure scratchGain is silent after the crossfade completes
      try{ setTimeout(()=>{ try{ if(this.scratchGain) this.scratchGain.gain.setValueAtTime(0, this.ctx.currentTime); }catch(e){} }, Math.ceil((PRELOAD_LEAD + CROSSFADE)*1000)+10); }catch(e){}
    }catch(e){ console.error('[Deck] resumeAtPosition error', e); }
  }

  // Resume at position with acceleration ramp on playbackRate over durationSec seconds.
  // Starts with a very low playbackRate (~0.01) to avoid silence glitches, then ramps to this.playbackRate.
  resumeAtPositionWithAccel(seconds, durationSec){
    if(!this.buffer) return;
    const accel = Math.max(0.01, Number(durationSec)||0);
    try{
      const startPos = Math.max(0, Math.min(seconds, this.buffer.duration));
      this.pausedAt = startPos;
      const s = this._makeSource();
      if(!s) return;
      const now = this.ctx.currentTime;
      const CROSSFADE = (typeof this.CROSSFADE === 'number') ? this.CROSSFADE : 0.04;
      const PRELOAD_LEAD = (typeof this.PRELOAD_LEAD === 'number') ? this.PRELOAD_LEAD : 0.016;
      const startTime = Math.max(now + PRELOAD_LEAD, now + 0.001);
      // PlaybackRate ramp: tiny start value -> target rate over accel seconds
      try{
        const targetRate = this.playbackRate || 1.0;
        s.playbackRate.cancelScheduledValues(startTime - 0.002);
        s.playbackRate.setValueAtTime(Math.max(0.01, targetRate * 0.02), startTime - 0.002);
        if(accel > 0){
          s.playbackRate.linearRampToValueAtTime(targetRate, startTime + accel);
        }else{
          s.playbackRate.setValueAtTime(targetRate, startTime);
        }
      }catch(e){}
      // Crossfade from scratch to source
      try{
        if(this.sourceGain){
          this.sourceGain.gain.cancelScheduledValues(startTime - 0.002);
          this.sourceGain.gain.setValueAtTime(0.0, startTime - 0.002);
          this.sourceGain.gain.linearRampToValueAtTime(1.0, startTime + CROSSFADE);
        }
      }catch(e){}
      try{
        if(this.scratchGain){
          this.scratchGain.gain.cancelScheduledValues(startTime - 0.002);
          const cur = this.scratchGain.gain.value || 1.0;
          this.scratchGain.gain.setValueAtTime(cur, startTime - 0.002);
          this.scratchGain.gain.linearRampToValueAtTime(0.0, startTime + CROSSFADE);
        }
      }catch(e){}
      try{
        s.start(startTime, startPos);
        this._playStartTrackOffset = startPos;
        this._playStartContextTime = startTime;
        this.startTime = startTime;
        this.playing = true;
        this.onUpdate({type:'play',deck:this.id});
      }catch(e){ console.error('[Deck] resumeAtPositionWithAccel start failed', e); this.playing = false; }
      try{ setTimeout(()=>{ try{ if(this.scratchGain) this.scratchGain.gain.setValueAtTime(0, this.ctx.currentTime); }catch(e){} }, Math.ceil((PRELOAD_LEAD + CROSSFADE)*1000)+10); }catch(e){}
    }catch(e){ console.error('[Deck] resumeAtPositionWithAccel error', e); }
  }

  // Schedule resume at a specific AudioContext time with accel and overlap fade of scratch.
  // startAtCtxTime: absolute AudioContext time to start the source
  // overlapSec: duration to ramp scratchGain from current value down to 0 starting at startAtCtxTime
  resumeAtPositionWithAccelAt(seconds, durationSec, startAtCtxTime, overlapSec=0.5){
    if(!this.buffer) return;
    const accel = Math.max(0.01, Number(durationSec)||0);
    try{
      const startPos = Math.max(0, Math.min(seconds, this.buffer.duration));
      this.pausedAt = startPos;
      const s = this._makeSource(); if(!s) return;
      const CROSSFADE = (typeof this.CROSSFADE === 'number') ? this.CROSSFADE : 0.04;
      const startTime = Math.max(this.ctx.currentTime + 0.001, Number(startAtCtxTime)|| (this.ctx.currentTime + 0.016));
      // playbackRate ramp
      try{
        const targetRate = this.playbackRate || 1.0;
        s.playbackRate.cancelScheduledValues(startTime - 0.002);
        s.playbackRate.setValueAtTime(Math.max(0.01, targetRate * 0.02), startTime - 0.002);
        s.playbackRate.linearRampToValueAtTime(targetRate, startTime + accel);
      }catch(e){}
      // source gain fade-in (use CROSSFADE)
      try{
        if(this.sourceGain){
          this.sourceGain.gain.cancelScheduledValues(startTime - 0.002);
          this.sourceGain.gain.setValueAtTime(0.0, startTime - 0.002);
          this.sourceGain.gain.linearRampToValueAtTime(1.0, startTime + CROSSFADE);
        }
      }catch(e){}
      // scratch gain fade-out over overlapSec so fling tail overlaps with accel start
      try{
        const ov = Math.max(CROSSFADE, Number(overlapSec)||0.5);
        if(this.scratchGain){
          this.scratchGain.gain.cancelScheduledValues(startTime - 0.002);
          const cur = this.scratchGain.gain.value || 1.0;
          this.scratchGain.gain.setValueAtTime(cur, startTime - 0.002);
          this.scratchGain.gain.linearRampToValueAtTime(0.0, startTime + ov);
        }
      }catch(e){}
      // start
      try{
        s.start(startTime, startPos);
        this._playStartTrackOffset = startPos;
        this._playStartContextTime = startTime;
        this.startTime = startTime;
        this.playing = true;
        this.onUpdate({type:'play',deck:this.id});
      }catch(e){ console.error('[Deck] resumeAtPositionWithAccelAt start failed', e); this.playing = false; }
      try{ setTimeout(()=>{ try{ if(this.scratchGain) this.scratchGain.gain.setValueAtTime(0, this.ctx.currentTime); }catch(e){} }, Math.ceil(((Number(overlapSec)||0.5))*1000)+20); }catch(e){}
    }catch(e){ console.error('[Deck] resumeAtPositionWithAccelAt error', e); }
  }

  // runtime setters for knobs (temporary UI use)
  setPreloadLead(seconds){ this.PRELOAD_LEAD = Math.max(0, Number(seconds) || 0); }
  setCrossfade(seconds){ this.CROSSFADE = Math.max(0, Number(seconds) || 0); }

  pause(){
    const nowMs = Date.now();
    if(nowMs - this._lastAction < 40) return; // debounce rapid clicks
    this._lastAction = nowMs;
    if(!this.playing) return;
    if(this._opLock){ console.debug(`[Deck ${this.id}] pause blocked by op lock`); return; }
    this._opLock = true;
    try{
      if(this.source){ try{ this.source.onended = null; this.source.stop(); }catch(e){} this.source = null; }
  const elapsed = (this._playStartContextTime != null) ? (this.ctx.currentTime - this._playStartContextTime) * this.playbackRate : 0;
  const pos = (this._playStartContextTime != null) ? (this._playStartTrackOffset + elapsed) : this.pausedAt || 0;
  this.pausedAt = Math.max(0, Math.min(this.buffer?this.buffer.duration:Infinity, pos));
  // clear start bookkeeping
  this._playStartContextTime = null;
  this._playStartTrackOffset = 0;
  this.startTime = 0;
      this.playing = false;
      console.debug(`[Deck ${this.id}] paused - pausedAt=${this.pausedAt}`);
      this.onUpdate({type:'pause',deck:this.id});
    }finally{
      setTimeout(()=>{ this._opLock = false; }, 8);
    }
  }

  seek(seconds){
    // simple seek; quantize externally if needed
    if(!this.buffer) return;
    if(this._opLock){ console.debug(`[Deck ${this.id}] seek blocked by op lock`); return; }
    this._opLock = true;
    try{
      const clamped = Math.max(0, Math.min(seconds, this.buffer.duration));
      if(this.playing){
        // stop current source and mark as not playing so we can restart after lock release
        if(this.source){
          try{ this.source.onended = null; this.source.stop(); }catch(e){}
          this.source = null;
        }
        this.playing = false;
        this.pausedAt = clamped;
        // defer restart slightly to ensure op lock is released before play() is invoked
        const RESTART_DELAY_MS = 12; // must be > lock release (8ms)
        setTimeout(()=>{ try{ this.play(); }catch(_e){} }, RESTART_DELAY_MS);
      }else{
        this.pausedAt = clamped;
      }
    }finally{
      // release lock shortly after to allow the deferred play() to proceed
      setTimeout(()=>{ this._opLock = false; }, 8);
    }
    this.onUpdate({type:'seek',deck:this.id,position:this.pausedAt});
  }

  setMainCue(seconds){ this.mainCue = Math.max(0,Math.min(seconds, this.buffer?this.buffer.duration:0)); }

  // temporary cue helpers used by UI to implement press-hold behavior
  setTempCue(seconds){ this._tempCue = Math.max(0, Math.min(seconds, this.buffer?this.buffer.duration:0)); this.onUpdate({type:'tempCueSet',deck:this.id,position:this._tempCue}); }

  startTempPlay(){
    if(!this.buffer) return;
    if(this._tempCue==null) return;
    // stop any existing source and start from temp cue
    if(this.source){ try{ this.source.onended=null; this.source.stop(); }catch(e){} this.source = null; }
    this.playing = false;
    this.pausedAt = this._tempCue;
    this.play();
    this._tempCuePlaying = true;
  }

  stopTempPlay(){
    if(!this._tempCuePlaying) return;
    if(this.playing) this.pause();
    if(this._tempCue!=null) this.pausedAt = this._tempCue;
    this._tempCuePlaying = false;
    this.onUpdate({type:'tempCueStop',deck:this.id,position:this.pausedAt});
  }

  // start of cue hold (keydown / mousedown)
  cueHoldStart(){
    if(!this.buffer) return;
    const HOLD_MS = 180;
    const currentPos = this.getPosition();
    console.debug(`[Deck ${this.id}] cueHoldStart - playing=${this.playing}, position=${currentPos}, mainCue=${this.mainCue}`);
    if(this.playing){
      // create a temporary cue at current position and immediately play from it
      this._tempCue = currentPos;
      // stop current source and mark as not playing so play() will restart a new source
      if(this.source) this.source.stop();
      this.playing = false;
      this.pausedAt = this._tempCue;
      this.play();
      this._tempCuePlaying = true;
    }else{
      // when stopped: move head to main cue if set (do nothing if none)
      if(this.mainCue!=null){ this.pausedAt = this.mainCue; this.onUpdate({type:'seek',deck:this.id,position:this.pausedAt}); }
      // start waiting timer: if hold lasts beyond threshold, start playback from main cue
      this._cueHoldWaiting = true;
      this._cueHoldTimer = setTimeout(()=>{
        this._cueHoldTimer = null;
        this._cueHoldWaiting = false;
        // if main cue exists, start playing from it
        const startPos = this.mainCue!=null? this.mainCue : 0;
        console.debug(`[Deck ${this.id}] cueHoldStart timer fired - starting at ${startPos}`);
        this.pausedAt = startPos;
        this.play();
        this._tempCuePlaying = true;
      }, HOLD_MS);
    }
  }

  // end of cue hold (keyup / mouseup)
  cueHoldEnd(){
    if(!this.buffer) return;
    console.debug(`[Deck ${this.id}] cueHoldEnd - playing=${this.playing}, tempPlaying=${this._tempCuePlaying}, mainCue=${this.mainCue}`);
    // if we were playing a temporary cue, stop and return to cue
    if(this._tempCuePlaying){
      if(this.playing) this.pause();
      // if we had a temp cue (created while playing), return to that point
      if(this._tempCue!=null){ this.pausedAt = this._tempCue; }
      else if(this.mainCue!=null){ this.pausedAt = this.mainCue; }
      this._tempCuePlaying = false;
      this._tempCue = null;
      this.onUpdate({type:'cueReturn',deck:this.id,position:this.pausedAt});
      return;
    }

    // if we were waiting for a hold (stopped + timer running), treat as a tap: cancel timer and ensure head is at mainCue
    if(this._cueHoldWaiting){
      if(this._cueHoldTimer){ clearTimeout(this._cueHoldTimer); this._cueHoldTimer = null; }
      this._cueHoldWaiting = false;
      if(this.mainCue!=null){ this.pausedAt = this.mainCue; this.onUpdate({type:'seek',deck:this.id,position:this.pausedAt}); }
    }
  }

  // helper to calculate current playback position in seconds
  getPosition(){
    if(!this.buffer) return 0;
    if(this.playing){
      if(this._playStartContextTime != null){
        const elapsed = (this.ctx.currentTime - this._playStartContextTime) * this.playbackRate;
        return Math.max(0, Math.min(this.buffer.duration, this._playStartTrackOffset + elapsed));
      }
      return Math.max(0, Math.min(this.buffer.duration, (this.ctx.currentTime - this.startTime) * this.playbackRate));
    }
    return this.pausedAt;
  }

  setPlaybackRate(v){
    this.playbackRate = v;
    if(this.source) this.source.playbackRate.value = v;
    this.onUpdate({type:'rate',deck:this.id,rate:v});
  }

  setGain(v){ this.gain.gain.value = v; }

  /**
   * Phase 2: Enhanced LOW band EQ with parameter smoothing
   * @param {number} db - Gain in decibels (-12 to +12 for Classic mode)
   *
   * Uses AudioParam.setTargetAtTime() for smooth transitions:
   * - Time constant: 20ms (subjectively instant, but prevents zipper noise)
   * - Exponential approach: reaches ~95% of target in 60ms (3× tau)
   * - No clicks or pops during rapid knob movements
   *
   * NOTE: BiquadFilterNode.gain is already in dB units, no conversion needed!
   *
   * Risk mitigation (R1: Zipper Noise):
   * - If artifacts observed, document for Phase 3 worklet fallback
   * - Current approach is browser-optimized (SIMD-accelerated)
   */
  setEQLow(db) {
    const now = this.ctx.currentTime;
    const timeConstant = 0.02; // 20ms smooth transition

    // Cancel any scheduled changes and smoothly transition to new value
    // BiquadFilterNode gain parameter expects dB directly (not linear!)
    this.eqLow.gain.cancelScheduledValues(now);
    this.eqLow.gain.setValueAtTime(this.eqLow.gain.value, now);
    this.eqLow.gain.setTargetAtTime(db, now, timeConstant);

    console.log(`[Deck ${this.id}] LOW: ${db.toFixed(1)} dB`);
  }

  /**
   * Phase 3: Enhanced MID band EQ with parameter smoothing
   * @param {number} db - Gain in decibels (-12 to +12 for Classic mode)
   */
  setEQMid(db) {
    const now = this.ctx.currentTime;
    const timeConstant = 0.02; // 20ms smooth transition

    // BiquadFilterNode gain parameter expects dB directly (not linear!)
    this.eqMid.gain.cancelScheduledValues(now);
    this.eqMid.gain.setValueAtTime(this.eqMid.gain.value, now);
    this.eqMid.gain.setTargetAtTime(db, now, timeConstant);

    console.log(`[Deck ${this.id}] MID: ${db.toFixed(1)} dB`);
  }

  /**
   * Phase 3: Enhanced HI band EQ with parameter smoothing
   * @param {number} db - Gain in decibels (-12 to +12 for Classic mode)
   */
  setEQHigh(db) {
    const now = this.ctx.currentTime;
    const timeConstant = 0.02; // 20ms smooth transition

    // BiquadFilterNode gain parameter expects dB directly (not linear!)
    this.eqHigh.gain.cancelScheduledValues(now);
    this.eqHigh.gain.setValueAtTime(this.eqHigh.gain.value, now);
    this.eqHigh.gain.setTargetAtTime(db, now, timeConstant);

    console.log(`[Deck ${this.id}] HIGH: ${db.toFixed(1)} dB`);
  }

  /**
   * Legacy EQ method (Phase 1 compatibility)
   * @deprecated Use setEQLow(), setEQMid(), setEQHigh() instead
   */
  setEQ(low,mid,high){
    this.eqLow.gain.value=low;
    this.eqMid.gain.value=mid;
    this.eqHigh.gain.value=high;
  }

  setFilter(freq,Q){ this.filter.frequency.value=freq; this.filter.Q.value=Q; }

  setHotCue(n,seconds){ this.cues[n]=seconds; }
  jumpHotCue(n){ if(this.cues[n]!=null) this.seek(this.cues[n]); }
}

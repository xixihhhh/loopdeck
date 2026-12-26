import { STEM_IDS, type MixerState, type StemId } from './types.js';
import {
  computeEffectiveChannelGains,
  computeMidSideDspMatrix,
} from './audio-mixer-math.js';
import { clampSpeed, semitonesToCents } from './trainer.js';
import { playWoodblockClick, type PreRollCue } from './metronome.js';

export * from './audio-mixer-math.js';

interface DspGraphNodes {
  splitter: ChannelSplitterNode;
  // Mid-side Vocal Center & Side Stereo buses
  midL: GainNode;
  midR: GainNode;
  vocalBandpass: BiquadFilterNode;
  vocalGain: GainNode;
  vocalCancelInv: GainNode;
  sideL: GainNode;
  sideRInv: GainNode;
  sideGain: GainNode;
  // 4-band Linkwitz-Riley / Biquad Crossover buses
  bassLp1: BiquadFilterNode;
  bassLp2: BiquadFilterNode;
  bassGain: GainNode;
  drumsBp: BiquadFilterNode;
  drumsPresence: BiquadFilterNode;
  drumsGain: GainNode;
  instHp: BiquadFilterNode;
  instGain: GainNode;
  // Meters per band
  analysers: Record<StemId, AnalyserNode>;
}

export interface AudioMeterReadings {
  channels: Record<StemId, number>;
  masterLeft: number;
  masterRight: number;
}

/**
 * Dual-mode Web Audio API engine:
 * 1) True 4-Stem Sync Mode: locks 4 independent AudioBuffers sample-accurately to playhead.
 * 2) Instant Zero-Wait DSP Mode: processes any single HTMLMediaElement (MP4/WebM/MOV/MP3/WAV)
 *    through a real Mid-Side Center Vocal Suppressor + 4-band Linkwitz-Riley/Biquad crossover.
 */
export class LoopDeckAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private masterSplitter: ChannelSplitterNode | null = null;
  private masterAnalyserL: AnalyserNode | null = null;
  private masterAnalyserR: AnalyserNode | null = null;

  // Multi-stem mode state
  private stemBuffers: Partial<Record<StemId, AudioBuffer>> = {};
  private stemSources: Partial<Record<StemId, AudioBufferSourceNode>> = {};
  private stemGains: Partial<Record<StemId, GainNode>> = {};
  private stemAnalysers: Partial<Record<StemId, AnalyserNode>> = {};
  private stemsPlaying = false;
  private stemsAnchorCtxTime = 0;
  private stemsAnchorTrackTime = 0;
  private stemsDurationSec = 16;

  // Single-file DSP mode state
  private mediaElement: HTMLMediaElement | null = null;
  private mediaSourceMap = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();
  private activeMediaSource: MediaElementAudioSourceNode | null = null;
  private dspNodes: DspGraphNodes | null = null;

  private currentMode: 'stems' | 'dsp' = 'stems';
  private playbackRate = 1.0;
  private semitones = 0;
  private preservesPitch = true;
  private meterTmp = new Uint8Array(128);
  private countInBus: GainNode | null = null;

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.9;

      this.masterSplitter = this.ctx.createChannelSplitter(2);
      this.masterAnalyserL = this.ctx.createAnalyser();
      this.masterAnalyserR = this.ctx.createAnalyser();
      this.masterAnalyserL.fftSize = 256;
      this.masterAnalyserR.fftSize = 256;

      this.masterGain.connect(this.ctx.destination);
      this.masterGain.connect(this.masterSplitter);
      this.masterSplitter.connect(this.masterAnalyserL, 0);
      this.masterSplitter.connect(this.masterAnalyserR, 1);

      for (const id of STEM_IDS) {
        const g = this.ctx.createGain();
        const a = this.ctx.createAnalyser();
        a.fftSize = 256;
        g.connect(a);
        a.connect(this.masterGain);
        this.stemGains[id] = g;
        this.stemAnalysers[id] = a;
      }

      this.dspNodes = this.buildDspGraph(this.ctx, this.masterGain);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private buildDspGraph(ctx: AudioContext, destination: AudioNode): DspGraphNodes {
    const splitter = ctx.createChannelSplitter(2);

    // Mid bus: 0.5 * (L + R) -> bandpass vocal focus (280 Hz - 3600 Hz)
    const midL = ctx.createGain();
    const midR = ctx.createGain();
    midL.gain.value = 0.5;
    midR.gain.value = 0.5;

    const vocalBandpass = ctx.createBiquadFilter();
    vocalBandpass.type = 'bandpass';
    vocalBandpass.frequency.value = 1150;
    vocalBandpass.Q.value = 0.72;

    const vocalGain = ctx.createGain();
    vocalGain.gain.value = 1.0;

    // Phase cancellation branch: subtracts center vocal band when vocal fader lowered
    const vocalCancelInv = ctx.createGain();
    vocalCancelInv.gain.value = 0.0;

    // Side bus: 0.5 * (L - R)
    const sideL = ctx.createGain();
    const sideRInv = ctx.createGain();
    sideL.gain.value = 0.5;
    sideRInv.gain.value = -0.5;
    const sideGain = ctx.createGain();
    sideGain.gain.value = 0.85;

    // Sub-Bass Linkwitz-Riley 24dB/oct Lowpass (< 160 Hz)
    const bassLp1 = ctx.createBiquadFilter();
    bassLp1.type = 'lowpass';
    bassLp1.frequency.value = 160;
    bassLp1.Q.value = 0.707;
    const bassLp2 = ctx.createBiquadFilter();
    bassLp2.type = 'lowpass';
    bassLp2.frequency.value = 160;
    bassLp2.Q.value = 0.707;
    const bassGain = ctx.createGain();
    bassGain.gain.value = 1.0;

    // Drums / Punch Bandpass (170 - 520 Hz + transient presence)
    const drumsBp = ctx.createBiquadFilter();
    drumsBp.type = 'bandpass';
    drumsBp.frequency.value = 260;
    drumsBp.Q.value = 0.85;
    const drumsPresence = ctx.createBiquadFilter();
    drumsPresence.type = 'peaking';
    drumsPresence.frequency.value = 3400;
    drumsPresence.Q.value = 1.1;
    drumsPresence.gain.value = 3.5;
    const drumsGain = ctx.createGain();
    drumsGain.gain.value = 1.0;

    // Instruments / Air Highpass (> 500 Hz)
    const instHp = ctx.createBiquadFilter();
    instHp.type = 'highpass';
    instHp.frequency.value = 520;
    instHp.Q.value = 0.707;
    const instGain = ctx.createGain();
    instGain.gain.value = 1.0;

    const analysers = {} as Record<StemId, AnalyserNode>;
    for (const id of STEM_IDS) {
      const a = ctx.createAnalyser();
      a.fftSize = 256;
      analysers[id] = a;
    }

    // Wire splitter -> Mid & Side
    splitter.connect(midL, 0);
    splitter.connect(midR, 1);
    midL.connect(vocalBandpass);
    midR.connect(vocalBandpass);
    vocalBandpass.connect(vocalGain);
    vocalGain.connect(analysers.vocals);
    analysers.vocals.connect(destination);

    // Center cancel injection
    vocalBandpass.connect(vocalCancelInv);
    vocalCancelInv.connect(destination);

    // Side stereo path
    splitter.connect(sideL, 0);
    splitter.connect(sideRInv, 1);
    sideL.connect(sideGain);
    sideRInv.connect(sideGain);
    sideGain.connect(analysers.instruments);

    // Crossover paths from mono-summed input
    midL.connect(bassLp1);
    midR.connect(bassLp1);
    bassLp1.connect(bassLp2);
    bassLp2.connect(bassGain);
    bassGain.connect(analysers.bass);
    analysers.bass.connect(destination);

    midL.connect(drumsBp);
    midR.connect(drumsBp);
    drumsBp.connect(drumsPresence);
    drumsPresence.connect(drumsGain);
    drumsGain.connect(analysers.drums);
    analysers.drums.connect(destination);

    midL.connect(instHp);
    midR.connect(instHp);
    instHp.connect(instGain);
    instGain.connect(analysers.instruments);
    analysers.instruments.connect(destination);

    return {
      splitter,
      midL,
      midR,
      vocalBandpass,
      vocalGain,
      vocalCancelInv,
      sideL,
      sideRInv,
      sideGain,
      bassLp1,
      bassLp2,
      bassGain,
      drumsBp,
      drumsPresence,
      drumsGain,
      instHp,
      instGain,
      analysers,
    };
  }

  public loadFloat32Stems(
    stems: Record<StemId, Float32Array>,
    sampleRate: number
  ): number {
    const ctx = this.ensureContext();
    this.stopStems();
    this.currentMode = 'stems';
    let maxDur = 0;

    for (const id of STEM_IDS) {
      const pcm = stems[id];
      const buf = ctx.createBuffer(1, pcm.length, sampleRate);
      buf.copyToChannel(new Float32Array(pcm), 0);
      this.stemBuffers[id] = buf;
      if (buf.duration > maxDur) maxDur = buf.duration;
    }

    this.stemsDurationSec = maxDur;
    return maxDur;
  }

  public async loadStemAudioFile(id: StemId, arrayBuffer: ArrayBuffer): Promise<AudioBuffer> {
    const ctx = this.ensureContext();
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    this.stemBuffers[id] = decoded;
    this.stemsDurationSec = Math.max(this.stemsDurationSec, decoded.duration);
    return decoded;
  }

  public attachMediaElement(media: HTMLMediaElement): void {
    const ctx = this.ensureContext();
    this.mediaElement = media;
    this.currentMode = 'dsp';

    if (this.activeMediaSource) {
      try {
        this.activeMediaSource.disconnect();
      } catch {
        // ignore if already disconnected
      }
    }

    let source = this.mediaSourceMap.get(media);
    if (!source) {
      source = ctx.createMediaElementSource(media);
      this.mediaSourceMap.set(media, source);
    }

    this.activeMediaSource = source;
    if (this.dspNodes) {
      source.connect(this.dspNodes.splitter);
    }
    this.applyMediaPlaybackProps();
  }

  public setMode(mode: 'stems' | 'dsp'): void {
    if (this.currentMode === mode) return;
    if (mode === 'dsp') {
      this.stopStems();
    } else if (this.mediaElement && !this.mediaElement.paused) {
      this.mediaElement.pause();
    }
    this.currentMode = mode;
  }

  public getMode(): 'stems' | 'dsp' {
    return this.currentMode;
  }

  public applyMixerState(state: MixerState): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const effective = computeEffectiveChannelGains(state.channels);

    this.masterGain.gain.setTargetAtTime(
      Math.max(0, Math.min(1.5, state.masterVolume)),
      now,
      0.015
    );

    // Update 4-stem bus gains
    for (const id of STEM_IDS) {
      const g = this.stemGains[id];
      if (g) {
        g.gain.setTargetAtTime(effective[id], now, 0.015);
      }
    }

    // Update Mid-Side + 4-band DSP matrix
    if (this.dspNodes) {
      const m = computeMidSideDspMatrix(effective, state.vocalSuppressDepth);
      this.dspNodes.vocalGain.gain.setTargetAtTime(m.vocalMidGain * 0.65, now, 0.018);
      this.dspNodes.vocalCancelInv.gain.setTargetAtTime(-m.cancelAmount * 0.55, now, 0.018);
      this.dspNodes.sideGain.gain.setTargetAtTime(m.sideStereoGain * 0.85, now, 0.018);
      this.dspNodes.bassGain.gain.setTargetAtTime(m.bassBandGain * 0.85, now, 0.018);
      this.dspNodes.drumsGain.gain.setTargetAtTime(m.drumPunchGain * 0.65, now, 0.018);
      this.dspNodes.instGain.gain.setTargetAtTime(m.instrumentsGain * 0.52, now, 0.018);
    }
  }

  public setPlaybackParams(speed: number, semitones: number, preservesPitch: boolean): void {
    const cleanSpeed = clampSpeed(speed);
    if (this.stemsPlaying && this.ctx) {
      // Preserve accurate playhead anchor before changing rate
      this.stemsAnchorTrackTime = this.getStemCurrentTime();
      this.stemsAnchorCtxTime = this.ctx.currentTime;
    }

    this.playbackRate = cleanSpeed;
    this.semitones = semitones;
    this.preservesPitch = preservesPitch;

    // Update active stem sources
    const cents = semitonesToCents(semitones);
    for (const id of STEM_IDS) {
      const src = this.stemSources[id];
      if (src) {
        src.playbackRate.value = cleanSpeed;
        if ('detune' in src) {
          // When preserving pitch across speed changes, compensate speed's pitch shift in cents
          const speedPitchCompCents = preservesPitch
            ? -1200 * Math.log2(cleanSpeed)
            : 0;
          src.detune.value = cents + speedPitchCompCents;
        }
      }
    }

    this.applyMediaPlaybackProps();
  }

  private applyMediaPlaybackProps(): void {
    if (!this.mediaElement) return;
    this.mediaElement.playbackRate = this.playbackRate;
    const m = this.mediaElement as HTMLMediaElement & {
      preservesPitch?: boolean;
      webkitPreservesPitch?: boolean;
      mozPreservesPitch?: boolean;
    };
    m.preservesPitch = this.preservesPitch;
    if ('webkitPreservesPitch' in m) m.webkitPreservesPitch = this.preservesPitch;
    if ('mozPreservesPitch' in m) m.mozPreservesPitch = this.preservesPitch;
  }

  public startStems(offsetSec: number): void {
    const ctx = this.ensureContext();
    this.stopStems();

    const safeOffset = Math.max(0, Math.min(Math.max(0, this.stemsDurationSec - 0.02), offsetSec));
    const startAt = ctx.currentTime + 0.015;
    const cents = semitonesToCents(this.semitones);
    const speedPitchCompCents = this.preservesPitch
      ? -1200 * Math.log2(this.playbackRate)
      : 0;

    for (const id of STEM_IDS) {
      const buf = this.stemBuffers[id];
      const gainNode = this.stemGains[id];
      if (!buf || !gainNode) continue;

      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = this.playbackRate;
      if ('detune' in src) {
        src.detune.value = cents + speedPitchCompCents;
      }
      src.connect(gainNode);
      src.start(startAt, Math.min(safeOffset, Math.max(0, buf.duration - 0.01)));
      this.stemSources[id] = src;
    }

    this.stemsAnchorTrackTime = safeOffset;
    this.stemsAnchorCtxTime = startAt;
    this.stemsPlaying = true;
  }

  public stopStems(): void {
    for (const id of STEM_IDS) {
      const src = this.stemSources[id];
      if (src) {
        try {
          src.stop();
          src.disconnect();
        } catch {
          // already stopped
        }
      }
      delete this.stemSources[id];
    }
    this.stemsPlaying = false;
  }

  public getStemCurrentTime(): number {
    if (!this.stemsPlaying || !this.ctx) return this.stemsAnchorTrackTime;
    const elapsed = Math.max(0, this.ctx.currentTime - this.stemsAnchorCtxTime);
    return Math.min(this.stemsDurationSec, this.stemsAnchorTrackTime + elapsed * this.playbackRate);
  }

  public isStemsPlaying(): boolean {
    return this.stemsPlaying;
  }

  public triggerMetronomeClick(accent: boolean, volume: number): void {
    const ctx = this.ensureContext();
    playWoodblockClick(ctx, ctx.currentTime, accent, volume);
  }

  /**
   * Schedules a sample-accurate sequence of count-in woodblock clicks on the Web Audio clock
   * routed through a cancelable gain bus so mid-count-in pause silences immediately.
   */
  public scheduleCountInClicks(
    cues: readonly PreRollCue[],
    volume: number
  ): { ctxStartTime: number; leadInSec: number } {
    const ctx = this.ensureContext();
    this.cancelCountInClicks();

    const bus = ctx.createGain();
    bus.gain.value = 1;
    bus.connect(ctx.destination);
    this.countInBus = bus;

    const leadInSec = 0.025;
    const ctxStartTime = ctx.currentTime + leadInSec;
    const proxyCtx = {
      get currentTime() {
        return ctx.currentTime;
      },
      destination: bus,
      createOscillator: () => ctx.createOscillator(),
      createGain: () => ctx.createGain(),
      createBiquadFilter: () => ctx.createBiquadFilter(),
    };

    for (const cue of cues) {
      playWoodblockClick(proxyCtx, ctxStartTime + cue.offsetSec, cue.accent, volume);
    }
    return { ctxStartTime, leadInSec };
  }

  public cancelCountInClicks(): void {
    if (this.countInBus && this.ctx) {
      try {
        this.countInBus.gain.setValueAtTime(0, this.ctx.currentTime);
        this.countInBus.disconnect();
      } catch {
        // ignore already disconnected bus
      }
      this.countInBus = null;
    }
  }

  public getAudioContextTime(): number | null {
    return this.ctx ? this.ctx.currentTime : null;
  }

  private samplePeak(analyser?: AnalyserNode | null): number {
    if (!analyser) return 0;
    analyser.getByteTimeDomainData(this.meterTmp);
    let maxDev = 0;
    for (let i = 0; i < this.meterTmp.length; i += 1) {
      const dev = Math.abs(this.meterTmp[i] - 128) / 128;
      if (dev > maxDev) maxDev = dev;
    }
    return Math.min(1, maxDev * 1.9);
  }

  public readMeters(): AudioMeterReadings {
    const channels = {} as Record<StemId, number>;
    for (const id of STEM_IDS) {
      const analyser =
        this.currentMode === 'stems'
          ? this.stemAnalysers[id]
          : this.dspNodes?.analysers[id];
      channels[id] = this.samplePeak(analyser);
    }
    return {
      channels,
      masterLeft: this.samplePeak(this.masterAnalyserL),
      masterRight: this.samplePeak(this.masterAnalyserR),
    };
  }
}

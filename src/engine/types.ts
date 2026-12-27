export type StemId = 'vocals' | 'drums' | 'bass' | 'instruments';

export const STEM_IDS: readonly StemId[] = [
  'vocals',
  'drums',
  'bass',
  'instruments',
] as const;

export type MixerMode = 'dsp' | 'stems';

export type Locale = 'en' | 'zh';

export type ThemeMode = 'obsidian' | 'alabaster';

export type GridOverlayMode = 'off' | 'axis' | 'thirds' | 'floor';

export type SectionKind =
  | 'intro'
  | 'verse'
  | 'pre-chorus'
  | 'chorus'
  | 'dance-break'
  | 'bridge';

export interface StemChannelState {
  id: StemId;
  /** Linear gain multiplier: 0.0 to 1.5 (1.0 = 0 dB unity). */
  level: number;
  muted: boolean;
  solo: boolean;
  /** Optional loaded file label when in true multi-stem mode. */
  sourceName?: string;
}

export interface MixerState {
  mode: MixerMode;
  masterVolume: number;
  /** 0..1 vocal center cancellation depth used in instant DSP mode. */
  vocalSuppressDepth: number;
  /** When true in DSP mode, emphasizes vocal center extraction when vocals > 1.0. */
  centerFocus: boolean;
  channels: Record<StemId, StemChannelState>;
}

export interface ABLoopState {
  enabled: boolean;
  pointA: number | null;
  pointB: number | null;
}

export interface StepUpConfig {
  enabled: boolean;
  startSpeed: number;
  targetSpeed: number;
  stepSize: number;
  repeatsPerStep: number;
}

export interface StepUpState {
  config: StepUpConfig;
  currentSpeed: number;
  currentStepIndex: number;
  completedRepeatsInStep: number;
  totalLoopsCompleted: number;
  completed: boolean;
}

export interface SectionBookmark {
  id: string;
  label: string;
  kind: SectionKind;
  startSec: number;
  endSec: number;
  note?: string;
  targetSpeed?: number;
}

export interface VideoStageTransform {
  mirrored: boolean;
  zoom: number;
  /** Normalized pan offset in [-0.5, 0.5] clamped by zoom factor. */
  panX: number;
  panY: number;
  panLocked: boolean;
  grid: GridOverlayMode;
  fps: number;
}

export interface MetronomeConfig {
  bpm: number;
  beatsPerBar: number;
  offsetSec: number;
  clickEnabled: boolean;
  countInEnabled: boolean;
  countInBeats: number;
  volume: number;
}

export interface BeatPosition {
  bar: number;
  beat: number;
  beatProgress: number;
  totalBeat: number;
}

export interface PracticeSession {
  version: 1;
  trackId: string;
  title: string;
  durationSec: number;
  bpm: number;
  offsetSec: number;
  beatGrid?: 0 | 4 | 8;
  snapBeats?: boolean;
  speed: number;
  semitones: number;
  preservesPitch: boolean;
  mirrored: boolean;
  loop: ABLoopState;
  stepUp: StepUpConfig;
  mixer: {
    mode: MixerMode;
    vocalSuppressDepth: number;
    channels: Record<StemId, { level: number; muted: boolean; solo: boolean }>;
  };
  sections: SectionBookmark[];
  updatedAt: string;
}

export interface TrackQueueItem {
  id: string;
  title: string;
  subtitle: string;
  sourceType: 'demo' | 'video' | 'audio' | 'stems';
  demoId?: 'urban-120' | 'pocket-96';
  durationSec: number;
  bpm: number;
  objectUrl?: string;
  fileName?: string;
  fileSizeBytes?: number;
  stemUrls?: Partial<Record<StemId, { url: string; name: string }>>;
}

import './styles/deck.css';
import { PedalPanel } from './ui/pedal-panel.js';
import type { PedalAction } from './engine/pedals.js';
import {
  STEM_IDS,
  type ABLoopState,
  type Locale,
  type MetronomeConfig,
  type MixerState,
  type PracticeSession,
  type SectionBookmark,
  type SectionKind,
  type StemId,
  type StepUpState,
  type ThemeMode,
  type TrackQueueItem,
  type VideoStageTransform,
} from './engine/types.js';
import {
  SPEED_PRESETS,
  MIN_LOOP_SPAN_SEC,
  advanceStepUpLoop,
  clampSemitones,
  clampSpeed,
  computeEffectiveBpm,
  computeStepLadder,
  createEmptyABLoop,
  createStepUpState,
  formatSemitones,
  isLoopReady,
  normalizeABLoop,
  setLoopPointA,
  setLoopPointB,
  shouldWrapABLoop,
} from './engine/trainer.js';
import {
  clampBpm,
  computeTapTempo,
  createDefaultMetronomeConfig,
  createPreRollSchedule,
  generateBeatGrid, nextBarTime, nudgeDownbeat, snapToBeat,
  getBeatPosition,
} from './engine/metronome.js';
import {
  SECTION_COLORS,
  SECTION_KINDS,
  createSectionBookmark,
  exportCueSheetCsv,
  exportCueSheetMarkdown,
  extractWaveformPeaks,
  findSectionAtTime,
  formatShortTime,
  formatTimecode,
  loadSessionFromStorage,
  parseSessionJson,
  removeSection,
  saveSessionToStorage,
  serializeSessionJson,
  upsertSection,
} from './engine/sections.js';
import {
  LoopDeckAudioEngine,
  applyMixerPreset,
  clampChannelLevel,
  computeEffectiveChannelGains,
  createInitialMixerState,
  formatGainDb,
  type MixerPresetId,
} from './engine/audio-mixer.js';
import {
  applyPanDelta,
  clampVideoTransform,
  clampZoom,
  createInitialVideoTransform,
  cycleGridMode,
  exportStageSnapshotDataUrl,
  renderVideoStageFrame,
  stepVideoFrame,
} from './engine/video-stage.js';
import {
  DEMO_TRACKS,
  generateProceduralDemoStems,
  mixStemsToStereo,
  type DemoTrackId,
  type GeneratedDemoStems,
} from './engine/demo-track.js';
import { renderTrimmedLoopWav } from './engine/loop-exporter.js';
import {
  exportPracticeLogCsv,
  formatPracticeDuration,
  getTrackMasterySummary,
  loadPracticeLog,
  recordPracticeLoop,
  recordPracticeSeconds,
  resetPracticeLog,
  savePracticeLog,
  type PracticeLogState,
} from './engine/practice-log.js';
import {
  createInitialWebcamState,
  resolveWebcamErrorStatus,
  type WebcamCompareState,
} from './engine/webcam-compare.js';
import {
  detectInitialLocale,
  extractPastedMediaFiles,
  isEditableTarget,
  isInAppWebView,
  LOOPDECK_STEMS_NPX_CMD,
  startLivePrivacyAudit,
  type PrivacyAuditSummary,
} from './engine/privacy-audit.js';
import {
  computeCountInVisualState,
  detectBpmFromPcm,
  type BpmDetectionResult,
} from './engine/bpm-detector.js';
import {
  canvasXToTime,
  getWaveformViewWindow,
  renderWaveformCanvas,
  timeToCanvasX,
} from './ui/waveform-canvas.js';
import { TRANSLATIONS } from './i18n/translations.js';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface LaunchQueueConsumerParams {
  files?: Array<{ getFile: () => Promise<File> }>;
}

interface WindowWithLaunchQueue extends Window {
  launchQueue?: {
    setConsumer: (consumer: (params: LaunchQueueConsumerParams) => void | Promise<void>) => void;
  };
}

function copyTextWithFallback(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    return navigator.clipboard
      .writeText(text)
      .then(() => true)
      .catch(() => fallbackCopyText(text));
  }
  return Promise.resolve(fallbackCopyText(text));
}

function fallbackCopyText(text: string): boolean {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

interface AppState {
  locale: Locale;
  theme: ThemeMode;
  queue: TrackQueueItem[];
  activeTrackId: string;
  durationSec: number;
  currentTimeSec: number;
  isPlaying: boolean;
  speed: number;
  semitones: number;
  preservesPitch: boolean;
  loop: ABLoopState;
  stepUp: StepUpState;
  mixer: MixerState;
  metronome: MetronomeConfig;
  videoTransform: VideoStageTransform;
  sections: SectionBookmark[];
  waveformZoom: number;
  waveformScrollSec: number;
  waveformPeaks: Float32Array;
  bpmDetection: BpmDetectionResult | null;
  countInBeat: number | null;
  countInProgress: number;
  countInTotal: number;
  hoverWaveTime: number | null;
  draggingWaveHandle: 'A' | 'B' | 'scrub' | null;
  exportMenuOpen: boolean;
  queueModalOpen: boolean;
  shortcutsModalOpen: boolean;
  sectionModalOpen: boolean;
  practiceLogModalOpen: boolean;
  pwaGuideOpen: boolean;
  pwaInstalled: boolean;
  pwaStandalone: boolean;
  privacyPopoverOpen: boolean;
  formatTipOpen: boolean;
  webviewBannerVisible: boolean;
  mobileTab: 'stage' | 'mixer' | 'trainer' | 'loop';
  privacyAudit: PrivacyAuditSummary;
  webcam: WebcamCompareState;
  practiceLog: PracticeLogState;
  activePreset: MixerPresetId | null;
  tapTimestamps: number[];
  lastClickTotalBeat: number;
}

const PREF_THEME_KEY = 'loopdeck.pref.theme';
const PREF_LOCALE_KEY = 'loopdeck.pref.locale';

function readInitialPreferences(): { locale: Locale; theme: ThemeMode } {
  const params = new URLSearchParams(window.location.search);
  const qTheme = params.get('theme');

  let savedLocale: string | null = null;
  let savedTheme: string | null = null;
  try {
    savedLocale = localStorage.getItem(PREF_LOCALE_KEY);
    savedTheme = localStorage.getItem(PREF_THEME_KEY);
  } catch {
    // ignore private mode
  }

  const locale: Locale = detectInitialLocale(
    window.location.search,
    savedLocale,
    typeof navigator !== 'undefined' ? navigator.language : '',
  );

  const theme: ThemeMode =
    qTheme === 'alabaster' || qTheme === 'obsidian'
      ? qTheme
      : savedTheme === 'alabaster' || savedTheme === 'obsidian'
        ? savedTheme
        : 'obsidian';

  return { locale, theme };
}

class LoopDeckApp {
  private root: HTMLElement;
  private state: AppState;
  private audio = new LoopDeckAudioEngine();
  private hiddenVideo: HTMLVideoElement;
  private hasVideoFrame = false;
  private demoCache = new Map<DemoTrackId, GeneratedDemoStems>();
  private activeStemsPcm: Record<StemId, Float32Array> | null = null;
  private activeMediaStereoPcm: { left: Float32Array; right: Float32Array; sampleRate: number } | null = null;
  private activeSampleRate = 22050;
  private webcamStream: MediaStream | null = null;
  private deferredPwaPrompt: BeforeInstallPromptEvent | null = null;
  private practiceAccumSec = 0;
  private lastPracticeFlushMs = 0;

  private stageCanvas: HTMLCanvasElement | null = null;
  private waveCanvas: HTMLCanvasElement | null = null;
  private rafId = 0;
  private lastRafMs = 0;
  private countInTimers: number[] = [];
  private countInClock: {
    startPerfMs: number;
    ctxStartTime: number | null;
    beatDurationMs: number;
    totalBeats: number;
    targetOffsetSec: number;
  } | null = null;
  private toastTimer = 0;
  private mediaDragDepth = 0;
  private isDraggingStage = false;
  private lastStageDragX = 0;
  private lastStageDragY = 0;
  private saveTimer = 0;
  private gridVisible = true;
  private snapBeats = false;
  private pedals = new PedalPanel(action => this.performPedalAction(action));

  // Dynamic file inputs
  private mediaFileInput: HTMLInputElement;
  private stemsFileInput: HTMLInputElement;
  private singleStemFileInput: HTMLInputElement;
  private pendingSingleStemId: StemId = 'vocals';
  private sessionFileInput: HTMLInputElement;

  constructor(root: HTMLElement) {
    this.root = root;
    const prefs = readInitialPreferences();
    document.documentElement.setAttribute('data-theme', prefs.theme);
    document.documentElement.lang = prefs.locale === 'zh' ? 'zh-CN' : 'en';

    this.hiddenVideo = document.createElement('video');
    this.hiddenVideo.playsInline = true;
    this.hiddenVideo.crossOrigin = 'anonymous';
    this.hiddenVideo.preload = 'auto';

    // Hidden file pickers
    this.mediaFileInput = document.createElement('input');
    this.mediaFileInput.type = 'file';
    this.mediaFileInput.multiple = true;
    this.mediaFileInput.accept = 'video/*,audio/*,.mp4,.webm,.mov,.mp3,.wav,.m4a,.flac,.ogg';

    this.stemsFileInput = document.createElement('input');
    this.stemsFileInput.type = 'file';
    this.stemsFileInput.multiple = true;
    this.stemsFileInput.accept = 'audio/*,.wav,.mp3,.m4a,.flac,.ogg';

    this.singleStemFileInput = document.createElement('input');
    this.singleStemFileInput.type = 'file';
    this.singleStemFileInput.accept = 'audio/*,.wav,.mp3,.m4a,.flac,.ogg';

    this.sessionFileInput = document.createElement('input');
    this.sessionFileInput.type = 'file';
    this.sessionFileInput.accept = 'application/json,.json';

    const initialDemo = this.getOrGenerateDemo('urban-120');
    const demoMeta = DEMO_TRACKS['urban-120'];
    const queue: TrackQueueItem[] = [
      {
        id: 'demo-urban-120',
        title: demoMeta.title[prefs.locale],
        subtitle: demoMeta.subtitle[prefs.locale],
        sourceType: 'demo',
        demoId: 'urban-120',
        durationSec: demoMeta.durationSec,
        bpm: demoMeta.bpm,
      },
      {
        id: 'demo-pocket-96',
        title: DEMO_TRACKS['pocket-96'].title[prefs.locale],
        subtitle: DEMO_TRACKS['pocket-96'].subtitle[prefs.locale],
        sourceType: 'demo',
        demoId: 'pocket-96',
        durationSec: DEMO_TRACKS['pocket-96'].durationSec,
        bpm: DEMO_TRACKS['pocket-96'].bpm,
      },
    ];

    this.activeStemsPcm = initialDemo.stems;
    this.activeSampleRate = initialDemo.sampleRate;

    this.state = {
      locale: prefs.locale,
      theme: prefs.theme,
      queue,
      activeTrackId: 'demo-urban-120',
      durationSec: demoMeta.durationSec,
      currentTimeSec: 5.35,
      isPlaying: false,
      speed: 0.85,
      semitones: 0,
      preservesPitch: true,
      loop: {
        enabled: true,
        pointA: demoMeta.defaultLoop.pointA,
        pointB: demoMeta.defaultLoop.pointB,
      },
      stepUp: createStepUpState({
        enabled: true,
        startSpeed: 0.7,
        targetSpeed: 1.0,
        stepSize: 0.05,
        repeatsPerStep: 2,
      }),
      mixer: createInitialMixerState('stems'),
      metronome: createDefaultMetronomeConfig(demoMeta.bpm),
      videoTransform: createInitialVideoTransform(),
      sections: [...demoMeta.sections[prefs.locale]],
      waveformZoom: 1,
      waveformScrollSec: 0,
      waveformPeaks: extractWaveformPeaks(initialDemo.mixMono, 420),
      bpmDetection: detectBpmFromPcm(initialDemo.mixMono, initialDemo.sampleRate),
      countInBeat: null,
      countInProgress: 0,
      countInTotal: 4,
      hoverWaveTime: null,
      draggingWaveHandle: null,
      exportMenuOpen: false,
      queueModalOpen: false,
      shortcutsModalOpen: false,
      sectionModalOpen: false,
      practiceLogModalOpen: false,
      pwaGuideOpen: false,
      pwaInstalled: false,
      pwaStandalone:
        Boolean(window.matchMedia?.('(display-mode: standalone)').matches) ||
        (window.navigator as Navigator & { standalone?: boolean }).standalone === true,
      privacyPopoverOpen: false,
      formatTipOpen: false,
      webviewBannerVisible: isInAppWebView(
        typeof navigator !== 'undefined' ? navigator.userAgent : '',
        window.location.search,
      ),
      mobileTab: 'stage',
      privacyAudit: {
        uploadedBytes: 0,
        externalRequests: 0,
        localRequests: 0,
        externalHosts: [],
        lastCheckedAt: Date.now(),
      },
      webcam: createInitialWebcamState(),
      practiceLog: loadPracticeLog(),
      activePreset: 'full',
      tapTimestamps: [],
      lastClickTotalBeat: -1,
    };

    // Hydrate saved localStorage session if available for default track
    const saved = loadSessionFromStorage(this.state.activeTrackId);
    if (saved) {
      this.applyLoadedSession(saved, false);
    }

    this.bindGlobalEvents();
    startLivePrivacyAudit((summary) => {
      this.state.privacyAudit = summary;
      this.syncPrivacyAuditDom();
    });
    this.renderShell();
    this.startLoop();
  }

  private get t() {
    return TRANSLATIONS[this.state.locale];
  }

  private getOrGenerateDemo(demoId: DemoTrackId): GeneratedDemoStems {
    let cached = this.demoCache.get(demoId);
    if (!cached) {
      cached = generateProceduralDemoStems(demoId, 22050);
      this.demoCache.set(demoId, cached);
    }
    return cached;
  }

  private getActiveTrack(): TrackQueueItem {
    return (
      this.state.queue.find((q) => q.id === this.state.activeTrackId) ?? this.state.queue[0]
    );
  }

  private bindGlobalEvents(): void {
    this.mediaFileInput.addEventListener('change', () => {
      if (this.mediaFileInput.files && this.mediaFileInput.files.length > 0) {
        void this.handleDroppedMediaFiles(Array.from(this.mediaFileInput.files));
      }
      this.mediaFileInput.value = '';
    });

    this.stemsFileInput.addEventListener('change', () => {
      if (this.stemsFileInput.files && this.stemsFileInput.files.length > 0) {
        void this.handleLoadFourStems(Array.from(this.stemsFileInput.files));
      }
      this.stemsFileInput.value = '';
    });

    this.singleStemFileInput.addEventListener('change', () => {
      const file = this.singleStemFileInput.files?.[0];
      if (file) {
        void this.handleReplaceSingleStem(this.pendingSingleStemId, file);
      }
      this.singleStemFileInput.value = '';
    });

    this.sessionFileInput.addEventListener('change', () => {
      const file = this.sessionFileInput.files?.[0];
      if (file) {
        void this.handleImportSessionFile(file);
      }
      this.sessionFileInput.value = '';
    });

    this.hiddenVideo.addEventListener('loadeddata', () => {
      this.hasVideoFrame = this.hiddenVideo.videoWidth > 0;
    });

    this.hiddenVideo.addEventListener('ended', () => {
      if (isLoopReady(this.state.loop) && this.state.loop.pointA !== null) {
        this.seekTo(this.state.loop.pointA);
        void this.hiddenVideo.play();
      } else {
        this.pausePlayback();
      }
    });

    // Global drag & drop anywhere on deck
    window.addEventListener('dragenter', (e) => {
      e.preventDefault();
      this.mediaDragDepth += 1;
      const overlay = document.getElementById('stage-drag-overlay');
      overlay?.classList.add('visible');
    });

    window.addEventListener('dragover', (e) => {
      e.preventDefault();
    });

    window.addEventListener('dragleave', (e) => {
      e.preventDefault();
      this.mediaDragDepth = Math.max(0, this.mediaDragDepth - 1);
      if (this.mediaDragDepth === 0) {
        document.getElementById('stage-drag-overlay')?.classList.remove('visible');
      }
    });

    window.addEventListener('drop', (e) => {
      e.preventDefault();
      this.mediaDragDepth = 0;
      document.getElementById('stage-drag-overlay')?.classList.remove('visible');
      const files = Array.from(e.dataTransfer?.files ?? []);
      if (files.length === 0) return;
      void this.handleIncomingFiles(files, 'drop');
    });

    // Global Ctrl+V / Cmd+V file paste (ignored while typing in input/textarea/select)
    window.addEventListener('paste', (e) => {
      if (isEditableTarget(e.target)) return;
      const files = extractPastedMediaFiles(e.clipboardData);
      if (files.length === 0) return;
      e.preventDefault();
      void this.handleIncomingFiles(files, 'paste');
    });

    // PWA Launch Handler API (Open audio/video directly into LoopDeck from OS file manager)
    const winWithLaunch = window as WindowWithLaunchQueue;
    winWithLaunch.launchQueue?.setConsumer(async (launchParams) => {
      const handles = launchParams?.files;
      if (!handles || handles.length === 0) return;
      const loaded: File[] = [];
      for (const handle of handles) {
        try {
          if (typeof handle?.getFile === 'function') {
            loaded.push(await handle.getFile());
          }
        } catch {
          // ignore unreadable handle
        }
      }
      if (loaded.length > 0) {
        await this.handleIncomingFiles(loaded, 'launch');
      }
    });

    // Close dropdown on outside click
    document.addEventListener('click', (e) => {
      const target = e.target as HTMLElement | null;
      if (this.state.exportMenuOpen && !target?.closest('.dropdown-anchor')) {
        this.state.exportMenuOpen = false;
        document.getElementById('export-menu')?.classList.remove('open');
      }
      if (this.state.pwaGuideOpen && !target?.closest('#pwa-install-anchor')) {
        this.state.pwaGuideOpen = false;
        document.getElementById('pwa-guide-box')?.classList.remove('open');
      }
      if (this.state.privacyPopoverOpen && !target?.closest('#privacy-audit-anchor')) {
        this.state.privacyPopoverOpen = false;
        document.getElementById('privacy-audit-popover')?.classList.remove('open');
        document.getElementById('btn-privacy-audit')?.classList.remove('is-open');
      }
      if (this.state.formatTipOpen && !target?.closest('#format-tip-anchor')) {
        this.state.formatTipOpen = false;
        document.getElementById('format-tip-popover')?.classList.remove('open');
        document.getElementById('btn-format-tip')?.classList.remove('hw-btn-active');
      }
    });

    // Capture PWA install prompt for Install Offline App button
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.deferredPwaPrompt = e as BeforeInstallPromptEvent;
      this.syncUi();
    });
    window.addEventListener('appinstalled', () => {
      this.deferredPwaPrompt = null;
      this.state.pwaInstalled = true;
      this.state.pwaGuideOpen = false;
      this.syncUi();
    });

    // Global keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'Escape') {
        this.pedals.cancel();
        this.state.exportMenuOpen = false;
        this.state.queueModalOpen = false;
        this.state.shortcutsModalOpen = false;
        this.state.sectionModalOpen = false;
        this.state.practiceLogModalOpen = false;
        this.state.pwaGuideOpen = false;
        this.state.privacyPopoverOpen = false;
        this.state.formatTipOpen = false;
        document.getElementById('privacy-audit-popover')?.classList.remove('open');
        document.getElementById('btn-privacy-audit')?.classList.remove('is-open');
        document.getElementById('format-tip-popover')?.classList.remove('open');
        document.getElementById('btn-format-tip')?.classList.remove('hw-btn-active');
        this.syncModals();
        return;
      }

      if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (this.state.shortcutsModalOpen && e.key === '?') {
        this.state.shortcutsModalOpen = false;
        this.syncModals();
        return;
      }
      if (document.querySelector('.modal-backdrop.open')) return;
      if (this.pedals.handleKey(e)) {
        e.preventDefault();
        return;
      }
      if (e.key === '?') {
        e.preventDefault();
        this.state.shortcutsModalOpen = !this.state.shortcutsModalOpen;
        this.syncModals();
        return;
      }

      if (e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        void this.toggleWebcamCompare();
      } else if (e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        this.setPointAHere();
      } else if (e.key === 'b' || e.key === 'B') {
        e.preventDefault();
        this.setPointBHere();
      } else if (e.key === 'x' || e.key === 'X') {
        e.preventDefault();
        this.clearLoop();
      } else if (e.key === '[') {
        e.preventDefault();
        this.stepFrame(-1);
      } else if (e.key === ']') {
        e.preventDefault();
        this.stepFrame(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        this.seekTo(this.state.currentTimeSec - 2);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        this.seekTo(this.state.currentTimeSec + 2);
      } else if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') {
        e.preventDefault();
        const stem = STEM_IDS[Number(e.key) - 1];
        this.toggleStemMute(stem);
      } else if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        this.handleTapTempo();
      } else if (e.key === 'k' || e.key === 'K') {
        e.preventDefault();
        this.state.metronome.clickEnabled = !this.state.metronome.clickEnabled;
        this.syncUi();
      } else if (e.key === 'c' || e.key === 'C') {
        e.preventDefault();
        this.state.metronome.countInEnabled = !this.state.metronome.countInEnabled;
        this.syncUi();
      } else if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        this.openAddSectionModal();
      }
    });
  }

  private showToast(msg: string): void {
    const el = document.getElementById('deck-toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      el.classList.remove('show');
    }, 2400);
  }

  private scheduleAutoSave(): void {
    window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => {
      saveSessionToStorage(this.buildPracticeSession());
    }, 300);
  }

  private buildPracticeSession(): PracticeSession {
    const track = this.getActiveTrack();
    return {
      version: 1,
      trackId: track.id,
      title: track.title,
      durationSec: this.state.durationSec,
      bpm: this.state.metronome.bpm,
      offsetSec: this.state.metronome.offsetSec,
      beatGrid: this.gridVisible ? (this.state.metronome.beatsPerBar === 8 ? 8 : 4) : 0,
      snapBeats: this.snapBeats,
      speed: this.state.speed,
      semitones: this.state.semitones,
      preservesPitch: this.state.preservesPitch,
      mirrored: this.state.videoTransform.mirrored,
      loop: { ...this.state.loop },
      stepUp: { ...this.state.stepUp.config },
      mixer: {
        mode: this.state.mixer.mode,
        vocalSuppressDepth: this.state.mixer.vocalSuppressDepth,
        channels: {
          vocals: {
            level: this.state.mixer.channels.vocals.level,
            muted: this.state.mixer.channels.vocals.muted,
            solo: this.state.mixer.channels.vocals.solo,
          },
          drums: {
            level: this.state.mixer.channels.drums.level,
            muted: this.state.mixer.channels.drums.muted,
            solo: this.state.mixer.channels.drums.solo,
          },
          bass: {
            level: this.state.mixer.channels.bass.level,
            muted: this.state.mixer.channels.bass.muted,
            solo: this.state.mixer.channels.bass.solo,
          },
          instruments: {
            level: this.state.mixer.channels.instruments.level,
            muted: this.state.mixer.channels.instruments.muted,
            solo: this.state.mixer.channels.instruments.solo,
          },
        },
      },
      sections: [...this.state.sections],
      updatedAt: new Date().toISOString(),
    };
  }

  private applyLoadedSession(session: PracticeSession, showFeedback = true): void {
    this.state.metronome.bpm = clampBpm(session.bpm);
    this.state.metronome.offsetSec = Math.max(-this.state.durationSec, Math.min(this.state.durationSec, session.offsetSec));
    this.state.metronome.beatsPerBar = session.beatGrid === 8 ? 8 : 4;
    this.gridVisible = session.beatGrid !== 0;
    this.snapBeats = this.gridVisible && session.snapBeats === true;
    this.state.speed = clampSpeed(session.speed);
    this.state.semitones = clampSemitones(session.semitones);
    this.state.preservesPitch = session.preservesPitch;
    this.state.videoTransform.mirrored = session.mirrored;
    this.state.loop = normalizeABLoop(
      session.loop.pointA,
      session.loop.pointB,
      this.state.durationSec,
      session.loop.enabled
    );
    this.state.stepUp = createStepUpState(session.stepUp);
    this.state.mixer.vocalSuppressDepth = session.mixer.vocalSuppressDepth;
    for (const id of STEM_IDS) {
      this.state.mixer.channels[id] = {
        ...this.state.mixer.channels[id],
        ...session.mixer.channels[id],
      };
    }
    if (session.sections.length > 0) {
      this.state.sections = session.sections.map((s) =>
        createSectionBookmark(s, this.state.durationSec)
      );
    }

    this.audio.applyMixerState(this.state.mixer);
    this.audio.setPlaybackParams(this.state.speed, this.state.semitones, this.state.preservesPitch);
    if (showFeedback) {
      this.showToast(this.t.toastSessionImported);
    }
  }

  // --- Playback & Audio Controls ---

  private clearCountIn(): void {
    for (const id of this.countInTimers) {
      window.clearTimeout(id);
    }
    this.countInTimers = [];
    this.countInClock = null;
    this.audio.cancelCountInClicks();
    this.state.countInBeat = null;
    this.state.countInProgress = 0;
    this.syncCountInOverlayDom();
  }

  private togglePlayPause(): void {
    if (this.state.countInBeat !== null || this.countInClock !== null) {
      this.clearCountIn();
      this.syncUi();
      return;
    }
    if (this.state.isPlaying) {
      this.pausePlayback();
      return;
    }

    const startOffset =
      isLoopReady(this.state.loop) &&
      this.state.loop.pointA !== null &&
      this.state.loop.pointB !== null &&
      (this.state.currentTimeSec < this.state.loop.pointA ||
        this.state.currentTimeSec >= this.state.loop.pointB - 0.05)
        ? this.state.loop.pointA
        : this.state.currentTimeSec >= this.state.durationSec - 0.05
          ? 0
          : this.state.currentTimeSec;

    if (this.state.metronome.countInEnabled) {
      this.startWithPreRoll(startOffset);
    } else {
      this.beginActualPlayback(startOffset);
    }
  }

  private startWithPreRoll(targetOffsetSec: number): void {
    this.clearCountIn();
    const effBpm = computeEffectiveBpm(this.state.metronome.bpm, this.state.speed);
    const { cues, totalDurationSec } = createPreRollSchedule(
      effBpm,
      this.state.metronome.countInBeats
    );

    const { ctxStartTime, leadInSec } = this.audio.scheduleCountInClicks(
      cues,
      this.state.metronome.volume
    );
    this.state.currentTimeSec = targetOffsetSec;

    const beatDurationMs = (60 / effBpm) * 1000;
    const totalBeats = cues.length;
    this.countInClock = {
      startPerfMs: performance.now() + leadInSec * 1000,
      ctxStartTime,
      beatDurationMs,
      totalBeats,
      targetOffsetSec,
    };

    this.state.countInBeat = totalBeats;
    this.state.countInProgress = 0;
    this.state.countInTotal = totalBeats;
    this.syncCountInOverlayDom();
    this.syncUi();

    // Safety fallback timer in case background tab throttles requestAnimationFrame
    const launchId = window.setTimeout(() => {
      if (this.countInClock) {
        const offset = this.countInClock.targetOffsetSec;
        this.clearCountIn();
        this.beginActualPlayback(offset);
      }
    }, Math.round((totalDurationSec + leadInSec) * 1000) + 18);
    this.countInTimers.push(launchId);
  }

  private beginActualPlayback(offsetSec: number): void {
    this.clearCountIn();
    this.audio.ensureContext();

    // Ensure demo stems are loaded into Web Audio on first user gesture
    const track = this.getActiveTrack();
    if (track.sourceType === 'demo' && track.demoId && this.activeStemsPcm) {
      this.audio.loadFloat32Stems(this.activeStemsPcm, this.activeSampleRate);
      this.state.mixer.mode = 'stems';
    }

    this.audio.applyMixerState(this.state.mixer);
    this.audio.setPlaybackParams(this.state.speed, this.state.semitones, this.state.preservesPitch);

    this.state.currentTimeSec = offsetSec;
    this.state.isPlaying = true;
    this.state.lastClickTotalBeat = -1;

    if (this.audio.getMode() === 'stems') {
      this.audio.startStems(offsetSec);
    } else {
      this.hiddenVideo.currentTime = offsetSec;
      void this.hiddenVideo.play().catch(() => {
        // autoplay guard fallback
      });
    }

    this.syncUi();
  }

  private pausePlayback(): void {
    this.flushPracticeSeconds();
    this.clearCountIn();
    if (this.audio.getMode() === 'stems') {
      this.state.currentTimeSec = this.audio.getStemCurrentTime();
      this.audio.stopStems();
    } else {
      this.hiddenVideo.pause();
      this.state.currentTimeSec = this.hiddenVideo.currentTime;
    }
    this.state.isPlaying = false;
    this.syncUi();
  }

  private seekTo(timeSec: number): void {
    const clamped = Math.max(0, Math.min(this.state.durationSec, timeSec));
    this.state.currentTimeSec = clamped;
    this.state.lastClickTotalBeat = -1;

    if (this.audio.getMode() === 'stems') {
      if (this.state.isPlaying) {
        this.audio.startStems(clamped);
      }
    } else {
      this.hiddenVideo.currentTime = clamped;
    }
    this.syncLiveReadouts();
  }

  private handleLoopWrap(): void {
    const loopA = this.state.loop.pointA ?? 0;
    const loopB = this.state.loop.pointB ?? this.state.durationSec;
    const track = this.getActiveTrack();
    const activeSec = findSectionAtTime(this.state.sections, (loopA + loopB) / 2);

    // Record completed loop & mastered speed in persisted Practice Log
    this.flushPracticeSeconds();
    this.state.practiceLog = recordPracticeLoop(this.state.practiceLog, {
      trackId: track.id,
      trackTitle: track.title,
      sectionId: activeSec?.id ?? null,
      sectionLabel: activeSec?.label ?? 'A-B Loop',
      speed: this.state.speed,
      loopDurationSec: Math.max(0.5, (loopB - loopA) / Math.max(0.25, this.state.speed)),
    });
    savePracticeLog(this.state.practiceLog);

    // Advance Step-Up Tempo Trainer if active
    if (this.state.stepUp.config.enabled) {
      const res = advanceStepUpLoop(this.state.stepUp);
      this.state.stepUp = res.state;
      if (res.steppedUp) {
        this.state.speed = res.newSpeed;
        this.audio.setPlaybackParams(
          this.state.speed,
          this.state.semitones,
          this.state.preservesPitch
        );
        this.showToast(`${this.t.toastStepUpAdvanced} ${res.newSpeed.toFixed(2)}×`);
      } else if (res.reachedTarget) {
        this.showToast(this.t.toastStepUpMastered);
      }
      this.syncUi();
    } else {
      this.syncUi();
    }

    this.seekTo(loopA);
  }

  private flushPracticeSeconds(): void {
    if (this.practiceAccumSec < 0.25) return;
    const track = this.getActiveTrack();
    const activeSec = findSectionAtTime(this.state.sections, this.state.currentTimeSec);
    this.state.practiceLog = recordPracticeSeconds(this.state.practiceLog, {
      trackId: track.id,
      trackTitle: track.title,
      sectionId: activeSec?.id ?? null,
      sectionLabel: activeSec?.label ?? null,
      deltaSec: this.practiceAccumSec,
      speed: this.state.speed,
    });
    this.practiceAccumSec = 0;
    savePracticeLog(this.state.practiceLog);
  }

  // --- Local Side-by-Side Webcam Mirror Compare (W) ---

  private stopWebcamStream(): void {
    if (this.webcamStream) {
      for (const t of this.webcamStream.getTracks()) {
        t.stop();
      }
      this.webcamStream = null;
    }
    const vid = document.getElementById('webcam-video') as HTMLVideoElement | null;
    if (vid) {
      vid.srcObject = null;
    }
  }

  private async toggleWebcamCompare(): Promise<void> {
    if (this.state.webcam.enabled) {
      this.stopWebcamStream();
      this.state.webcam = {
        ...this.state.webcam,
        enabled: false,
        status: 'off',
        errorCode: null,
      };
      this.syncUi();
      return;
    }
    await this.startWebcamCompare();
  }

  private async startWebcamCompare(): Promise<void> {
    this.stopWebcamStream();
    this.state.webcam = {
      ...this.state.webcam,
      enabled: true,
      status: 'requesting',
      errorCode: null,
    };
    this.syncUi();

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      this.state.webcam = {
        ...this.state.webcam,
        enabled: true,
        status: 'unavailable',
        errorCode: 'MediaDevicesUnavailable',
      };
      this.syncUi();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      if (!this.state.webcam.enabled) {
        for (const t of stream.getTracks()) t.stop();
        return;
      }

      this.webcamStream = stream;
      this.state.webcam = {
        ...this.state.webcam,
        enabled: true,
        status: 'active',
        errorCode: null,
      };
      this.attachWebcamVideoElement();
      this.syncUi();
    } catch (err) {
      const resolved = resolveWebcamErrorStatus(err);
      this.state.webcam = {
        ...this.state.webcam,
        enabled: true,
        status: resolved.status,
        errorCode: resolved.code,
      };
      this.syncUi();
    }
  }

  private attachWebcamVideoElement(): void {
    const vid = document.getElementById('webcam-video') as HTMLVideoElement | null;
    if (!vid || !this.webcamStream) return;
    if (vid.srcObject !== this.webcamStream) {
      vid.srcObject = this.webcamStream;
    }
    void vid.play().catch(() => {
      // autoplay handled gracefully
    });
  }

  // --- Track & Media Loading ---

  private async selectQueueTrack(trackId: string): Promise<void> {
    const item = this.state.queue.find((q) => q.id === trackId);
    if (!item) return;

    this.pausePlayback();
    window.clearTimeout(this.saveTimer);
    saveSessionToStorage(this.buildPracticeSession());
    this.state.activeTrackId = item.id;
    this.state.metronome.offsetSec = 0;
    this.hasVideoFrame = false;

    if (item.sourceType === 'demo' && item.demoId) {
      const demo = this.getOrGenerateDemo(item.demoId);
      const meta = DEMO_TRACKS[item.demoId];
      this.activeStemsPcm = demo.stems;
      this.activeSampleRate = demo.sampleRate;
      this.state.durationSec = meta.durationSec;
      this.state.currentTimeSec = meta.defaultLoop.pointA;
      this.state.metronome.bpm = meta.bpm;
      this.state.loop = {
        enabled: true,
        pointA: meta.defaultLoop.pointA,
        pointB: meta.defaultLoop.pointB,
      };
      this.state.sections = [...meta.sections[this.state.locale]];
      this.state.waveformPeaks = extractWaveformPeaks(demo.mixMono, 420);
      this.state.bpmDetection = detectBpmFromPcm(demo.mixMono, demo.sampleRate);
      this.state.metronome.offsetSec = this.state.bpmDetection.firstBeatSec;
      this.state.mixer.mode = 'stems';
      this.audio.setMode('stems');
      for (const id of STEM_IDS) {
        delete this.state.mixer.channels[id].sourceName;
      }
    } else if (item.objectUrl) {
      this.activeStemsPcm = null;
      this.hiddenVideo.src = item.objectUrl;
      this.hiddenVideo.load();
      this.audio.attachMediaElement(this.hiddenVideo);
      this.state.mixer.mode = 'dsp';
      await new Promise<void>((resolve) => {
        const onMeta = () => {
          this.hiddenVideo.removeEventListener('loadedmetadata', onMeta);
          resolve();
        };
        this.hiddenVideo.addEventListener('loadedmetadata', onMeta, { once: true });
        window.setTimeout(resolve, 1500);
      });
      const dur =
        Number.isFinite(this.hiddenVideo.duration) && this.hiddenVideo.duration > 0
          ? this.hiddenVideo.duration
          : item.durationSec || 30;
      item.durationSec = dur;
      this.state.durationSec = dur;
      this.state.currentTimeSec = 0;
      this.state.loop = normalizeABLoop(0, Math.min(dur, 8), dur, false);
      this.state.sections = [
        createSectionBookmark({ label: 'Intro', kind: 'intro', startSec: 0, endSec: Math.min(dur, dur * 0.25) }, dur),
        createSectionBookmark({ label: 'Section A', kind: 'verse', startSec: dur * 0.25, endSec: dur * 0.6 }, dur),
        createSectionBookmark({ label: 'Chorus / Break', kind: 'dance-break', startSec: dur * 0.6, endSec: dur }, dur),
      ];
      // Decode real audio waveform peaks & auto-detect BPM in browser RAM
      const hasSavedSession = Boolean(loadSessionFromStorage(item.id));
      void this.decodeWaveformFromUrl(item.objectUrl, item.id, !hasSavedSession);
    }

    const saved = loadSessionFromStorage(item.id);
    if (saved) {
      this.applyLoadedSession(saved, false);
    }

    this.state.queueModalOpen = false;
    this.syncModals();
    this.syncUi();
  }

  private async decodeWaveformFromUrl(
    url: string,
    trackId: string,
    applyDetectedBpm = true
  ): Promise<void> {
    const originalOffset = this.state.metronome.offsetSec;
    const originalBpm = this.state.metronome.bpm;
    try {
      const resp = await fetch(url);
      const ab = await resp.arrayBuffer();
      const ctx = this.audio.ensureContext();
      const decoded = await ctx.decodeAudioData(ab.slice(0));
      const ch0 = decoded.getChannelData(0);
      const ch1 = decoded.numberOfChannels > 1 ? decoded.getChannelData(1) : ch0;
      const leftCopy = new Float32Array(ch0);
      const rightCopy = new Float32Array(ch1);
      this.activeMediaStereoPcm = {
        left: leftCopy,
        right: rightCopy,
        sampleRate: decoded.sampleRate,
      };
      this.state.waveformPeaks = extractWaveformPeaks(leftCopy, 480);
      if (this.state.activeTrackId === trackId) {
        const detected = detectBpmFromPcm(leftCopy, decoded.sampleRate);
        this.state.bpmDetection = detected;
        if (applyDetectedBpm && detected.confidence >= 0.2 &&
            this.state.metronome.offsetSec === originalOffset && this.state.metronome.bpm === originalBpm) {
          this.state.metronome.bpm = clampBpm(detected.bpm);
          this.state.metronome.offsetSec = detected.firstBeatSec;
          const qItem = this.state.queue.find((q) => q.id === trackId);
          if (qItem) qItem.bpm = Math.round(detected.bpm);
          this.scheduleAutoSave();
          this.showToast(
            `${this.t.toastBpmDetected} ${detected.bpm.toFixed(1)} BPM (${Math.round(detected.confidence * 100)}%)`
          );
        }
        this.syncUi();
      }
    } catch {
      // Synthesize smooth fallback envelope if container audio codec cannot decode directly
      const fallback = new Float32Array(420);
      for (let i = 0; i < fallback.length; i += 1) {
        fallback[i] = 0.25 + 0.55 * Math.abs(Math.sin(i * 0.19) * Math.cos(i * 0.05));
      }
      this.state.waveformPeaks = fallback;
    }
  }

  private async handleIncomingFiles(
    files: File[],
    source: 'drop' | 'paste' | 'launch',
  ): Promise<void> {
    if (files.length === 0) return;

    const jsonFile = files.find((f) => f.name.toLowerCase().endsWith('.json'));
    if (jsonFile && files.length === 1) {
      await this.handleImportSessionFile(jsonFile);
      return;
    }

    const audioFiles = files.filter((f) => /\.(wav|mp3|m4a|flac|ogg)$/i.test(f.name));
    const looksLikeStems =
      audioFiles.length >= 2 &&
      audioFiles.some((f) => /(vocal|drum|bass|other|inst|music|accompaniment)/i.test(f.name));
    if (looksLikeStems) {
      await this.handleLoadFourStems(audioFiles);
      return;
    }

    await this.handleDroppedMediaFiles(files, source === 'paste' ? this.t.toastMediaPasted : undefined);
  }

  private async handleDroppedMediaFiles(files: File[], toastOverride?: string): Promise<void> {
    const mediaFiles = files.filter((f) =>
      /\.(mp4|webm|mov|m4v|mp3|wav|m4a|flac|ogg|aac)$/i.test(f.name) ||
      f.type.startsWith('video/') ||
      f.type.startsWith('audio/')
    );
    if (mediaFiles.length === 0) return;

    let firstAddedId: string | null = null;
    for (const file of mediaFiles) {
      const url = URL.createObjectURL(file);
      const id = `local-${file.name}-${file.size}`.replace(/[^a-zA-Z0-9_-]/g, '_');
      const isVideo = file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v)$/i.test(file.name);
      const existing = this.state.queue.find((q) => q.id === id);
      if (!existing) {
        this.state.queue.push({
          id,
          title: file.name.replace(/\.[^.]+$/, ''),
          subtitle: `${isVideo ? 'Video' : 'Audio'} · ${(file.size / (1024 * 1024)).toFixed(1)} MB`,
          sourceType: isVideo ? 'video' : 'audio',
          durationSec: 30,
          bpm: 120,
          objectUrl: url,
          fileName: file.name,
          fileSizeBytes: file.size,
        });
      }
      if (!firstAddedId) firstAddedId = id;
    }

    if (firstAddedId) {
      await this.selectQueueTrack(firstAddedId);
      this.showToast(toastOverride ?? this.t.toastMediaLoaded);
    }
  }

  private matchStemIdFromName(fileName: string, fallbackIdx: number): StemId {
    const low = fileName.toLowerCase();
    if (/vocal|voice|sing|acapella/.test(low)) return 'vocals';
    if (/drum|perc|kick|beat|rhythm/.test(low)) return 'drums';
    if (/bass|sub|low/.test(low)) return 'bass';
    if (/other|inst|guitar|piano|synth|melody|music|keys/.test(low)) return 'instruments';
    return STEM_IDS[fallbackIdx % STEM_IDS.length];
  }

  private async handleLoadFourStems(files: File[]): Promise<void> {
    this.pausePlayback();
    this.audio.ensureContext();
    const assigned = new Set<StemId>();
    let maxDur = 0;
    const pcmMap: Partial<Record<StemId, Float32Array>> = {};
    let sampleRate = 44100;

    for (let i = 0; i < files.length; i += 1) {
      const f = files[i];
      let stemId = this.matchStemIdFromName(f.name, i);
      if (assigned.has(stemId)) {
        const free = STEM_IDS.find((id) => !assigned.has(id));
        if (!free) continue;
        stemId = free;
      }
      assigned.add(stemId);
      const ab = await f.arrayBuffer();
      const decoded = await this.audio.loadStemAudioFile(stemId, ab);
      sampleRate = decoded.sampleRate;
      maxDur = Math.max(maxDur, decoded.duration);
      pcmMap[stemId] = decoded.getChannelData(0);
      this.state.mixer.channels[stemId].sourceName = f.name;
    }

    if (maxDur > 0) {
      const len = Math.round(maxDur * sampleRate);
      const complete: Record<StemId, Float32Array> = {
        vocals: pcmMap.vocals ?? new Float32Array(len),
        drums: pcmMap.drums ?? new Float32Array(len),
        bass: pcmMap.bass ?? new Float32Array(len),
        instruments: pcmMap.instruments ?? new Float32Array(len),
      };
      this.activeStemsPcm = complete;
      this.activeSampleRate = sampleRate;
      const mix = mixStemsToStereo(complete, { vocals: 1, drums: 1, bass: 1, instruments: 1 });
      this.state.waveformPeaks = extractWaveformPeaks(mix.left, 480);
      const detected = detectBpmFromPcm(mix.left, sampleRate);
      this.state.bpmDetection = detected;
      if (detected.confidence >= 0.2) {
        this.state.metronome.bpm = clampBpm(detected.bpm);
        this.state.metronome.offsetSec = detected.firstBeatSec;
      }
      this.state.durationSec = maxDur;
      this.state.currentTimeSec = 0;
      this.state.mixer.mode = 'stems';
      this.audio.setMode('stems');
      this.showToast(this.t.toastStemsLoaded);
      this.syncUi();
    }
  }

  private async handleReplaceSingleStem(stemId: StemId, file: File): Promise<void> {
    const ab = await file.arrayBuffer();
    const decoded = await this.audio.loadStemAudioFile(stemId, ab);
    this.state.mixer.channels[stemId].sourceName = file.name;
    if (this.activeStemsPcm) {
      this.activeStemsPcm = {
        ...this.activeStemsPcm,
        [stemId]: decoded.getChannelData(0),
      };
    }
    this.state.mixer.mode = 'stems';
    this.audio.setMode('stems');
    this.showToast(`${this.t.stems[stemId]} ← ${file.name}`);
    this.syncUi();
  }

  // --- Stage, Loop, Mixer, Trainer Actions ---

  private toggleMirror(): void {
    this.state.videoTransform.mirrored = !this.state.videoTransform.mirrored;
    this.showToast(
      this.state.videoTransform.mirrored ? this.t.toastMirroredOn : this.t.toastMirroredOff
    );
    this.scheduleAutoSave();
    this.syncUi();
  }

  private stepFrame(delta: number): void {
    if (this.state.isPlaying) this.pausePlayback();
    const next = stepVideoFrame(
      this.state.currentTimeSec,
      delta,
      this.state.videoTransform.fps,
      this.state.durationSec
    );
    this.seekTo(next);
  }

  private performPedalAction(action: PedalAction): void {
    switch (action) {
      case 'play': return this.togglePlayPause();
      case 'restart': return this.jumpToPointA();
      case 'mirror': return this.toggleMirror();
      case 'loop': return this.toggleLoopEnabled();
      case 'next': {
        const time = nextBarTime(this.state.currentTimeSec, this.state.metronome, this.state.durationSec);
        if (this.state.loop.enabled && this.state.loop.pointB !== null && time >= this.state.loop.pointB) {
          this.state.loop.enabled = false;
          this.scheduleAutoSave();
          this.syncUi();
        }
        return this.seekTo(time);
      }
      case 'slower':
      case 'faster':
        this.state.speed = clampSpeed(this.state.speed + (action === 'slower' ? -0.05 : 0.05));
        this.audio.setPlaybackParams(this.state.speed, this.state.semitones, this.state.preservesPitch);
        this.scheduleAutoSave();
        this.syncUi();
    }
  }

  private handleTime(time: number, point: 'A' | 'B'): number {
    if (!this.snapBeats) return time;
    const { durationSec, metronome, loop } = this.state;
    const min = point === 'B' ? (loop.pointA ?? 0) + MIN_LOOP_SPAN_SEC : 0;
    const max = point === 'A' && loop.pointB !== null ? loop.pointB - MIN_LOOP_SPAN_SEC : durationSec;
    return snapToBeat(time, metronome.bpm, metronome.offsetSec, durationSec, min, max);
  }

  private setPointAHere(): void {
    this.state.loop = setLoopPointA(
      this.state.loop,
      this.handleTime(this.state.currentTimeSec, 'A'),
      this.state.durationSec
    );
    this.scheduleAutoSave();
    this.syncUi();
  }

  private setPointBHere(): void {
    this.state.loop = setLoopPointB(
      this.state.loop,
      this.handleTime(this.state.currentTimeSec, 'B'),
      this.state.durationSec
    );
    this.scheduleAutoSave();
    this.syncUi();
  }

  private toggleLoopEnabled(): void {
    if (this.state.loop.pointA !== null && this.state.loop.pointB !== null) {
      this.state.loop.enabled = !this.state.loop.enabled;
    } else {
      this.state.loop = normalizeABLoop(
        this.state.currentTimeSec,
        Math.min(this.state.durationSec, this.state.currentTimeSec + 4),
        this.state.durationSec,
        true
      );
    }
    this.scheduleAutoSave();
    this.syncUi();
  }

  private clearLoop(): void {
    this.state.loop = createEmptyABLoop();
    this.scheduleAutoSave();
    this.syncUi();
  }

  private jumpToPointA(): void {
    const dest = this.state.loop.pointA ?? 0;
    this.seekTo(dest);
  }

  private toggleStemMute(id: StemId): void {
    this.state.mixer.channels[id].muted = !this.state.mixer.channels[id].muted;
    this.state.activePreset = null;
    this.audio.applyMixerState(this.state.mixer);
    this.scheduleAutoSave();
    this.syncUi();
  }

  private toggleStemSolo(id: StemId): void {
    this.state.mixer.channels[id].solo = !this.state.mixer.channels[id].solo;
    this.state.activePreset = null;
    this.audio.applyMixerState(this.state.mixer);
    this.scheduleAutoSave();
    this.syncUi();
  }

  private setStemLevel(id: StemId, level: number): void {
    this.state.mixer.channels[id].level = clampChannelLevel(level);
    this.state.activePreset = null;
    this.audio.applyMixerState(this.state.mixer);
    this.scheduleAutoSave();
    this.syncMixerFadersDom();
  }

  private handleTapTempo(): void {
    const now = performance.now();
    this.state.tapTimestamps.push(now);
    if (this.state.tapTimestamps.length > 16) {
      this.state.tapTimestamps.shift();
    }
    const res = computeTapTempo(this.state.tapTimestamps);
    if (res.bpm !== null) {
      this.state.metronome.bpm = res.bpm;
      this.scheduleAutoSave();
      this.syncUi();
    }
  }

  private getActiveMonoPcmForBpm(): { pcm: Float32Array; sampleRate: number } | null {
    if (this.activeStemsPcm) {
      const mix = mixStemsToStereo(this.activeStemsPcm, {
        vocals: 0.85,
        drums: 1.2,
        bass: 1.0,
        instruments: 0.85,
      });
      return { pcm: mix.left, sampleRate: this.activeSampleRate };
    }
    if (this.activeMediaStereoPcm) {
      return {
        pcm: this.activeMediaStereoPcm.left,
        sampleRate: this.activeMediaStereoPcm.sampleRate,
      };
    }
    return null;
  }

  private handleAutoDetectBpm(): void {
    const source = this.getActiveMonoPcmForBpm();
    if (!source) {
      this.showToast(this.t.toastBpmUnavailable);
      return;
    }
    const detected = detectBpmFromPcm(source.pcm, source.sampleRate);
    this.state.bpmDetection = detected;
    this.state.metronome.bpm = clampBpm(detected.bpm);
    this.state.metronome.offsetSec = detected.firstBeatSec;
    const track = this.getActiveTrack();
    track.bpm = Math.round(detected.bpm);
    this.scheduleAutoSave();
    this.syncUi();
    this.showToast(
      `${this.t.toastBpmDetected} ${detected.bpm.toFixed(1)} BPM (${Math.round(detected.confidence * 100)}%)`
    );
  }

  private handleOctaveBpm(multiplier: 0.5 | 2): void {
    const nextBpm = clampBpm(this.state.metronome.bpm * multiplier);
    this.state.metronome.bpm = nextBpm;
    const track = this.getActiveTrack();
    track.bpm = Math.round(nextBpm);
    this.scheduleAutoSave();
    this.syncUi();
    this.showToast(`${this.t.toastBpmOctave} ${nextBpm.toFixed(1)} BPM`);
  }

  // --- Exports & Section Modal ---

  private downloadBlob(blob: Blob, fileName: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  private exportSessionJson(): void {
    const session = this.buildPracticeSession();
    const json = serializeSessionJson(session);
    this.downloadBlob(
      new Blob([json], { type: 'application/json' }),
      `${session.trackId}.loopdeck.json`
    );
    this.showToast(this.t.toastSessionExported);
  }

  private exportAbMixdownWav(): void {
    const startSec =
      isLoopReady(this.state.loop) && this.state.loop.pointA !== null ? this.state.loop.pointA : 0;
    const endSec =
      isLoopReady(this.state.loop) && this.state.loop.pointB !== null
        ? this.state.loop.pointB
        : this.state.durationSec;

    if (!this.activeStemsPcm && !this.activeMediaStereoPcm) {
      this.showToast(this.t.toastWavUnavailable);
      return;
    }

    const effective = computeEffectiveChannelGains(this.state.mixer.channels);
    const rendered = renderTrimmedLoopWav({
      trackId: this.state.activeTrackId,
      sampleRate: this.activeStemsPcm
        ? this.activeSampleRate
        : this.activeMediaStereoPcm!.sampleRate,
      startSec,
      endSec,
      speed: this.state.speed,
      preservesPitch: this.state.preservesPitch,
      masterVolume: this.state.mixer.masterVolume,
      stems: this.activeStemsPcm ?? undefined,
      effectiveGains: this.activeStemsPcm ? effective : undefined,
      sourceStereo: this.activeStemsPcm ? undefined : this.activeMediaStereoPcm ?? undefined,
    });

    const safeBytes = new Uint8Array(rendered.wavBytes.byteLength);
    safeBytes.set(rendered.wavBytes);
    this.downloadBlob(
      new Blob([safeBytes], { type: 'audio/wav' }),
      rendered.suggestedFileName
    );
    this.showToast(
      `${this.t.toastWavExported} (${this.state.speed.toFixed(2)}× · ${rendered.durationSec.toFixed(1)}s)`
    );
  }

  private exportCueMd(): void {
    const session = this.buildPracticeSession();
    const md = exportCueSheetMarkdown(session);
    this.downloadBlob(new Blob([md], { type: 'text/markdown' }), `${session.trackId}-cuesheet.md`);
    this.showToast(this.t.toastMdExported);
  }

  private exportCueCsv(): void {
    const session = this.buildPracticeSession();
    const csv = exportCueSheetCsv(session);
    this.downloadBlob(new Blob([csv], { type: 'text/csv' }), `${session.trackId}-sections.csv`);
    this.showToast(this.t.toastCsvExported);
  }

  private async handleImportSessionFile(file: File): Promise<void> {
    const text = await file.text();
    const res = parseSessionJson(text);
    if (!res.ok) {
      this.showToast(`${this.t.toastSessionError}${res.error}`);
      return;
    }
    this.applyLoadedSession(res.session, true);
    this.syncUi();
  }

  private openAddSectionModal(): void {
    this.state.sectionModalOpen = true;
    this.syncModals();
    const startInput = document.getElementById('sec-start-input') as HTMLInputElement | null;
    const endInput = document.getElementById('sec-end-input') as HTMLInputElement | null;
    const speedInput = document.getElementById('sec-speed-input') as HTMLInputElement | null;
    const labelInput = document.getElementById('sec-label-input') as HTMLInputElement | null;
    const noteInput = document.getElementById('sec-note-input') as HTMLInputElement | null;

    const defStart =
      isLoopReady(this.state.loop) && this.state.loop.pointA !== null
        ? this.state.loop.pointA
        : this.state.currentTimeSec;
    const defEnd =
      isLoopReady(this.state.loop) && this.state.loop.pointB !== null
        ? this.state.loop.pointB
        : Math.min(this.state.durationSec, defStart + 4);

    if (startInput) startInput.value = defStart.toFixed(2);
    if (endInput) endInput.value = defEnd.toFixed(2);
    if (speedInput) speedInput.value = this.state.speed.toFixed(2);
    if (labelInput) {
      labelInput.value = '';
      labelInput.focus();
    }
    if (noteInput) noteInput.value = '';
  }

  private submitNewSection(e: Event): void {
    e.preventDefault();
    const label = (document.getElementById('sec-label-input') as HTMLInputElement)?.value ?? '';
    const kind =
      ((document.getElementById('sec-kind-input') as HTMLSelectElement)?.value as SectionKind) ||
      'dance-break';
    const startSec = Number(
      (document.getElementById('sec-start-input') as HTMLInputElement)?.value ?? 0
    );
    const endSec = Number(
      (document.getElementById('sec-end-input') as HTMLInputElement)?.value ?? 4
    );
    const targetSpeed = Number(
      (document.getElementById('sec-speed-input') as HTMLInputElement)?.value ?? this.state.speed
    );
    const note = (document.getElementById('sec-note-input') as HTMLInputElement)?.value ?? '';

    const next = createSectionBookmark(
      {
        label: label.trim() || this.t.sectionKinds[kind],
        kind,
        startSec,
        endSec,
        note,
        targetSpeed: Number.isFinite(targetSpeed) ? clampSpeed(targetSpeed) : undefined,
      },
      this.state.durationSec
    );

    this.state.sections = upsertSection(this.state.sections, next);
    this.state.sectionModalOpen = false;
    this.scheduleAutoSave();
    this.syncModals();
    this.syncUi();
    this.showToast(this.t.toastSectionAdded);
  }

  // --- Shell Rendering & Binding ---

  private renderShell(): void {
    const t = this.t;
    const zh = this.state.locale === 'zh';
    const track = this.getActiveTrack();

    this.root.innerHTML = `
      <div class="deck-shell">
        ${
          this.state.webviewBannerVisible
            ? `
        <div id="webview-guard-banner" class="webview-guard-banner" role="region" aria-label="In-app browser notice">
          <div class="webview-guard-copy">
            <span class="led led-orange"></span>
            <span>${t.webviewGuardText}</span>
          </div>
          <div class="webview-guard-actions">
            <button id="btn-webview-copy" class="hw-btn hw-btn-xs hw-btn-orange" type="button">${t.webviewCopyLink}</button>
            <button id="btn-webview-dismiss" class="hw-btn hw-btn-xs" type="button" aria-label="${t.webviewDismiss}">×</button>
          </div>
        </div>`
            : ''
        }
        <header class="deck-header">
          <div class="brand-group">
            <div class="brand-mark" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <path d="M3 6.5v11M21 6.5v11M3 6.5h3M3 17.5h3M21 6.5h-3M21 17.5h-3" stroke="currentColor" stroke-width="1.75" stroke-linecap="square"/>
                <path d="M7.5 12h1.5V8.5h2v7h2V9.5h2v5h1.5" stroke="#F97316" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
            </div>
            <div class="brand-title-wrap">
              <span class="brand-title"><span class="brand-title-full">${t.appName}</span><span class="brand-title-short">LoopDeck</span></span>
              <div class="dropdown-anchor" id="privacy-audit-anchor">
                <button id="btn-privacy-audit" class="offline-pill offline-pill-btn mono" type="button" aria-haspopup="dialog" aria-expanded="${this.state.privacyPopoverOpen}">
                  <span class="led led-emerald" id="led-privacy-status"></span>
                  <span class="offline-pill-full">${t.offlineBadge}</span>
                  <span class="offline-pill-short">${t.privacyShortPill}</span>
                </button>
                <div id="privacy-audit-popover" class="privacy-popover ${this.state.privacyPopoverOpen ? 'open' : ''}" role="dialog" aria-label="${t.privacyTitle}">
                  <div class="privacy-popover-head">
                    <span class="privacy-popover-title"><span class="led led-emerald"></span><strong>${t.privacyTitle}</strong></span>
                    <button id="btn-privacy-close" class="hw-btn hw-btn-xs" type="button">×</button>
                  </div>
                  <div class="privacy-metric-line mono">
                    <span>${t.privacyExternal}</span>
                    <strong id="privacy-external-val" style="color:var(--emerald)">0</strong>
                    <span id="privacy-observed-info">${t.privacyNoUpload}</span>
                  </div>
                  <div class="privacy-meta-grid mono">
                    <div>
                      <span class="privacy-k">${t.privacyObserverLabel}</span>
                      <span class="privacy-v" style="color:var(--emerald)">${t.privacyObserverLive}</span>
                    </div>
                    <div>
                      <span class="privacy-k">${t.privacyLocalLoads}</span>
                      <span class="privacy-v" id="privacy-local-val">0</span>
                    </div>
                  </div>
                  <p class="privacy-tip">${t.privacyAirplaneTip}</p>
                </div>
              </div>
            </div>
          </div>

          <div class="header-center">
            <button id="btn-open-queue" class="track-readout-pill" type="button">
              <span class="track-mode-tag mono" id="header-mode-tag">4-STEM</span>
              <span class="track-readout-title" id="header-track-title">${escapeHtml(track.title)}</span>
              <span class="mono" style="font-size:10.5px;color:var(--ink-muted)" id="header-queue-count">${t.queueBtn} (${this.state.queue.length})</span>
            </button>
          </div>

          <div class="header-actions">
            <button id="btn-import-media" class="hw-btn" type="button"><span class="btn-label-full">${t.importMediaBtn}</span><span class="btn-label-short">${this.state.locale === 'zh' ? '打开' : 'Open'}</span></button>
            <button id="btn-import-stems" class="hw-btn" type="button">${t.importStemsBtn}</button>

            <div class="dropdown-anchor">
              <button id="btn-export-toggle" class="hw-btn" type="button">${t.exportBtn} ▾</button>
              <div id="export-menu" class="dropdown-menu">
                <button class="dropdown-item" data-export="wav" type="button">
                  <span>${t.exportAbWav}</span><span class="mono" style="color:var(--orange)">WAV</span>
                </button>
                <button class="dropdown-item" data-export="json" type="button">
                  <span>${t.exportSessionJson}</span><span class="mono">JSON</span>
                </button>
                <button class="dropdown-item" data-export="md" type="button">
                  <span>${t.exportCueMd}</span><span class="mono">MD</span>
                </button>
                <button class="dropdown-item" data-export="csv" type="button">
                  <span>${t.exportCueCsv}</span><span class="mono">CSV</span>
                </button>
                <div class="dropdown-sep"></div>
                <button class="dropdown-item" data-export="import-json" type="button">
                  <span>${t.importSessionJson}</span><span class="mono">↑</span>
                </button>
              </div>
            </div>

            <button id="btn-practice-log" class="hw-btn hw-btn-sm" type="button">
              <span class="led led-emerald"></span>
              ${t.practiceLogBtn}
              <span id="badge-log-loops" class="kbd-hint mono">0</span>
            </button>

            ${
              !this.state.pwaStandalone
                ? `
            <div class="dropdown-anchor" id="pwa-install-anchor">
              <button id="btn-install-pwa" class="hw-btn hw-btn-sm" type="button">
                ${this.state.pwaInstalled ? t.installedAppBtn : t.installAppBtn}
              </button>
              <div id="pwa-guide-box" class="pwa-guide-box">
                <strong>${t.installGuideTitle}</strong>
                <p>${t.installGuideBody}</p>
              </div>
            </div>`
                : ''
            }

            <button id="btn-shortcuts" class="hw-btn hw-btn-sm" type="button">${t.shortcutsBtn} <span class="kbd-hint">?</span></button>
            <button id="btn-theme" class="hw-btn hw-btn-sm" type="button">${this.state.theme === 'obsidian' ? t.themeAlabaster : t.themeObsidian}</button>
            <button id="btn-locale" class="hw-btn hw-btn-sm mono" type="button">${this.state.locale === 'en' ? '中文' : 'EN'}</button>
          </div>
        </header>

        <main class="deck-workspace" id="deck-workspace" data-mobile-tab="${this.state.mobileTab}">
          <!-- LEFT: 60FPS DANCE MIRROR STAGE + TRANSPORT -->
          <section class="deck-panel stage-panel">
            <div class="stage-toolbar">
              <div class="toolbar-group">
                <button id="btn-mirror" class="hw-btn hw-btn-sm" type="button">
                  <span class="led" id="led-mirror"></span>
                  ${t.mirrorFlip}
                  <span class="kbd-hint" data-pedal-hint="mirror">M</span>
                </button>
                <button id="btn-webcam" class="hw-btn hw-btn-sm" type="button">
                  <span class="led" id="led-webcam"></span>
                  ${t.webcamCompareBtn}
                  <span class="kbd-hint">W</span>
                </button>
                <div class="toolbar-divider"></div>
                <span style="font-size:11px;color:var(--ink-secondary);font-weight:600">${t.zoomLabel}</span>
                <input id="range-zoom" class="hw-range" style="width:52px;flex:none" type="range" min="1" max="3" step="0.05" value="${this.state.videoTransform.zoom}" />
                <span id="val-zoom" class="mono" style="font-size:11px;min-width:30px;color:var(--orange)">${this.state.videoTransform.zoom.toFixed(1)}×</span>
                <button class="hw-btn hw-btn-xs mono" data-zoom="1" type="button">1×</button>
                <button class="hw-btn hw-btn-xs mono" data-zoom="1.5" type="button">1.5×</button>
                <button class="hw-btn hw-btn-xs mono" data-zoom="2.2" type="button">2.2×</button>
                <button id="btn-pan-lock" class="hw-btn hw-btn-xs" type="button">${t.panUnlock}</button>
                <button id="btn-reset-view" class="hw-btn hw-btn-xs" type="button">${t.resetView}</button>
              </div>
              <div class="toolbar-group">
                <button id="btn-grid" class="hw-btn hw-btn-xs" type="button"><strong id="val-grid">${t.gridModes[this.state.videoTransform.grid]}</strong></button>
                <button id="btn-frame-prev" class="hw-btn hw-btn-xs mono" type="button">${t.stepPrevFrame} <span class="kbd-hint">[</span></button>
                <button id="btn-frame-next" class="hw-btn hw-btn-xs mono" type="button">${t.stepNextFrame} <span class="kbd-hint">]</span></button>
                <button id="btn-snap-png" class="hw-btn hw-btn-xs" type="button">${t.snapshotFrame}</button>
              </div>
            </div>

            <div id="stage-viewport-wrap" class="stage-viewport-wrap">
              <div class="stage-choreo-pane">
                <canvas id="stage-canvas" class="stage-canvas"></canvas>
                <div class="stage-drop-bar" id="format-tip-anchor">
                  <span class="stage-drop-hint-text">${t.dropHint}</span>
                  <button id="btn-format-tip" class="hw-btn hw-btn-xs format-tip-trigger" type="button" aria-haspopup="dialog" aria-expanded="${this.state.formatTipOpen}">
                    <span>ⓘ ${t.formatTipBtn}</span>
                  </button>
                  <div id="format-tip-popover" class="format-tip-popover ${this.state.formatTipOpen ? 'open' : ''}" role="dialog" aria-label="${t.formatTipTitle}">
                    <div class="privacy-popover-head">
                      <strong>${t.formatTipTitle}</strong>
                      <button id="btn-format-tip-close" class="hw-btn hw-btn-xs" type="button">×</button>
                    </div>
                    <div class="format-tip-section">
                      <div class="format-tip-sub">${t.formatTipMovTitle}</div>
                      <p>${t.formatTipMovBody}</p>
                    </div>
                    <div class="format-tip-section">
                      <div class="format-tip-sub">${t.formatTipPlatformsTitle}</div>
                      <p>${t.formatTipPlatformsBody}</p>
                    </div>
                    <div class="format-tip-section">
                      <div class="format-tip-sub">${t.formatTipDemucsTitle}</div>
                      <div class="format-tip-cmd-row mono">
                        <code id="format-tip-cmd">${LOOPDECK_STEMS_NPX_CMD}</code>
                        <button id="btn-copy-stems-cmd" class="hw-btn hw-btn-xs" type="button">${t.copyCmd}</button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <div id="webcam-pane" class="webcam-pane" aria-label="${t.webcamCompareBtn}">
                <video id="webcam-video" class="webcam-video is-mirrored" autoplay playsinline muted></video>
                <div class="webcam-axis-line" aria-hidden="true"></div>
                <div class="webcam-hud-top">
                  <span class="webcam-badge mono">
                    <span class="led" id="led-webcam-live"></span>
                    ${t.webcamBadge}
                  </span>
                  <div class="webcam-hud-actions">
                    <button id="btn-webcam-flip" class="hw-btn hw-btn-xs" type="button">${t.webcamMirrorBtn}</button>
                    <button id="btn-webcam-close" class="hw-btn hw-btn-xs" type="button">${t.webcamCloseBtn}</button>
                  </div>
                </div>
                <div id="webcam-fallback" class="webcam-fallback" style="display:none">
                  <h4 id="webcam-fallback-title"></h4>
                  <p id="webcam-fallback-desc"></p>
                  <div class="webcam-fallback-actions">
                    <button id="btn-webcam-retry" class="hw-btn hw-btn-sm hw-btn-orange" type="button">${t.webcamRetryBtn}</button>
                    <button id="btn-webcam-hide" class="hw-btn hw-btn-sm" type="button">${t.webcamCloseBtn}</button>
                  </div>
                </div>
              </div>
              <div id="stage-countin-overlay" class="stage-countin-overlay" aria-live="assertive" aria-hidden="true">
                <div class="countin-stage-core">
                  <div class="countin-pulse-ring" id="countin-pulse-ring"></div>
                  <div class="countin-pulse-ring countin-pulse-ring-outer" id="countin-pulse-ring-outer"></div>
                  <div class="countin-numeral-plate" id="countin-numeral-plate">
                    <span class="countin-numeral mono" id="countin-numeral">4</span>
                  </div>
                </div>
                <div class="countin-bar-wrap">
                  <div class="countin-beat-bars" id="countin-beat-bars">
                    <div class="countin-beat-seg" data-ci-seg="0"><span class="countin-beat-fill"></span><span class="countin-beat-lbl mono">4</span></div>
                    <div class="countin-beat-seg" data-ci-seg="1"><span class="countin-beat-fill"></span><span class="countin-beat-lbl mono">3</span></div>
                    <div class="countin-beat-seg" data-ci-seg="2"><span class="countin-beat-fill"></span><span class="countin-beat-lbl mono">2</span></div>
                    <div class="countin-beat-seg" data-ci-seg="3"><span class="countin-beat-fill"></span><span class="countin-beat-lbl mono">1</span></div>
                  </div>
                  <div class="countin-kicker mono" id="countin-kicker">${t.countInOverlayKicker}</div>
                </div>
              </div>
            </div>

            <div class="transport-bar">
              <div class="transport-controls">
                <button id="btn-play" class="hw-btn hw-btn-orange play-keycap" type="button">
                  <span id="play-label">▶ ${t.play}</span>
                  <span class="kbd-hint" data-pedal-hint="play">Space</span>
                </button>
                <button id="btn-jump-a" class="hw-btn hw-btn-sm" type="button">${t.jumpA} <span class="kbd-hint" data-pedal-hint="restart">R</span></button>
                <button id="btn-set-a" class="hw-btn hw-btn-sm" type="button">${t.setA} <span class="kbd-hint">A</span></button>
                <button id="btn-set-b" class="hw-btn hw-btn-sm" type="button">${t.setB} <span class="kbd-hint">B</span></button>
                <button id="btn-loop-toggle" class="hw-btn hw-btn-sm" type="button">${t.loopToggle} <span class="kbd-hint" data-pedal-hint="loop">L</span></button>
                <button id="btn-loop-clear" class="hw-btn hw-btn-xs" type="button">${t.clearLoop}</button>
              </div>

              <div class="lcd-cluster mono">
                <div>
                  <span class="lcd-time" id="lcd-current">00:00.00</span>
                  <span class="lcd-time-total" id="lcd-total"> / 00:16.00</span>
                </div>
                <div class="lcd-meta">
                  <span id="lcd-bar-beat">BAR 01 · BEAT 1</span>
                  <span id="lcd-loop-progress">${t.loopCountLabel} 1/2</span>
                </div>
              </div>

              <div class="master-vu-wrap">
                <input id="range-master" class="hw-range" style="width:52px;flex:none" type="range" min="0" max="1.25" step="0.02" value="${this.state.mixer.masterVolume}" title="${t.masterOut}" aria-label="${t.masterOut}" />
                <div class="vu-bars" aria-label="Stereo Output Level">
                  <div class="vu-track"><div id="vu-l" class="vu-fill"></div></div>
                  <div class="vu-track"><div id="vu-r" class="vu-fill"></div></div>
                </div>
              </div>
            </div>
          </section>

          <!-- RIGHT: 3 MACHINED CONTROL MODULES -->
          <aside class="console-column">
            <!-- MODULE A: 4-FADER STEM / DSP MIXER -->
            <section class="hw-module mixer-module">
              <div class="module-head">
                <span class="module-title">
                  <span class="led led-orange"></span>
                  ${t.mixerTitle}
                </span>
                <div class="mode-switch">
                  <button id="mode-stems" class="mode-tab" type="button">${t.modeStems}</button>
                  <button id="mode-dsp" class="mode-tab" type="button">${t.modeDsp}</button>
                </div>
              </div>

              <div class="mixer-faders-grid" id="mixer-faders-grid">
                ${STEM_IDS.map(
                  (id, idx) => `
                  <div class="channel-strip" id="strip-${id}" data-stem="${id}">
                    <div class="channel-top">
                      <span class="channel-name" data-replace-stem="${id}" title="${t.replaceStemTip}">${t.stems[id]}</span>
                      <span class="kbd-hint">${idx + 1}</span>
                    </div>
                    <div class="fader-body">
                      <div class="v-fader-slot" data-fader="${id}">
                        <div class="v-fader-rail"></div>
                        <div class="v-fader-unity"></div>
                        <div class="v-fader-fill" id="fader-fill-${id}"></div>
                        <div class="v-fader-cap" id="fader-cap-${id}"></div>
                      </div>
                      <div class="channel-meter">
                        <div class="channel-meter-fill" id="meter-${id}"></div>
                      </div>
                    </div>
                    <span class="channel-db mono" id="db-${id}">0.0 dB</span>
                    <div class="channel-actions">
                      <button class="ms-btn" id="btn-mute-${id}" data-mute="${id}" type="button">${t.muteShort}</button>
                      <button class="ms-btn" id="btn-solo-${id}" data-solo="${id}" type="button">${t.soloShort}</button>
                    </div>
                  </div>
                `
                ).join('')}
              </div>

              <div id="dsp-cancel-row" class="dsp-cancel-row" style="display:none">
                <span style="white-space:nowrap;font-weight:600">${t.vocalSuppress} (L−R)</span>
                <input id="range-vocal-cancel" class="hw-range" type="range" min="0" max="1" step="0.05" value="${this.state.mixer.vocalSuppressDepth}" />
                <span id="val-vocal-cancel" class="mono" style="min-width:34px;text-align:right;color:var(--orange)">${Math.round(this.state.mixer.vocalSuppressDepth * 100)}%</span>
              </div>

              <div class="mixer-footer-row">
                <div class="preset-strip">
                  ${(['full', 'karaoke', 'rhythm', 'acappella', 'instrumental'] as MixerPresetId[])
                    .map(
                      (p) =>
                        `<button class="hw-btn hw-btn-xs" data-mixer-preset="${p}" type="button">${t.presets[p]}</button>`
                    )
                    .join('')}
                </div>
              </div>
            </section>

            <!-- MODULE B: SPEED, KEY TRANSPOSE & AUTO STEP-UP TEMPO TRAINER -->
            <section class="hw-module trainer-module">
              <div class="module-head">
                <span class="module-title">
                  <span class="led led-orange"></span>
                  ${t.trainerTitle}
                </span>
                <button id="btn-pitch-lock" class="hw-btn hw-btn-xs" type="button">
                  <span class="led" id="led-pitch-lock"></span>
                  ${t.pitchLock}
                </button>
              </div>

              <div class="trainer-row">
                <span class="trainer-label">${t.speedLabel}</span>
                <input id="range-speed" class="hw-range" type="range" min="0.25" max="1.5" step="0.01" value="${this.state.speed}" />
                <span id="val-speed" class="readout-badge mono">${this.state.speed.toFixed(2)}×</span>
              </div>

              <div class="preset-keys-row">
                <div style="display:flex;gap:4px">
                  ${SPEED_PRESETS.map(
                    (sp) =>
                      `<button class="hw-btn hw-btn-xs mono" data-speed-preset="${sp}" type="button">${sp.toFixed(sp === 0.85 || sp === 1.25 ? 2 : 1)}×</button>`
                  ).join('')}
                </div>
                <span id="val-eff-bpm" class="mono" style="font-size:11px;color:var(--ink-secondary)">102.0 BPM</span>
              </div>

              <div class="trainer-row">
                <span class="trainer-label">${t.transposeLabel}</span>
                <button id="btn-semi-down" class="hw-btn hw-btn-xs mono" type="button">-1</button>
                <input id="range-semi" class="hw-range" type="range" min="-6" max="6" step="1" value="${this.state.semitones}" />
                <button id="btn-semi-up" class="hw-btn hw-btn-xs mono" type="button">+1</button>
                <span id="val-semi" class="readout-badge mono" style="min-width:44px">${formatSemitones(this.state.semitones)}</span>
              </div>

              <div class="stepup-box" id="stepup-box">
                <div class="stepup-top">
                  <span style="font-size:11px;font-weight:700;display:inline-flex;align-items:center;gap:6px">
                    <span class="led" id="led-stepup"></span>
                    ${t.stepUpTitle}
                  </span>
                  <div style="display:flex;gap:5px;align-items:center">
                    <span id="stepup-status" class="mono" style="font-size:10px;color:var(--ink-secondary)"></span>
                    <button id="btn-stepup-toggle" class="hw-btn hw-btn-xs" type="button">${t.stepUpOn}</button>
                  </div>
                </div>
                <div class="stepup-inputs">
                  <div class="mini-field">
                    <label>${t.stepUpStart}</label>
                    <input id="in-step-start" class="mini-input" type="number" min="0.25" max="1.45" step="0.05" value="${this.state.stepUp.config.startSpeed}" />
                  </div>
                  <div class="mini-field">
                    <label>${t.stepUpTarget}</label>
                    <input id="in-step-target" class="mini-input" type="number" min="0.3" max="1.5" step="0.05" value="${this.state.stepUp.config.targetSpeed}" />
                  </div>
                  <div class="mini-field">
                    <label>${t.stepUpInc}</label>
                    <input id="in-step-inc" class="mini-input" type="number" min="0.01" max="0.25" step="0.01" value="${this.state.stepUp.config.stepSize}" />
                  </div>
                  <div class="mini-field">
                    <label>${t.stepUpRepeats}</label>
                    <input id="in-step-rep" class="mini-input" type="number" min="1" max="16" step="1" value="${this.state.stepUp.config.repeatsPerStep}" />
                  </div>
                </div>
                <div class="step-ladder mono" id="step-ladder"></div>
              </div>
            </section>

            <!-- MODULE C: METRONOME & 4-BEAT COUNT-IN -->
            <section class="hw-module metronome-module">
              <div class="module-head">
                <span class="module-title">
                  <span class="led led-vermilion"></span>
                  ${t.metronomeTitle}
                </span>
                <div class="beat-leds" id="beat-leds">
                  <span class="beat-led" data-beat-led="1"></span>
                  <span class="beat-led" data-beat-led="2"></span>
                  <span class="beat-led" data-beat-led="3"></span>
                  <span class="beat-led" data-beat-led="4"></span>
                </div>
              </div>
              <div class="metro-row">
                <div class="bpm-cluster">
                  <button id="btn-bpm-down" class="hw-btn hw-btn-xs mono" type="button">-1</button>
                  <span id="val-bpm" class="bpm-lcd mono">${this.state.metronome.bpm.toFixed(1)} BPM</span>
                  <button id="btn-bpm-up" class="hw-btn hw-btn-xs mono" type="button">+1</button>
                  <button id="btn-tap" class="hw-btn hw-btn-xs" type="button">${t.tapTempo} <span class="kbd-hint">T</span></button>
                </div>
                <div style="display:flex;gap:5px;align-items:center">
                  <button id="btn-click-toggle" class="hw-btn hw-btn-xs" type="button">${t.clickTrack} <span class="kbd-hint">K</span></button>
                  <button id="btn-countin-toggle" class="hw-btn hw-btn-xs" type="button">${t.countIn4} <span class="kbd-hint">C</span></button>
                </div>
              </div>
              <div class="auto-bpm-row">
                <div class="auto-bpm-left">
                  <button id="btn-auto-bpm" class="hw-btn hw-btn-xs hw-btn-orange" type="button">
                    ${t.autoBpmBtn}
                  </button>
                  <span id="badge-bpm-conf" class="bpm-conf-badge mono">AUTO · --%</span>
                </div>
                <div class="auto-bpm-octave">
                  <button id="btn-bpm-half" class="hw-btn hw-btn-xs mono" type="button" title="${t.bpmHalfTip}">½×</button>
                  <button id="btn-bpm-double" class="hw-btn hw-btn-xs mono" type="button" title="${t.bpmDoubleTip}">2×</button>
                </div>
              </div>
            </section>
          </aside>

          <!-- BOTTOM: HIGH-DPI WAVEFORM + COLOR-CODED SECTIONS -->
          <section class="timeline-panel">
            <div class="timeline-head">
              <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
                <span class="module-title">
                  <span class="led led-orange"></span>
                  ${t.waveformTitle}
                </span>
                <span id="ab-span-badge" class="ab-span-badge mono"></span>
              </div>
              <div style="display:flex;align-items:center;gap:6px">
                <span style="font-size:10.5px;color:var(--ink-muted)">${t.zoomLabel}</span>
                <button class="hw-btn hw-btn-xs mono" data-wzoom="1" type="button">1×</button>
                <button class="hw-btn hw-btn-xs mono" data-wzoom="2" type="button">2×</button>
                <button class="hw-btn hw-btn-xs mono" data-wzoom="4" type="button">4×</button>
                <button id="btn-export-ab-wav" class="hw-btn hw-btn-sm" type="button">${t.exportAbWavShort}</button>
                <button id="btn-add-section" class="hw-btn hw-btn-sm hw-btn-active" type="button">${t.addSection} <span class="kbd-hint">S</span></button>
              </div>
            </div>

            <div class="beat-tools">
              <label>${zh ? '节拍网格' : 'Beat grid'}
                <select id="beat-grid" class="hw-btn">
                  <option value="0">${zh ? '关闭' : 'Off'}</option>
                  <option value="4">${zh ? '4 拍' : '4-beat'}</option>
                  <option value="8">${zh ? '8 拍' : '8-count'}</option>
                </select>
              </label>
              <button type="button" class="hw-btn" id="set-downbeat">${zh ? '当前位置设为首拍' : 'Set downbeat here'}</button>
              <div class="nudge-row">
                <button type="button" class="hw-btn mono" data-nudge="-1">−10 ms</button>
                <output class="mono" id="grid-offset" aria-live="polite"></output>
                <button type="button" class="hw-btn mono" data-nudge="1">+10 ms</button>
              </div>
              <label><input type="checkbox" id="snap-beats" />${zh ? 'A/B 吸附到节拍' : 'Snap A/B to beat'}</label>
            </div>
            <div class="waveform-container">
              <canvas id="waveform-canvas" class="waveform-canvas"></canvas>
            </div>

            <div class="sections-strip" id="sections-strip"></div>
            <details id="pedal-panel" class="pedal-panel"></details>
          </section>
        </main>

        <!-- MOBILE (<900px) TOUCH-SAFE BOTTOM NAVIGATION -->
        <nav class="mobile-deck-nav" aria-label="Mobile workspace tabs">
          <button type="button" class="mobile-nav-btn ${this.state.mobileTab === 'stage' ? 'active' : ''}" data-mobile-tab-btn="stage">
            <span>${t.mobileNavStage}</span>
          </button>
          <button type="button" class="mobile-nav-btn ${this.state.mobileTab === 'mixer' ? 'active' : ''}" data-mobile-tab-btn="mixer">
            <span>${t.mobileNavMixer}</span>
          </button>
          <button type="button" class="mobile-nav-btn ${this.state.mobileTab === 'trainer' ? 'active' : ''}" data-mobile-tab-btn="trainer">
            <span>${t.mobileNavTrainer}</span>
          </button>
          <button type="button" class="mobile-nav-btn ${this.state.mobileTab === 'loop' ? 'active' : ''}" data-mobile-tab-btn="loop">
            <span>${t.mobileNavLoop}</span>
          </button>
        </nav>
      </div>

      <!-- DRAG & DROP OVERLAY -->
      <div id="stage-drag-overlay" class="stage-drag-overlay">
        <div class="stage-drag-box">
          <h3>${t.importMediaBtn} / ${t.importStemsBtn}</h3>
          <p>${t.dropHint}</p>
        </div>
      </div>

      <!-- PRACTICE QUEUE MODAL -->
      <div id="modal-queue" class="modal-backdrop">
        <div class="modal-card">
          <div class="modal-head">
            <h2>${t.queueTitle}</h2>
            <button class="hw-btn hw-btn-xs" data-close-modal type="button">${t.close}</button>
          </div>
          <p style="margin:0;color:var(--ink-secondary);font-size:12px">${t.queueDesc}</p>
          <div class="queue-list" id="queue-list"></div>
          <div style="display:flex;justify-content:flex-end;gap:8px">
            <button id="btn-queue-add-files" class="hw-btn hw-btn-orange" type="button">${t.queueDropMore}</button>
          </div>
        </div>
      </div>

      <!-- SHORTCUTS MODAL -->
      <div id="modal-shortcuts" class="modal-backdrop">
        <div class="modal-card">
          <div class="modal-head">
            <h2>${t.shortcutsTitle}</h2>
            <button class="hw-btn hw-btn-xs" data-close-modal type="button">${t.close}</button>
          </div>
          <div class="shortcuts-grid">
            ${t.shortcutsItems
              .map(
                ([key, desc]) => `
                <div class="shortcut-row">
                  <span style="font-size:12px">${desc}</span>
                  <span class="shortcut-key mono"><span data-pedal-hint="${key === 'Space' ? 'play' : key === 'R' ? 'restart' : key === 'M' ? 'mirror' : key === 'L / X' ? 'loop' : ''}">${key}</span>${key === 'L / X' ? ' / X' : ''}</span>
                </div>
              `
              )
              .join('')}
          </div>
        </div>
      </div>

      <!-- ADD SECTION MODAL -->
      <div id="modal-section" class="modal-backdrop">
        <div class="modal-card">
          <div class="modal-head">
            <h2>${t.addSection}</h2>
            <button class="hw-btn hw-btn-xs" data-close-modal type="button">${t.close}</button>
          </div>
          <form id="form-add-section" class="form-grid">
            <div class="form-field">
              <label>${t.sectionPromptLabel}</label>
              <input id="sec-label-input" class="form-input" type="text" placeholder="Dance Break / Chorus" />
            </div>
            <div class="form-field">
              <label>Type</label>
              <select id="sec-kind-input" class="form-input">
                ${SECTION_KINDS.map((k) => `<option value="${k}">${t.sectionKinds[k]}</option>`).join('')}
              </select>
            </div>
            <div class="form-field">
              <label>Start (sec)</label>
              <input id="sec-start-input" class="form-input mono" type="number" step="0.05" min="0" />
            </div>
            <div class="form-field">
              <label>End (sec)</label>
              <input id="sec-end-input" class="form-input mono" type="number" step="0.05" min="0.25" />
            </div>
            <div class="form-field">
              <label>Target Speed</label>
              <input id="sec-speed-input" class="form-input mono" type="number" step="0.05" min="0.25" max="1.5" />
            </div>
            <div class="form-field">
              <label>${t.sectionPromptNote}</label>
              <input id="sec-note-input" class="form-input" type="text" placeholder="1-2 Step Left · Freeze on 4" />
            </div>
            <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:8px;margin-top:4px">
              <button class="hw-btn" data-close-modal type="button">${t.close}</button>
              <button class="hw-btn hw-btn-orange" type="submit">${t.addSection}</button>
            </div>
          </form>
        </div>
      </div>

      <!-- PRACTICE LOG & TEMPO MASTERY TRACKER MODAL -->
      <div id="modal-practice-log" class="modal-backdrop">
        <div class="modal-card">
          <div class="modal-head">
            <h2>${t.practiceLogTitle}</h2>
            <button class="hw-btn hw-btn-xs" data-close-modal type="button">${t.close}</button>
          </div>
          <p style="margin:0;color:var(--ink-secondary);font-size:12px">${t.practiceLogDesc}</p>
          <div id="practice-log-body"></div>
          <div style="display:flex;justify-content:space-between;gap:8px;margin-top:4px">
            <button id="btn-log-reset" class="hw-btn hw-btn-sm" type="button">${t.practiceReset}</button>
            <button id="btn-log-export-csv" class="hw-btn hw-btn-sm hw-btn-orange" type="button">${t.practiceExportCsv}</button>
          </div>
        </div>
      </div>

      <div id="deck-toast" class="toast-pill" role="status" aria-live="polite"></div>
    `;

    this.stageCanvas = document.getElementById('stage-canvas') as HTMLCanvasElement;
    this.waveCanvas = document.getElementById('waveform-canvas') as HTMLCanvasElement;

    this.pedals.mount(document.getElementById('pedal-panel')!, this.state.locale);
    this.wireShellEvents();
    this.syncUi();
    this.syncModals();
  }

  private wireShellEvents(): void {
    const updateGrid = () => {
      this.scheduleAutoSave();
      this.syncUi();
    };
    const grid = document.getElementById('beat-grid') as HTMLSelectElement;
    grid.addEventListener('change', () => {
      this.gridVisible = grid.value !== '0';
      if (!this.gridVisible) this.snapBeats = false;
      this.state.metronome.beatsPerBar = grid.value === '8' ? 8 : 4;
      updateGrid();
    });
    document.getElementById('snap-beats')?.addEventListener('change', (event) => {
      this.snapBeats = (event.currentTarget as HTMLInputElement).checked;
      updateGrid();
    });
    document.getElementById('set-downbeat')?.addEventListener('click', () => {
      this.state.metronome.offsetSec = Math.round(this.state.currentTimeSec * 1000) / 1000;
      updateGrid();
    });
    document.querySelectorAll<HTMLButtonElement>('[data-nudge]').forEach(button => {
      button.addEventListener('click', () => {
        const m = this.state.metronome;
        const next = nudgeDownbeat(m.offsetSec, button.dataset.nudge === '1' ? 1 : -1);
        if (Math.abs(next) <= this.state.durationSec) m.offsetSec = next;
        updateGrid();
      });
    });
    // In-app WebView guard banner (WeChat / XHS / QQ / Weibo / Lark / ?webview=1)
    document.getElementById('btn-webview-copy')?.addEventListener('click', (e) => {
      const btn = e.currentTarget as HTMLButtonElement;
      void copyTextWithFallback(window.location.href).then(() => {
        btn.textContent = this.t.webviewCopiedLink;
        window.setTimeout(() => {
          btn.textContent = this.t.webviewCopyLink;
        }, 1800);
      });
    });
    document.getElementById('btn-webview-dismiss')?.addEventListener('click', () => {
      this.state.webviewBannerVisible = false;
      document.getElementById('webview-guard-banner')?.remove();
    });

    // Header actions
    document.getElementById('btn-privacy-audit')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.state.privacyPopoverOpen = !this.state.privacyPopoverOpen;
      document
        .getElementById('privacy-audit-popover')
        ?.classList.toggle('open', this.state.privacyPopoverOpen);
      document
        .getElementById('btn-privacy-audit')
        ?.classList.toggle('is-open', this.state.privacyPopoverOpen);
      this.syncPrivacyAuditDom();
    });
    document.getElementById('btn-privacy-close')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.state.privacyPopoverOpen = false;
      document.getElementById('privacy-audit-popover')?.classList.remove('open');
      document.getElementById('btn-privacy-audit')?.classList.remove('is-open');
    });

    // Dropzone Video Format & Local Prep Tip popover
    document.getElementById('btn-format-tip')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.state.formatTipOpen = !this.state.formatTipOpen;
      document
        .getElementById('format-tip-popover')
        ?.classList.toggle('open', this.state.formatTipOpen);
      document
        .getElementById('btn-format-tip')
        ?.classList.toggle('hw-btn-active', this.state.formatTipOpen);
    });
    document.getElementById('btn-format-tip-close')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.state.formatTipOpen = false;
      document.getElementById('format-tip-popover')?.classList.remove('open');
      document.getElementById('btn-format-tip')?.classList.remove('hw-btn-active');
    });
    document.getElementById('btn-copy-stems-cmd')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const btn = e.currentTarget as HTMLButtonElement;
      navigator.clipboard?.writeText(LOOPDECK_STEMS_NPX_CMD).catch(() => {});
      btn.textContent = this.t.copiedCmd;
      window.setTimeout(() => {
        btn.textContent = this.t.copyCmd;
      }, 1500);
    });

    // Mobile tab switching (<900px)
    document.querySelectorAll<HTMLButtonElement>('[data-mobile-tab-btn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextTab = btn.dataset.mobileTabBtn as 'stage' | 'mixer' | 'trainer' | 'loop';
        if (!nextTab) return;
        this.state.mobileTab = nextTab;
        if (nextTab !== 'loop') this.pedals.cancel();
        document.getElementById('deck-workspace')?.setAttribute('data-mobile-tab', nextTab);
        document.querySelectorAll<HTMLButtonElement>('[data-mobile-tab-btn]').forEach((b) => {
          b.classList.toggle('active', b.dataset.mobileTabBtn === nextTab);
        });
      });
    });

    document.getElementById('btn-open-queue')?.addEventListener('click', () => {
      this.state.queueModalOpen = true;
      this.syncModals();
    });
    document.getElementById('btn-import-media')?.addEventListener('click', () => {
      this.mediaFileInput.click();
    });
    document.getElementById('btn-import-stems')?.addEventListener('click', () => {
      this.stemsFileInput.click();
    });
    document.getElementById('btn-queue-add-files')?.addEventListener('click', () => {
      this.mediaFileInput.click();
    });

    document.getElementById('btn-export-toggle')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.state.exportMenuOpen = !this.state.exportMenuOpen;
      document.getElementById('export-menu')?.classList.toggle('open', this.state.exportMenuOpen);
    });

    document.querySelectorAll<HTMLButtonElement>('[data-export]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.state.exportMenuOpen = false;
        document.getElementById('export-menu')?.classList.remove('open');
        const kind = btn.dataset.export;
        if (kind === 'wav') this.exportAbMixdownWav();
        else if (kind === 'json') this.exportSessionJson();
        else if (kind === 'md') this.exportCueMd();
        else if (kind === 'csv') this.exportCueCsv();
        else if (kind === 'import-json') this.sessionFileInput.click();
      });
    });

    document.getElementById('btn-shortcuts')?.addEventListener('click', () => {
      this.state.shortcutsModalOpen = true;
      this.syncModals();
    });

    document.getElementById('btn-practice-log')?.addEventListener('click', () => {
      this.flushPracticeSeconds();
      this.state.practiceLogModalOpen = true;
      this.syncModals();
    });

    document.getElementById('btn-install-pwa')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (this.deferredPwaPrompt) {
        await this.deferredPwaPrompt.prompt();
        const choice = await this.deferredPwaPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          this.state.pwaInstalled = true;
        }
        this.deferredPwaPrompt = null;
        this.syncUi();
      } else {
        this.state.pwaGuideOpen = !this.state.pwaGuideOpen;
        document.getElementById('pwa-guide-box')?.classList.toggle('open', this.state.pwaGuideOpen);
      }
    });

    document.getElementById('btn-log-export-csv')?.addEventListener('click', () => {
      const csv = exportPracticeLogCsv(this.state.practiceLog);
      this.downloadBlob(new Blob([csv], { type: 'text/csv' }), 'loopdeck-practice-log.csv');
      this.showToast(this.t.toastLogExported);
    });

    document.getElementById('btn-log-reset')?.addEventListener('click', () => {
      this.state.practiceLog = resetPracticeLog();
      this.syncUi();
      this.syncModals();
      this.showToast(this.t.toastLogReset);
    });

    document.getElementById('btn-theme')?.addEventListener('click', () => {
      this.state.theme = this.state.theme === 'obsidian' ? 'alabaster' : 'obsidian';
      document.documentElement.setAttribute('data-theme', this.state.theme);
      try {
        localStorage.setItem(PREF_THEME_KEY, this.state.theme);
      } catch {
        // ignore
      }
      this.renderShell();
    });

    document.getElementById('btn-locale')?.addEventListener('click', () => {
      this.state.locale = this.state.locale === 'en' ? 'zh' : 'en';
      document.documentElement.lang = this.state.locale === 'zh' ? 'zh-CN' : 'en';
      try {
        localStorage.setItem(PREF_LOCALE_KEY, this.state.locale);
      } catch {
        // ignore
      }
      // Update built-in demo titles & default sections if user is on a demo track
      for (const item of this.state.queue) {
        if (item.sourceType === 'demo' && item.demoId) {
          item.title = DEMO_TRACKS[item.demoId].title[this.state.locale];
          item.subtitle = DEMO_TRACKS[item.demoId].subtitle[this.state.locale];
        }
      }
      const active = this.getActiveTrack();
      if (active.sourceType === 'demo' && active.demoId) {
        this.state.sections = [...DEMO_TRACKS[active.demoId].sections[this.state.locale]];
      }
      this.renderShell();
    });

    // Stage toolbar controls
    document.getElementById('btn-mirror')?.addEventListener('click', () => this.toggleMirror());
    document.getElementById('btn-webcam')?.addEventListener('click', () => {
      void this.toggleWebcamCompare();
    });
    document.getElementById('btn-webcam-flip')?.addEventListener('click', () => {
      this.state.webcam.mirrored = !this.state.webcam.mirrored;
      this.syncUi();
    });
    document.getElementById('btn-webcam-close')?.addEventListener('click', () => {
      if (this.state.webcam.enabled) void this.toggleWebcamCompare();
    });
    document.getElementById('btn-webcam-hide')?.addEventListener('click', () => {
      if (this.state.webcam.enabled) void this.toggleWebcamCompare();
    });
    document.getElementById('btn-webcam-retry')?.addEventListener('click', () => {
      void this.startWebcamCompare();
    });

    const zoomRange = document.getElementById('range-zoom') as HTMLInputElement | null;
    zoomRange?.addEventListener('input', () => {
      this.state.videoTransform = clampVideoTransform({
        ...this.state.videoTransform,
        zoom: clampZoom(Number(zoomRange.value)),
      });
      this.syncUi();
    });

    document.querySelectorAll<HTMLButtonElement>('[data-zoom]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.state.videoTransform = clampVideoTransform({
          ...this.state.videoTransform,
          zoom: clampZoom(Number(btn.dataset.zoom)),
        });
        this.syncUi();
      });
    });

    document.getElementById('btn-pan-lock')?.addEventListener('click', () => {
      this.state.videoTransform.panLocked = !this.state.videoTransform.panLocked;
      this.syncUi();
    });

    document.getElementById('btn-reset-view')?.addEventListener('click', () => {
      this.state.videoTransform = {
        ...this.state.videoTransform,
        zoom: 1,
        panX: 0,
        panY: 0,
        panLocked: false,
      };
      this.syncUi();
    });

    document.getElementById('btn-grid')?.addEventListener('click', () => {
      this.state.videoTransform.grid = cycleGridMode(this.state.videoTransform.grid);
      this.syncUi();
    });

    document.getElementById('btn-frame-prev')?.addEventListener('click', () => this.stepFrame(-1));
    document.getElementById('btn-frame-next')?.addEventListener('click', () => this.stepFrame(1));

    document.getElementById('btn-snap-png')?.addEventListener('click', () => {
      if (!this.stageCanvas) return;
      const url = exportStageSnapshotDataUrl(this.stageCanvas);
      const a = document.createElement('a');
      a.href = url;
      a.download = `loopdeck-pose-${formatShortTime(this.state.currentTimeSec).replace(':', '-')}.png`;
      a.click();
      this.showToast(this.t.toastSnapshotSaved);
    });

    // Stage canvas pan & wheel zoom
    this.stageCanvas?.addEventListener('pointerdown', (e) => {
      if (this.state.videoTransform.panLocked || this.state.videoTransform.zoom <= 1.01) return;
      this.isDraggingStage = true;
      this.lastStageDragX = e.clientX;
      this.lastStageDragY = e.clientY;
      this.stageCanvas?.setPointerCapture(e.pointerId);
    });

    this.stageCanvas?.addEventListener('pointermove', (e) => {
      if (!this.isDraggingStage || !this.stageCanvas) return;
      const dx = e.clientX - this.lastStageDragX;
      const dy = e.clientY - this.lastStageDragY;
      this.lastStageDragX = e.clientX;
      this.lastStageDragY = e.clientY;
      this.state.videoTransform = applyPanDelta(
        this.state.videoTransform,
        dx,
        dy,
        this.stageCanvas.clientWidth,
        this.stageCanvas.clientHeight
      );
    });

    this.stageCanvas?.addEventListener('pointerup', () => {
      this.isDraggingStage = false;
    });

    this.stageCanvas?.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 0.12 : -0.12;
        this.state.videoTransform = clampVideoTransform({
          ...this.state.videoTransform,
          zoom: clampZoom(this.state.videoTransform.zoom + delta),
        });
        this.syncUi();
      },
      { passive: false }
    );

    // Transport buttons
    document.getElementById('btn-play')?.addEventListener('click', () => this.togglePlayPause());
    document.getElementById('btn-jump-a')?.addEventListener('click', () => this.jumpToPointA());
    document.getElementById('btn-set-a')?.addEventListener('click', () => this.setPointAHere());
    document.getElementById('btn-set-b')?.addEventListener('click', () => this.setPointBHere());
    document
      .getElementById('btn-loop-toggle')
      ?.addEventListener('click', () => this.toggleLoopEnabled());
    document.getElementById('btn-loop-clear')?.addEventListener('click', () => this.clearLoop());

    const masterRange = document.getElementById('range-master') as HTMLInputElement | null;
    masterRange?.addEventListener('input', () => {
      this.state.mixer.masterVolume = Number(masterRange.value);
      this.audio.applyMixerState(this.state.mixer);
    });

    // Mixer mode tabs
    document.getElementById('mode-stems')?.addEventListener('click', () => {
      this.state.mixer.mode = 'stems';
      this.audio.setMode('stems');
      this.syncUi();
    });
    document.getElementById('mode-dsp')?.addEventListener('click', () => {
      this.state.mixer.mode = 'dsp';
      this.audio.setMode('dsp');
      this.syncUi();
    });

    // Vertical hardware faders (pointer drag + scroll wheel)
    document.querySelectorAll<HTMLElement>('[data-fader]').forEach((slot) => {
      const stemId = slot.dataset.fader as StemId;
      const updateFromClientY = (clientY: number) => {
        const rect = slot.getBoundingClientRect();
        const norm = 1 - (clientY - rect.top) / rect.height;
        const level = clampChannelLevel(norm * 1.5);
        this.setStemLevel(stemId, level);
      };

      slot.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        slot.setPointerCapture(e.pointerId);
        updateFromClientY(e.clientY);
        const onMove = (me: PointerEvent) => updateFromClientY(me.clientY);
        const onUp = () => {
          slot.removeEventListener('pointermove', onMove);
          slot.removeEventListener('pointerup', onUp);
          slot.removeEventListener('pointercancel', onUp);
        };
        slot.addEventListener('pointermove', onMove);
        slot.addEventListener('pointerup', onUp);
        slot.addEventListener('pointercancel', onUp);
      });

      slot.addEventListener(
        'wheel',
        (e) => {
          e.preventDefault();
          const cur = this.state.mixer.channels[stemId].level;
          this.setStemLevel(stemId, cur + (e.deltaY < 0 ? 0.05 : -0.05));
        },
        { passive: false }
      );
    });

    document.querySelectorAll<HTMLButtonElement>('[data-mute]').forEach((btn) => {
      btn.addEventListener('click', () => this.toggleStemMute(btn.dataset.mute as StemId));
    });
    document.querySelectorAll<HTMLButtonElement>('[data-solo]').forEach((btn) => {
      btn.addEventListener('click', () => this.toggleStemSolo(btn.dataset.solo as StemId));
    });
    document.querySelectorAll<HTMLElement>('[data-replace-stem]').forEach((el) => {
      el.addEventListener('click', () => {
        this.pendingSingleStemId = el.dataset.replaceStem as StemId;
        this.singleStemFileInput.click();
      });
    });

    document.querySelectorAll<HTMLButtonElement>('[data-mixer-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const presetId = btn.dataset.mixerPreset as MixerPresetId;
        this.state.mixer = applyMixerPreset(this.state.mixer, presetId);
        this.state.activePreset = presetId;
        this.audio.applyMixerState(this.state.mixer);
        this.scheduleAutoSave();
        this.syncUi();
      });
    });

    const cancelRange = document.getElementById('range-vocal-cancel') as HTMLInputElement | null;
    cancelRange?.addEventListener('input', () => {
      this.state.mixer.vocalSuppressDepth = Number(cancelRange.value);
      this.audio.applyMixerState(this.state.mixer);
      const val = document.getElementById('val-vocal-cancel');
      if (val) val.textContent = `${Math.round(this.state.mixer.vocalSuppressDepth * 100)}%`;
      this.scheduleAutoSave();
    });

    // Trainer controls
    const speedRange = document.getElementById('range-speed') as HTMLInputElement | null;
    speedRange?.addEventListener('input', () => {
      this.state.speed = clampSpeed(Number(speedRange.value));
      this.audio.setPlaybackParams(this.state.speed, this.state.semitones, this.state.preservesPitch);
      this.scheduleAutoSave();
      this.syncUi();
    });

    document.querySelectorAll<HTMLButtonElement>('[data-speed-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.state.speed = clampSpeed(Number(btn.dataset.speedPreset));
        this.audio.setPlaybackParams(
          this.state.speed,
          this.state.semitones,
          this.state.preservesPitch
        );
        this.scheduleAutoSave();
        this.syncUi();
      });
    });

    document.getElementById('btn-pitch-lock')?.addEventListener('click', () => {
      this.state.preservesPitch = !this.state.preservesPitch;
      this.audio.setPlaybackParams(this.state.speed, this.state.semitones, this.state.preservesPitch);
      this.scheduleAutoSave();
      this.syncUi();
    });

    const semiRange = document.getElementById('range-semi') as HTMLInputElement | null;
    semiRange?.addEventListener('input', () => {
      this.state.semitones = clampSemitones(Number(semiRange.value));
      this.audio.setPlaybackParams(this.state.speed, this.state.semitones, this.state.preservesPitch);
      this.scheduleAutoSave();
      this.syncUi();
    });
    document.getElementById('btn-semi-down')?.addEventListener('click', () => {
      this.state.semitones = clampSemitones(this.state.semitones - 1);
      this.audio.setPlaybackParams(this.state.speed, this.state.semitones, this.state.preservesPitch);
      this.scheduleAutoSave();
      this.syncUi();
    });
    document.getElementById('btn-semi-up')?.addEventListener('click', () => {
      this.state.semitones = clampSemitones(this.state.semitones + 1);
      this.audio.setPlaybackParams(this.state.speed, this.state.semitones, this.state.preservesPitch);
      this.scheduleAutoSave();
      this.syncUi();
    });

    // Step-Up Trainer controls
    const updateStepUpFromInputs = (toggleEnabled?: boolean) => {
      const start = Number((document.getElementById('in-step-start') as HTMLInputElement)?.value);
      const target = Number((document.getElementById('in-step-target') as HTMLInputElement)?.value);
      const step = Number((document.getElementById('in-step-inc') as HTMLInputElement)?.value);
      const rep = Number((document.getElementById('in-step-rep') as HTMLInputElement)?.value);
      const enabled = toggleEnabled !== undefined ? toggleEnabled : this.state.stepUp.config.enabled;
      this.state.stepUp = createStepUpState({
        enabled,
        startSpeed: start,
        targetSpeed: target,
        stepSize: step,
        repeatsPerStep: rep,
      });
      if (enabled) {
        this.state.speed = this.state.stepUp.currentSpeed;
        this.audio.setPlaybackParams(
          this.state.speed,
          this.state.semitones,
          this.state.preservesPitch
        );
      }
      this.scheduleAutoSave();
      this.syncUi();
    };

    document.getElementById('btn-stepup-toggle')?.addEventListener('click', () => {
      updateStepUpFromInputs(!this.state.stepUp.config.enabled);
    });
    ['in-step-start', 'in-step-target', 'in-step-inc', 'in-step-rep'].forEach((id) => {
      document.getElementById(id)?.addEventListener('change', () => updateStepUpFromInputs());
    });

    // Metronome controls
    document.getElementById('btn-bpm-down')?.addEventListener('click', () => {
      this.state.metronome.bpm = clampBpm(this.state.metronome.bpm - 1);
      this.scheduleAutoSave();
      this.syncUi();
    });
    document.getElementById('btn-bpm-up')?.addEventListener('click', () => {
      this.state.metronome.bpm = clampBpm(this.state.metronome.bpm + 1);
      this.scheduleAutoSave();
      this.syncUi();
    });
    document.getElementById('btn-tap')?.addEventListener('click', () => this.handleTapTempo());
    document.getElementById('btn-auto-bpm')?.addEventListener('click', () => this.handleAutoDetectBpm());
    document.getElementById('btn-bpm-half')?.addEventListener('click', () => this.handleOctaveBpm(0.5));
    document.getElementById('btn-bpm-double')?.addEventListener('click', () => this.handleOctaveBpm(2));
    document.getElementById('btn-click-toggle')?.addEventListener('click', () => {
      this.state.metronome.clickEnabled = !this.state.metronome.clickEnabled;
      this.syncUi();
    });
    document.getElementById('btn-countin-toggle')?.addEventListener('click', () => {
      this.state.metronome.countInEnabled = !this.state.metronome.countInEnabled;
      this.syncUi();
    });

    // Waveform zoom & add section
    document.querySelectorAll<HTMLButtonElement>('[data-wzoom]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.state.waveformZoom = Number(btn.dataset.wzoom) || 1;
        this.syncUi();
      });
    });
    document.getElementById('btn-export-ab-wav')?.addEventListener('click', () => {
      this.exportAbMixdownWav();
    });
    document.getElementById('btn-add-section')?.addEventListener('click', () => {
      this.openAddSectionModal();
    });

    // Waveform interactive pointer scrubbing + draggable A/B handles + section ribbon click
    this.wireWaveformInteractions();

    // Modals close & section form
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.state.queueModalOpen = false;
        this.state.shortcutsModalOpen = false;
        this.state.sectionModalOpen = false;
        this.state.practiceLogModalOpen = false;
        this.syncModals();
      });
    });

    ['modal-queue', 'modal-shortcuts', 'modal-section', 'modal-practice-log'].forEach((id) => {
      const el = document.getElementById(id);
      el?.addEventListener('click', (e) => {
        if (e.target === el) {
          this.state.queueModalOpen = false;
          this.state.shortcutsModalOpen = false;
          this.state.sectionModalOpen = false;
          this.state.practiceLogModalOpen = false;
          this.syncModals();
        }
      });
    });

    document
      .getElementById('form-add-section')
      ?.addEventListener('submit', (e) => this.submitNewSection(e));
  }

  private wireWaveformInteractions(): void {
    const canvas = this.waveCanvas;
    if (!canvas) return;

    const getTimeAtClientX = (clientX: number): { x: number; time: number } => {
      const rect = canvas.getBoundingClientRect();
      const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
      const view = getWaveformViewWindow(
        this.state.durationSec,
        this.state.waveformZoom,
        this.state.waveformScrollSec
      );
      return { x, time: canvasXToTime(x, rect.width, view, this.state.durationSec) };
    };

    canvas.addEventListener('pointerdown', (e) => {
      const rect = canvas.getBoundingClientRect();
      const y = e.clientY - rect.top;
      const { x, time } = getTimeAtClientX(e.clientX);
      const view = getWaveformViewWindow(
        this.state.durationSec,
        this.state.waveformZoom,
        this.state.waveformScrollSec
      );

      // Clicking top section ribbon loops that section immediately
      if (y <= 22) {
        const sec = findSectionAtTime(this.state.sections, time);
        if (sec) {
          this.activateSectionLoop(sec);
          return;
        }
      }

      // Check proximity to A or B handle flags
      const ax =
        this.state.loop.pointA !== null
          ? timeToCanvasX(this.state.loop.pointA, rect.width, view)
          : -999;
      const bx =
        this.state.loop.pointB !== null
          ? timeToCanvasX(this.state.loop.pointB, rect.width, view)
          : -999;

      const handleHitPx = e.pointerType === 'touch' ? 26 : 14;
      if (Math.abs(x - ax) <= handleHitPx) {
        this.state.draggingWaveHandle = 'A';
      } else if (Math.abs(x - bx) <= handleHitPx) {
        this.state.draggingWaveHandle = 'B';
      } else {
        this.state.draggingWaveHandle = 'scrub';
        this.seekTo(time);
      }

      canvas.setPointerCapture(e.pointerId);
    });

    canvas.addEventListener('pointermove', (e) => {
      const { time } = getTimeAtClientX(e.clientX);
      this.state.hoverWaveTime = time;

      if (this.state.draggingWaveHandle === 'A') {
        this.state.loop = normalizeABLoop(
          this.handleTime(time, 'A'),
          this.state.loop.pointB ?? Math.min(this.state.durationSec, time + 2),
          this.state.durationSec,
          true
        );
        this.syncLoopReadout();
      } else if (this.state.draggingWaveHandle === 'B') {
        this.state.loop = normalizeABLoop(
          this.state.loop.pointA ?? 0,
          this.handleTime(time, 'B'),
          this.state.durationSec,
          true
        );
        this.syncLoopReadout();
      } else if (this.state.draggingWaveHandle === 'scrub') {
        this.seekTo(time);
      }
    });

    canvas.addEventListener('pointerup', () => {
      if (this.state.draggingWaveHandle === 'A' || this.state.draggingWaveHandle === 'B') {
        this.scheduleAutoSave();
      }
      this.state.draggingWaveHandle = null;
    });

    canvas.addEventListener('pointercancel', () => {
      this.state.draggingWaveHandle = null;
    });

    canvas.addEventListener('pointerleave', () => {
      if (!this.state.draggingWaveHandle) {
        this.state.hoverWaveTime = null;
      }
    });
  }

  private activateSectionLoop(sec: SectionBookmark): void {
    this.state.loop = normalizeABLoop(sec.startSec, sec.endSec, this.state.durationSec, true);
    if (sec.targetSpeed) {
      this.state.speed = clampSpeed(sec.targetSpeed);
      this.audio.setPlaybackParams(this.state.speed, this.state.semitones, this.state.preservesPitch);
    }
    this.seekTo(sec.startSec);
    this.scheduleAutoSave();
    this.syncUi();
  }

  // --- Reactive DOM Synchronization ---

  private syncUi(): void {
    const t = this.t;
    const grid = document.getElementById('beat-grid') as HTMLSelectElement | null;
    if (grid) {
      grid.value = this.gridVisible ? String(this.state.metronome.beatsPerBar) : '0';
      document.querySelectorAll<HTMLButtonElement | HTMLInputElement>('.beat-tools button, #snap-beats')
        .forEach(el => { el.disabled = !this.gridVisible; });
      (document.getElementById('snap-beats') as HTMLInputElement).checked = this.snapBeats;
      document.getElementById('grid-offset')!.textContent = this.state.metronome.offsetSec.toFixed(3) + ' s';
      const leds = document.getElementById('beat-leds')!;
      if (leds.childElementCount !== this.state.metronome.beatsPerBar) {
        leds.innerHTML = Array.from({ length: this.state.metronome.beatsPerBar },
          (_, i) => `<span class="beat-led" data-beat-led="${i + 1}"></span>`).join('');
      }
    }
    const track = this.getActiveTrack();

    const headerTitle = document.getElementById('header-track-title');
    if (headerTitle) headerTitle.textContent = track.title;
    const modeTag = document.getElementById('header-mode-tag');
    if (modeTag) {
      modeTag.textContent = this.state.mixer.mode === 'stems' ? '4-STEM' : 'DSP';
    }
    const qCount = document.getElementById('header-queue-count');
    if (qCount) qCount.textContent = `${t.queueBtn} (${this.state.queue.length})`;

    // Stage toolbar state
    document.getElementById('btn-mirror')?.classList.toggle('hw-btn-active', this.state.videoTransform.mirrored);
    document.getElementById('led-mirror')?.classList.toggle('led-orange', this.state.videoTransform.mirrored);
    document.getElementById('btn-webcam')?.classList.toggle('hw-btn-active', this.state.webcam.enabled);
    document.getElementById('led-webcam')?.classList.toggle('led-emerald', this.state.webcam.status === 'active');
    document.getElementById('led-webcam')?.classList.toggle('led-orange', this.state.webcam.enabled && this.state.webcam.status !== 'active');
    document.getElementById('stage-viewport-wrap')?.classList.toggle('is-webcam-split', this.state.webcam.enabled);

    const webcamVid = document.getElementById('webcam-video') as HTMLVideoElement | null;
    if (webcamVid) {
      webcamVid.classList.toggle('is-mirrored', this.state.webcam.mirrored);
      webcamVid.style.display = this.state.webcam.status === 'active' ? 'block' : 'none';
    }
    const camLiveLed = document.getElementById('led-webcam-live');
    camLiveLed?.classList.toggle('led-emerald', this.state.webcam.status === 'active');
    camLiveLed?.classList.toggle('led-vermilion', this.state.webcam.status === 'denied' || this.state.webcam.status === 'unavailable' || this.state.webcam.status === 'error');
    const camFallback = document.getElementById('webcam-fallback');
    if (camFallback) {
      const showFallback = this.state.webcam.enabled && this.state.webcam.status !== 'active';
      camFallback.style.display = showFallback ? 'flex' : 'none';
      const titleEl = document.getElementById('webcam-fallback-title');
      const descEl = document.getElementById('webcam-fallback-desc');
      if (titleEl && descEl) {
        if (this.state.webcam.status === 'requesting') {
          titleEl.textContent = t.webcamRequesting;
          descEl.textContent = t.webcamDeniedDesc;
        } else if (this.state.webcam.status === 'denied') {
          titleEl.textContent = t.webcamDeniedTitle;
          descEl.textContent = t.webcamDeniedDesc;
        } else {
          titleEl.textContent = t.webcamUnavailableTitle;
          descEl.textContent = t.webcamUnavailableDesc;
        }
      }
    }
    if (this.state.webcam.status === 'active') {
      this.attachWebcamVideoElement();
    }

    const logBadge = document.getElementById('badge-log-loops');
    if (logBadge) {
      logBadge.textContent = String(this.state.practiceLog.totalLoops);
    }
    const pwaBtn = document.getElementById('btn-install-pwa');
    if (pwaBtn) {
      pwaBtn.textContent = this.state.pwaInstalled ? t.installedAppBtn : t.installAppBtn;
      pwaBtn.classList.toggle('hw-btn-emerald', this.state.pwaInstalled);
    }
    const zoomInput = document.getElementById('range-zoom') as HTMLInputElement | null;
    if (zoomInput) zoomInput.value = String(this.state.videoTransform.zoom);
    const zoomVal = document.getElementById('val-zoom');
    if (zoomVal) zoomVal.textContent = `${this.state.videoTransform.zoom.toFixed(1)}×`;
    const panBtn = document.getElementById('btn-pan-lock');
    if (panBtn) {
      panBtn.textContent = this.state.videoTransform.panLocked ? t.panLock : t.panUnlock;
      panBtn.classList.toggle('hw-btn-active', this.state.videoTransform.panLocked);
    }
    this.stageCanvas?.classList.toggle('pan-locked', this.state.videoTransform.panLocked);
    const gridVal = document.getElementById('val-grid');
    if (gridVal) gridVal.textContent = t.gridModes[this.state.videoTransform.grid];

    // Transport state
    const playLabel = document.getElementById('play-label');
    if (playLabel) {
      playLabel.textContent = this.state.isPlaying ? `❚❚ ${t.pause}` : `▶ ${t.play}`;
    }
    document
      .getElementById('btn-loop-toggle')
      ?.classList.toggle('hw-btn-active', isLoopReady(this.state.loop));

    // Mixer mode & faders
    document.getElementById('mode-stems')?.classList.toggle('active', this.state.mixer.mode === 'stems');
    document.getElementById('mode-dsp')?.classList.toggle('active', this.state.mixer.mode === 'dsp');
    const cancelRow = document.getElementById('dsp-cancel-row');
    if (cancelRow) {
      cancelRow.style.display = this.state.mixer.mode === 'dsp' ? 'flex' : 'none';
    }
    document.querySelectorAll<HTMLButtonElement>('[data-mixer-preset]').forEach((btn) => {
      btn.classList.toggle('hw-btn-active', btn.dataset.mixerPreset === this.state.activePreset);
    });
    this.syncMixerFadersDom();

    // Speed, Transpose & Step-Up
    const speedInput = document.getElementById('range-speed') as HTMLInputElement | null;
    if (speedInput) speedInput.value = String(this.state.speed);
    const speedVal = document.getElementById('val-speed');
    if (speedVal) speedVal.textContent = `${this.state.speed.toFixed(2)}×`;
    const effBpmVal = document.getElementById('val-eff-bpm');
    if (effBpmVal) {
      effBpmVal.textContent = `${computeEffectiveBpm(this.state.metronome.bpm, this.state.speed).toFixed(1)} BPM`;
    }
    document.querySelectorAll<HTMLButtonElement>('[data-speed-preset]').forEach((btn) => {
      const sp = Number(btn.dataset.speedPreset);
      btn.classList.toggle('hw-btn-active', Math.abs(sp - this.state.speed) < 0.01);
    });
    document.getElementById('btn-pitch-lock')?.classList.toggle('hw-btn-emerald', this.state.preservesPitch);
    document.getElementById('led-pitch-lock')?.classList.toggle('led-emerald', this.state.preservesPitch);

    const semiInput = document.getElementById('range-semi') as HTMLInputElement | null;
    if (semiInput) semiInput.value = String(this.state.semitones);
    const semiVal = document.getElementById('val-semi');
    if (semiVal) semiVal.textContent = formatSemitones(this.state.semitones);

    // Step-up box & ladder
    const stepOn = this.state.stepUp.config.enabled;
    document.getElementById('stepup-box')?.classList.toggle('active', stepOn);
    document.getElementById('led-stepup')?.classList.toggle('led-orange', stepOn);
    const stepBtn = document.getElementById('btn-stepup-toggle');
    if (stepBtn) {
      stepBtn.textContent = stepOn ? t.stepUpOn : t.stepUpOff;
      stepBtn.classList.toggle('hw-btn-active', stepOn);
    }
    const ladder = computeStepLadder(this.state.stepUp.config);
    const ladderEl = document.getElementById('step-ladder');
    if (ladderEl) {
      ladderEl.innerHTML = ladder
        .map((sp, idx) => {
          const cls =
            this.state.stepUp.completed || idx < this.state.stepUp.currentStepIndex
              ? 'passed'
              : idx === this.state.stepUp.currentStepIndex && stepOn
                ? 'current'
                : '';
          return `<span class="step-pill ${cls}">${sp.toFixed(2)}×</span>`;
        })
        .join('');
    }
    const stepStatus = document.getElementById('stepup-status');
    if (stepStatus) {
      stepStatus.textContent = this.state.stepUp.completed
        ? t.stepUpDone
        : stepOn
          ? `${this.state.stepUp.completedRepeatsInStep}/${this.state.stepUp.config.repeatsPerStep}`
          : '';
    }

    // Metronome
    const bpmEl = document.getElementById('val-bpm');
    if (bpmEl) bpmEl.textContent = `${this.state.metronome.bpm.toFixed(1)} BPM`;
    const confEl = document.getElementById('badge-bpm-conf');
    if (confEl) {
      const det = this.state.bpmDetection;
      if (det && det.confidence > 0) {
        const pct = Math.round(det.confidence * 100);
        confEl.textContent = `${t.bpmConfLabel} ${pct}%`;
        confEl.classList.toggle('conf-high', det.confidence >= 0.7);
        confEl.classList.toggle('conf-mid', det.confidence >= 0.4 && det.confidence < 0.7);
        confEl.title = `${det.bpm.toFixed(1)} BPM · ½× ${det.halfTimeBpm.toFixed(1)} · 2× ${det.doubleTimeBpm.toFixed(1)} · offset ${det.firstBeatSec.toFixed(3)}s`;
      } else {
        confEl.textContent = `${t.bpmConfLabel} --`;
        confEl.classList.remove('conf-high', 'conf-mid');
      }
    }
    const halfBtn = document.getElementById('btn-bpm-half') as HTMLButtonElement | null;
    if (halfBtn) {
      halfBtn.title = `${t.bpmHalfTip} → ${clampBpm(this.state.metronome.bpm * 0.5).toFixed(1)} BPM`;
    }
    const dblBtn = document.getElementById('btn-bpm-double') as HTMLButtonElement | null;
    if (dblBtn) {
      dblBtn.title = `${t.bpmDoubleTip} → ${clampBpm(this.state.metronome.bpm * 2).toFixed(1)} BPM`;
    }
    document
      .getElementById('btn-click-toggle')
      ?.classList.toggle('hw-btn-active', this.state.metronome.clickEnabled);
    document
      .getElementById('btn-countin-toggle')
      ?.classList.toggle('hw-btn-active', this.state.metronome.countInEnabled);
    this.syncCountInOverlayDom();

    // Waveform zoom active button
    document.querySelectorAll<HTMLButtonElement>('[data-wzoom]').forEach((btn) => {
      btn.classList.toggle('hw-btn-active', Number(btn.dataset.wzoom) === this.state.waveformZoom);
    });

    this.syncLoopReadout();
    this.renderSectionCards();
    this.syncLiveReadouts();
    this.syncPrivacyAuditDom();
  }

  private syncCountInOverlayDom(): void {
    const overlay = document.getElementById('stage-countin-overlay');
    if (!overlay) return;

    const beatNum = this.state.countInBeat;
    const active = beatNum !== null && beatNum > 0;
    overlay.classList.toggle('is-active', active);
    overlay.setAttribute('aria-hidden', active ? 'false' : 'true');
    if (!active) {
      overlay.removeAttribute('data-countin-beat');
      return;
    }

    const total = Math.max(1, this.state.countInTotal || 4);
    const progress = Math.max(0, Math.min(1, this.state.countInProgress));
    const isFinalBeat = beatNum === 1;
    overlay.setAttribute('data-countin-beat', String(beatNum));
    overlay.classList.toggle('is-final-beat', isFinalBeat);

    const numEl = document.getElementById('countin-numeral');
    if (numEl && numEl.textContent !== String(beatNum)) {
      numEl.textContent = String(beatNum);
    }

    const plateEl = document.getElementById('countin-numeral-plate');
    if (plateEl) {
      const pop = 1 + (1 - progress) * 0.09;
      plateEl.style.transform = `scale(${pop.toFixed(3)})`;
    }

    const ringEl = document.getElementById('countin-pulse-ring');
    if (ringEl) {
      const scale = 1 + progress * 0.72;
      const alpha = Math.max(0, (1 - progress) * 0.9);
      ringEl.style.transform = `scale(${scale.toFixed(3)})`;
      ringEl.style.opacity = alpha.toFixed(3);
    }

    const outerRingEl = document.getElementById('countin-pulse-ring-outer');
    if (outerRingEl) {
      const scale2 = 1.08 + progress * 1.15;
      const alpha2 = Math.max(0, (1 - progress) * 0.48);
      outerRingEl.style.transform = `scale(${scale2.toFixed(3)})`;
      outerRingEl.style.opacity = alpha2.toFixed(3);
    }

    const stepIdx = total - beatNum;
    const segs = overlay.querySelectorAll<HTMLElement>('[data-ci-seg]');
    segs.forEach((seg) => {
      const idx = Number(seg.dataset.ciSeg);
      const passed = idx < stepIdx;
      const current = idx === stepIdx;
      seg.classList.toggle('is-passed', passed);
      seg.classList.toggle('is-current', current);
      seg.classList.toggle('is-last', idx === total - 1);
      const fill = seg.querySelector<HTMLElement>('.countin-beat-fill');
      if (fill) {
        const pct = passed ? 100 : current ? Math.round(Math.max(18, progress * 100)) : 0;
        fill.style.width = `${pct}%`;
      }
    });

    const kickerEl = document.getElementById('countin-kicker');
    if (kickerEl) {
      const effBpm = computeEffectiveBpm(this.state.metronome.bpm, this.state.speed);
      kickerEl.textContent = isFinalBeat
        ? `${this.t.countInOverlayGo} · ${effBpm.toFixed(0)} BPM`
        : `${this.t.countInOverlayKicker} · ${effBpm.toFixed(0)} BPM`;
    }
  }

  private syncPrivacyAuditDom(): void {
    const status = document.getElementById('privacy-observed-info');
    if (status) status.hidden = this.state.privacyAudit.externalRequests !== 0 || this.state.privacyAudit.uploadedBytes !== 0;
    const extEl = document.getElementById('privacy-external-val');
    if (extEl) extEl.textContent = String(this.state.privacyAudit.externalRequests);
    const locEl = document.getElementById('privacy-local-val');
    if (locEl) locEl.textContent = String(this.state.privacyAudit.localRequests);
  }

  private syncMixerFadersDom(): void {
    const effective = computeEffectiveChannelGains(this.state.mixer.channels);
    for (const id of STEM_IDS) {
      const ch = this.state.mixer.channels[id];
      const eff = effective[id];
      const norm = ch.level / 1.5; // 0..1
      const slotEl = document.querySelector<HTMLElement>(`[data-fader="${id}"]`);
      const trackSpan = Math.max(90, (slotEl?.clientHeight ?? 104) - 14);
      const bottomPx = Math.round(norm * trackSpan);

      const strip = document.getElementById(`strip-${id}`);
      strip?.classList.toggle('is-muted', ch.muted);
      strip?.classList.toggle('is-solo', ch.solo);

      const cap = document.getElementById(`fader-cap-${id}`);
      if (cap) cap.style.bottom = `${bottomPx}px`;

      const fill = document.getElementById(`fader-fill-${id}`);
      if (fill) fill.style.height = `${Math.max(0, bottomPx + 4)}px`;

      const dbEl = document.getElementById(`db-${id}`);
      if (dbEl) dbEl.textContent = formatGainDb(eff);

      document.getElementById(`btn-mute-${id}`)?.classList.toggle('mute-on', ch.muted);
      document.getElementById(`btn-solo-${id}`)?.classList.toggle('solo-on', ch.solo);
    }
  }

  private syncLoopReadout(): void {
    const el = document.getElementById('ab-span-badge');
    if (!el) return;
    if (this.state.loop.pointA !== null && this.state.loop.pointB !== null) {
      const span = Math.max(0, this.state.loop.pointB - this.state.loop.pointA);
      const bars = (span / ((60 / this.state.metronome.bpm) * this.state.metronome.beatsPerBar)).toFixed(1);
      el.textContent = `A ${formatTimecode(this.state.loop.pointA)} → B ${formatTimecode(this.state.loop.pointB)}  ·  ${span.toFixed(2)}s (${bars} ${this.state.locale === 'zh' ? '小节' : 'bars'})`;
      el.classList.toggle('active', this.state.loop.enabled);
    } else {
      el.textContent = this.t.noLoopSpan;
      el.classList.remove('active');
    }
  }

  private renderSectionCards(): void {
    const strip = document.getElementById('sections-strip');
    if (!strip) return;
    const activeSec = findSectionAtTime(this.state.sections, this.state.currentTimeSec);

    const trackRec = this.state.practiceLog.tracks[this.state.activeTrackId];

    strip.innerHTML = this.state.sections
      .map((sec) => {
        const color = SECTION_COLORS[sec.kind];
        const isActive = activeSec?.id === sec.id;
        const mastery = trackRec?.sections[sec.id];
        return `
          <div class="section-card ${isActive ? 'active' : ''}" data-section-id="${sec.id}" style="border-top-color:${color}">
            <div class="section-card-head">
              <span class="section-card-title">
                <span class="section-dot" style="background:${color}"></span>
                ${escapeHtml(sec.label)}
              </span>
              <span class="section-card-time mono">${formatShortTime(sec.startSec)}–${formatShortTime(sec.endSec)}</span>
            </div>
            <div class="section-card-note">${escapeHtml(sec.note ?? this.t.sectionKinds[sec.kind])}</div>
            <div class="section-card-foot">
              <div style="display:flex;align-items:center;gap:5px">
                <span class="section-speed-chip mono">${sec.targetSpeed ? `${sec.targetSpeed.toFixed(2)}×` : this.t.loopSection}</span>
                ${
                  mastery && mastery.highestSpeed > 0
                    ? `<span class="section-mastery-chip mono">★ ${mastery.highestSpeed.toFixed(2)}× · ${mastery.loopsCompleted}L</span>`
                    : ''
                }
              </div>
              <button class="section-icon-btn" data-delete-section="${sec.id}" title="${this.t.deleteSection}" type="button">×</button>
            </div>
          </div>
        `;
      })
      .join('');

    strip.querySelectorAll<HTMLElement>('[data-section-id]').forEach((card) => {
      card.addEventListener('click', (e) => {
        if ((e.target as HTMLElement).closest('[data-delete-section]')) return;
        const sec = this.state.sections.find((s) => s.id === card.dataset.sectionId);
        if (sec) this.activateSectionLoop(sec);
      });
    });

    strip.querySelectorAll<HTMLButtonElement>('[data-delete-section]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.dataset.deleteSection;
        if (!id) return;
        this.state.sections = removeSection(this.state.sections, id);
        this.scheduleAutoSave();
        this.syncUi();
      });
    });
  }

  private syncModals(): void {
    document.getElementById('modal-queue')?.classList.toggle('open', this.state.queueModalOpen);
    document
      .getElementById('modal-shortcuts')
      ?.classList.toggle('open', this.state.shortcutsModalOpen);
    document.getElementById('modal-section')?.classList.toggle('open', this.state.sectionModalOpen);
    document
      .getElementById('modal-practice-log')
      ?.classList.toggle('open', this.state.practiceLogModalOpen);

    if (this.state.practiceLogModalOpen) {
      this.renderPracticeLogModalBody();
    }

    if (this.state.queueModalOpen) {
      const list = document.getElementById('queue-list');
      if (list) {
        list.innerHTML = this.state.queue
          .map((item) => {
            const active = item.id === this.state.activeTrackId;
            return `
              <div class="queue-item ${active ? 'active' : ''}" data-queue-select="${item.id}">
                <div style="min-width:0">
                  <div style="font-weight:700;font-size:13px">${escapeHtml(item.title)}</div>
                  <div style="font-size:11px;color:var(--ink-secondary)">${escapeHtml(item.subtitle)}</div>
                </div>
                <span class="mono" style="font-size:11px;color:${active ? 'var(--orange)' : 'var(--ink-muted)'};flex-shrink:0">
                  ${active ? this.t.queueActive : `${item.bpm} BPM · ${formatShortTime(item.durationSec)}`}
                </span>
              </div>
            `;
          })
          .join('');
        list.querySelectorAll<HTMLElement>('[data-queue-select]').forEach((row) => {
          row.addEventListener('click', () => {
            const id = row.dataset.queueSelect;
            if (id) void this.selectQueueTrack(id);
          });
        });
      }
    }
  }

  private renderPracticeLogModalBody(): void {
    const body = document.getElementById('practice-log-body');
    if (!body) return;
    const t = this.t;
    const summary = getTrackMasterySummary(this.state.practiceLog, this.state.activeTrackId);
    const trackRec = this.state.practiceLog.tracks[this.state.activeTrackId];

    const sectionRows = this.state.sections
      .map((sec) => {
        const m = trackRec?.sections[sec.id];
        const best = m?.highestSpeed ?? 0;
        const pct = Math.min(100, Math.round(best * 100));
        const isFull = best >= 1.0;
        return `
          <div class="mastery-sec-row">
            <div class="mastery-sec-head">
              <span>${escapeHtml(sec.label)}</span>
              <span class="mono" style="font-size:11px;color:${isFull ? 'var(--emerald)' : best > 0 ? 'var(--orange)' : 'var(--ink-muted)'}">
                ${best > 0 ? `${best.toFixed(2)}× · ${m?.loopsCompleted ?? 0} loops` : '—'}
              </span>
            </div>
            <div class="mastery-bar-track">
              <div class="mastery-bar-fill ${isFull ? 'is-full' : ''}" style="width:${pct}%"></div>
            </div>
          </div>
        `;
      })
      .join('');

    const historyRows =
      this.state.practiceLog.history.length === 0
        ? `<p style="margin:4px 0;color:var(--ink-muted);font-size:11.5px">${t.practiceEmpty}</p>`
        : this.state.practiceLog.history
            .slice(0, 10)
            .map(
              (entry) => `
              <div class="mastery-history-row mono">
                <span>${escapeHtml(entry.sectionLabel)} · ${escapeHtml(entry.trackTitle)}</span>
                <span style="color:var(--orange)">${entry.speed.toFixed(2)}× · ${entry.loops}L</span>
              </div>
            `
            )
            .join('');

    body.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:12px">
        <div class="mastery-kpi-grid mono">
          <div class="mastery-kpi">
            <span>${t.practiceStatTime}</span>
            <strong>${formatPracticeDuration(this.state.practiceLog.totalPracticeSec, this.state.locale)}</strong>
          </div>
          <div class="mastery-kpi">
            <span>${t.practiceStatLoops}</span>
            <strong class="accent">${this.state.practiceLog.totalLoops}</strong>
          </div>
          <div class="mastery-kpi">
            <span>${t.practiceStatPeak}</span>
            <strong class="emerald">${summary.highestSpeed > 0 ? `${summary.highestSpeed.toFixed(2)}×` : '—'}</strong>
          </div>
          <div class="mastery-kpi">
            <span>${t.practiceStatMastered}</span>
            <strong class="emerald">${summary.sectionsMasteredFullSpeed}/${this.state.sections.length}</strong>
          </div>
        </div>
        <div>
          <div style="font-size:11px;font-weight:700;color:var(--ink-secondary);margin-bottom:6px;text-transform:uppercase">${t.practiceSectionsHeading}</div>
          <div class="mastery-section-list">${sectionRows}</div>
        </div>
        <div>
          <div style="font-size:11px;font-weight:700;color:var(--ink-secondary);margin-bottom:6px;text-transform:uppercase">${t.practiceHistoryHeading}</div>
          <div class="mastery-history-list">${historyRows}</div>
        </div>
      </div>
    `;
  }

  private syncLiveReadouts(): void {
    const curEl = document.getElementById('lcd-current');
    const totEl = document.getElementById('lcd-total');
    const bbEl = document.getElementById('lcd-bar-beat');
    const lpEl = document.getElementById('lcd-loop-progress');

    if (curEl) curEl.textContent = formatTimecode(this.state.currentTimeSec);
    if (totEl) totEl.textContent = ` / ${formatTimecode(this.state.durationSec)}`;

    const beatPos = getBeatPosition(
      this.state.currentTimeSec,
      this.state.metronome.bpm,
      this.state.metronome.offsetSec,
      this.state.metronome.beatsPerBar
    );

    if (bbEl) {
      bbEl.textContent = `BAR ${String(beatPos.bar).padStart(2, '0')} · BEAT ${beatPos.beat}`;
    }
    if (lpEl) {
      const rep = this.state.stepUp.completedRepeatsInStep + 1;
      const tot = this.state.stepUp.config.repeatsPerStep;
      lpEl.textContent = this.state.stepUp.config.enabled
        ? `${this.t.loopCountLabel} ${Math.min(rep, tot)}/${tot} · ${this.state.speed.toFixed(2)}×`
        : `${this.t.loopCountLabel} ${isLoopReady(this.state.loop) ? 'ON' : 'OFF'}`;
    }

    // Update the active count
    document.querySelectorAll<HTMLElement>('[data-beat-led]').forEach((led) => {
      const b = Number(led.dataset.beatLed);
      const lit = b === beatPos.beat;
      led.classList.toggle('lit-accent', lit && b === 1);
      led.classList.toggle('lit', lit && b > 1);
    });
  }

  // --- 60FPS Render & Sync Loop ---

  private startLoop(): void {
    const tick = (nowMs: number) => {
      this.rafId = window.requestAnimationFrame(tick);
      if (!this.lastRafMs) this.lastRafMs = nowMs;
      const dtSec = Math.min(0.25, Math.max(0, (nowMs - this.lastRafMs) / 1000));
      this.lastRafMs = nowMs;

      // Frame-accurate audio-locked visual Count-In progression (4 -> 3 -> 2 -> 1 -> seamless beat 1)
      if (this.countInClock) {
        const clock = this.countInClock;
        const audioNow = this.audio.getAudioContextTime();
        let elapsedMs: number;
        if (audioNow !== null && clock.ctxStartTime !== null && audioNow >= clock.ctxStartTime) {
          elapsedMs = (audioNow - clock.ctxStartTime) * 1000;
        } else {
          elapsedMs = Math.max(0, performance.now() - clock.startPerfMs);
        }
        const ci = computeCountInVisualState(elapsedMs, clock.beatDurationMs, clock.totalBeats);
        if (!ci.active) {
          const offset = clock.targetOffsetSec;
          this.clearCountIn();
          this.beginActualPlayback(offset);
        } else {
          this.state.countInBeat = ci.countdownNumber;
          this.state.countInProgress = ci.beatProgress;
          this.state.countInTotal = ci.totalBeats;
          this.syncCountInOverlayDom();
        }
      }

      // Update playhead & accumulate active practice time
      if (this.state.isPlaying) {
        this.practiceAccumSec += dtSec;
        if (nowMs - this.lastPracticeFlushMs >= 3000) {
          this.lastPracticeFlushMs = nowMs;
          this.flushPracticeSeconds();
        }
        if (this.audio.getMode() === 'stems') {
          this.state.currentTimeSec = this.audio.getStemCurrentTime();
        } else {
          this.state.currentTimeSec = this.hiddenVideo.currentTime;
        }

        // Check A-B Loop wrap
        if (shouldWrapABLoop(this.state.currentTimeSec, this.state.loop, 0.03)) {
          this.handleLoopWrap();
        } else if (this.state.currentTimeSec >= this.state.durationSec - 0.025) {
          if (isLoopReady(this.state.loop)) {
            this.handleLoopWrap();
          } else {
            this.seekTo(0);
          }
        }

        // Trigger real-time metronome click on beat crossings
        if (this.state.metronome.clickEnabled) {
          const bp = getBeatPosition(
            this.state.currentTimeSec,
            this.state.metronome.bpm,
            this.state.metronome.offsetSec,
            this.state.metronome.beatsPerBar
          );
          if (bp.totalBeat !== this.state.lastClickTotalBeat) {
            this.state.lastClickTotalBeat = bp.totalBeat;
            this.audio.triggerMetronomeClick(bp.beat === 1, this.state.metronome.volume);
          }
        }
      }

      // Auto-follow waveform scroll when zoomed in
      if (this.state.waveformZoom > 1) {
        const viewDur = this.state.durationSec / this.state.waveformZoom;
        if (
          this.state.currentTimeSec < this.state.waveformScrollSec ||
          this.state.currentTimeSec > this.state.waveformScrollSec + viewDur
        ) {
          this.state.waveformScrollSec = Math.max(
            0,
            Math.min(this.state.durationSec - viewDur, this.state.currentTimeSec - viewDur * 0.25)
          );
        }
      } else {
        this.state.waveformScrollSec = 0;
      }

      // Sample live Web Audio meters (or subtle idle beat energy for visual telemetry)
      const meters = this.audio.readMeters();
      const beatPos = getBeatPosition(
        this.state.currentTimeSec,
        this.state.metronome.bpm,
        this.state.metronome.offsetSec,
        this.state.metronome.beatsPerBar
      );
      const effective = computeEffectiveChannelGains(this.state.mixer.channels);
      const beatPulse = Math.pow(1 - beatPos.beatProgress, 2.2);

      for (const id of STEM_IDS) {
        const el = document.getElementById(`meter-${id}`);
        if (!el) continue;
        const live = meters.channels[id];
        const preview =
          this.state.isPlaying
            ? live
            : effective[id] > 0
              ? (0.12 + 0.22 * beatPulse * (id === 'drums' ? 1.4 : id === 'bass' ? 1.15 : 0.9)) *
                Math.min(1, effective[id])
              : 0;
        const pct = Math.min(100, Math.round(Math.max(live, preview) * 100));
        el.style.height = `${pct}%`;
        el.style.background = pct > 84 ? 'var(--orange)' : 'var(--emerald)';
      }

      const vuL = document.getElementById('vu-l');
      const vuR = document.getElementById('vu-r');
      const ml = this.state.isPlaying
        ? meters.masterLeft
        : 0.22 + beatPulse * 0.28;
      const mr = this.state.isPlaying
        ? meters.masterRight
        : 0.2 + beatPulse * 0.25;
      if (vuL) {
        vuL.style.width = `${Math.min(100, Math.round(ml * 100))}%`;
        vuL.classList.toggle('hot', ml > 0.8);
      }
      if (vuR) {
        vuR.style.width = `${Math.min(100, Math.round(mr * 100))}%`;
        vuR.classList.toggle('hot', mr > 0.8);
      }

      this.syncLiveReadouts();
      this.renderCanvases(beatPos, Math.max(ml, mr));
    };

    this.rafId = window.requestAnimationFrame(tick);
  }

  private renderCanvases(
    beatPos: ReturnType<typeof getBeatPosition>,
    meterLevel: number
  ): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    // 1. Video / Choreography Mirror Stage
    if (this.stageCanvas) {
      const w = this.stageCanvas.clientWidth;
      const h = this.stageCanvas.clientHeight;
      if (w > 0 && h > 0) {
        const targetW = Math.round(w * dpr);
        const targetH = Math.round(h * dpr);
        if (this.stageCanvas.width !== targetW || this.stageCanvas.height !== targetH) {
          this.stageCanvas.width = targetW;
          this.stageCanvas.height = targetH;
        }
        const ctx = this.stageCanvas.getContext('2d');
        if (ctx) {
          renderVideoStageFrame(ctx, {
            width: w,
            height: h,
            dpr,
            videoElement: this.hasVideoFrame ? this.hiddenVideo : null,
            hasVideoFrame: this.hasVideoFrame,
            transform: this.state.videoTransform,
            currentTimeSec: this.state.currentTimeSec,
            durationSec: this.state.durationSec,
            beatPos,
            isPlaying: this.state.isPlaying,
            activeSection: findSectionAtTime(this.state.sections, this.state.currentTimeSec),
            countInBeat: null,
            theme: this.state.theme,
            locale: this.state.locale,
            meterLevel,
          });
        }
      }
    }

    // 2. High-DPI Waveform & Sections Timeline
    if (this.waveCanvas) {
      const w = this.waveCanvas.clientWidth;
      const h = this.waveCanvas.clientHeight;
      if (w > 0 && h > 0) {
        const targetW = Math.round(w * dpr);
        const targetH = Math.round(h * dpr);
        if (this.waveCanvas.width !== targetW || this.waveCanvas.height !== targetH) {
          this.waveCanvas.width = targetW;
          this.waveCanvas.height = targetH;
        }
        const ctx = this.waveCanvas.getContext('2d');
        if (ctx) {
          const view = getWaveformViewWindow(this.state.durationSec, this.state.waveformZoom, this.state.waveformScrollSec);
          const beats = this.gridVisible ? generateBeatGrid(
            this.state.durationSec,
            this.state.metronome.bpm,
            this.state.metronome.offsetSec,
            this.state.metronome.beatsPerBar,
            view.viewStartSec,
            view.viewStartSec + view.viewDurationSec
          ) : [];
          renderWaveformCanvas(ctx, {
            width: w,
            height: h,
            dpr,
            peaks: this.state.waveformPeaks,
            durationSec: this.state.durationSec,
            currentTimeSec: this.state.currentTimeSec,
            loop: this.state.loop,
            sections: this.state.sections,
            beats,
            zoom: this.state.waveformZoom,
            scrollOffsetSec: this.state.waveformScrollSec,
            hoverTimeSec: this.state.hoverWaveTime,
            draggingHandle: this.state.draggingWaveHandle,
            theme: this.state.theme,
          });
        }
      }
    }
  }

  public destroy(): void {
    this.flushPracticeSeconds();
    this.stopWebcamStream();
    window.cancelAnimationFrame(this.rafId);
    this.clearCountIn();
    this.audio.stopStems();
  }
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const rootEl = document.getElementById('app');
if (rootEl) {
  new LoopDeckApp(rootEl);
}

if (
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  (window.location.protocol === 'https:' ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1')
) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {
      // ignore SW registration errors in restricted contexts
    });
  });
}

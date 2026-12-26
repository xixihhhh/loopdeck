import { clampSpeed } from './trainer.js';
import type { Locale } from './types.js';

export const PRACTICE_LOG_STORAGE_KEY = 'loopdeck.practice.log.v1';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export interface SectionMasteryRecord {
  sectionId: string;
  label: string;
  highestSpeed: number;
  loopsCompleted: number;
  practiceSec: number;
  lastPracticedAt: string;
}

export interface TrackPracticeRecord {
  trackId: string;
  trackTitle: string;
  totalPracticeSec: number;
  totalLoops: number;
  highestSpeed: number;
  sections: Record<string, SectionMasteryRecord>;
  lastPracticedAt: string;
}

export interface PracticeLogEntry {
  id: string;
  trackId: string;
  trackTitle: string;
  sectionLabel: string;
  speed: number;
  loops: number;
  durationSec: number;
  timestamp: string;
}

export interface PracticeLogState {
  version: 1;
  totalPracticeSec: number;
  totalLoops: number;
  tracks: Record<string, TrackPracticeRecord>;
  history: PracticeLogEntry[];
}

export interface TrackMasterySummary {
  totalPracticeSec: number;
  totalMinutes: number;
  totalLoops: number;
  highestSpeed: number;
  sectionsPracticed: number;
  sectionsMasteredFullSpeed: number;
}

export function createEmptyPracticeLog(): PracticeLogState {
  return {
    version: 1,
    totalPracticeSec: 0,
    totalLoops: 0,
    tracks: {},
    history: [],
  };
}

function getDefaultStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function loadPracticeLog(storage?: StorageLike | null): PracticeLogState {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return createEmptyPracticeLog();
  try {
    const raw = store.getItem(PRACTICE_LOG_STORAGE_KEY);
    if (!raw) return createEmptyPracticeLog();
    const parsed = JSON.parse(raw) as Partial<PracticeLogState>;
    if (!parsed || parsed.version !== 1 || typeof parsed.tracks !== 'object') {
      return createEmptyPracticeLog();
    }
    return {
      version: 1,
      totalPracticeSec: Math.max(0, Number(parsed.totalPracticeSec) || 0),
      totalLoops: Math.max(0, Math.round(Number(parsed.totalLoops) || 0)),
      tracks: parsed.tracks ?? {},
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, 60) : [],
    };
  } catch {
    return createEmptyPracticeLog();
  }
}

export function savePracticeLog(state: PracticeLogState, storage?: StorageLike | null): void {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return;
  try {
    store.setItem(PRACTICE_LOG_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota restrictions
  }
}

export function resetPracticeLog(storage?: StorageLike | null): PracticeLogState {
  const empty = createEmptyPracticeLog();
  savePracticeLog(empty, storage);
  return empty;
}

function ensureTrackRecord(
  state: PracticeLogState,
  trackId: string,
  trackTitle: string,
  nowIso: string
): TrackPracticeRecord {
  const existing = state.tracks[trackId];
  if (existing) {
    return {
      ...existing,
      trackTitle: trackTitle || existing.trackTitle,
      sections: { ...existing.sections },
    };
  }
  return {
    trackId,
    trackTitle,
    totalPracticeSec: 0,
    totalLoops: 0,
    highestSpeed: 0,
    sections: {},
    lastPracticedAt: nowIso,
  };
}

/**
 * Records a completed A-B loop and updates track + section tempo mastery high-water marks.
 */
export function recordPracticeLoop(
  state: PracticeLogState,
  event: {
    trackId: string;
    trackTitle: string;
    sectionId?: string | null;
    sectionLabel?: string | null;
    speed: number;
    loopDurationSec?: number;
    nowIso?: string;
  }
): PracticeLogState {
  const nowIso = event.nowIso ?? new Date().toISOString();
  const speed = clampSpeed(event.speed);
  const secId = event.sectionId || 'ab-custom';
  const secLabel = (event.sectionLabel || 'A-B Loop').trim();
  const loopDur = Math.max(0, Number(event.loopDurationSec) || 0);

  const track = ensureTrackRecord(state, event.trackId, event.trackTitle, nowIso);
  track.totalLoops += 1;
  track.highestSpeed = Math.max(track.highestSpeed, speed);
  track.lastPracticedAt = nowIso;

  const prevSec = track.sections[secId];
  track.sections[secId] = {
    sectionId: secId,
    label: secLabel,
    highestSpeed: Math.max(prevSec?.highestSpeed ?? 0, speed),
    loopsCompleted: (prevSec?.loopsCompleted ?? 0) + 1,
    practiceSec: prevSec?.practiceSec ?? 0,
    lastPracticedAt: nowIso,
  };

  // Merge consecutive loops on the same track/section/speed within recent history top row
  const history = [...state.history];
  const top = history[0];
  if (
    top &&
    top.trackId === event.trackId &&
    top.sectionLabel === secLabel &&
    Math.abs(top.speed - speed) < 0.005
  ) {
    history[0] = {
      ...top,
      loops: top.loops + 1,
      durationSec: Number((top.durationSec + loopDur).toFixed(1)),
      timestamp: nowIso,
    };
  } else {
    history.unshift({
      id: `log-${nowIso}-${Math.random().toString(36).slice(2, 6)}`,
      trackId: event.trackId,
      trackTitle: event.trackTitle,
      sectionLabel: secLabel,
      speed,
      loops: 1,
      durationSec: Number(loopDur.toFixed(1)),
      timestamp: nowIso,
    });
  }

  return {
    version: 1,
    totalPracticeSec: state.totalPracticeSec,
    totalLoops: state.totalLoops + 1,
    tracks: {
      ...state.tracks,
      [event.trackId]: track,
    },
    history: history.slice(0, 50),
  };
}

/**
 * Accumulates real active practice time (seconds) on the active track and section.
 */
export function recordPracticeSeconds(
  state: PracticeLogState,
  event: {
    trackId: string;
    trackTitle: string;
    sectionId?: string | null;
    sectionLabel?: string | null;
    deltaSec: number;
    speed: number;
    nowIso?: string;
  }
): PracticeLogState {
  const delta = Number(event.deltaSec);
  if (!Number.isFinite(delta) || delta <= 0) return state;

  const nowIso = event.nowIso ?? new Date().toISOString();
  const speed = clampSpeed(event.speed);
  const track = ensureTrackRecord(state, event.trackId, event.trackTitle, nowIso);
  track.totalPracticeSec = Number((track.totalPracticeSec + delta).toFixed(2));
  track.highestSpeed = Math.max(track.highestSpeed, speed);
  track.lastPracticedAt = nowIso;

  if (event.sectionId) {
    const prevSec = track.sections[event.sectionId];
    track.sections[event.sectionId] = {
      sectionId: event.sectionId,
      label: (event.sectionLabel || prevSec?.label || 'Section').trim(),
      highestSpeed: Math.max(prevSec?.highestSpeed ?? 0, speed),
      loopsCompleted: prevSec?.loopsCompleted ?? 0,
      practiceSec: Number(((prevSec?.practiceSec ?? 0) + delta).toFixed(2)),
      lastPracticedAt: nowIso,
    };
  }

  return {
    ...state,
    totalPracticeSec: Number((state.totalPracticeSec + delta).toFixed(2)),
    tracks: {
      ...state.tracks,
      [event.trackId]: track,
    },
  };
}

export function getTrackMasterySummary(
  state: PracticeLogState,
  trackId: string
): TrackMasterySummary {
  const rec = state.tracks[trackId];
  if (!rec) {
    return {
      totalPracticeSec: 0,
      totalMinutes: 0,
      totalLoops: 0,
      highestSpeed: 0,
      sectionsPracticed: 0,
      sectionsMasteredFullSpeed: 0,
    };
  }
  const sections = Object.values(rec.sections);
  return {
    totalPracticeSec: rec.totalPracticeSec,
    totalMinutes: Number((rec.totalPracticeSec / 60).toFixed(1)),
    totalLoops: rec.totalLoops,
    highestSpeed: rec.highestSpeed,
    sectionsPracticed: sections.length,
    sectionsMasteredFullSpeed: sections.filter((s) => s.highestSpeed >= 1.0).length,
  };
}

export function formatPracticeDuration(totalSec: number, locale: Locale): string {
  const secs = Math.max(0, Math.round(totalSec));
  if (secs < 60) {
    return locale === 'zh' ? `${secs} 秒` : `${secs}s`;
  }
  const mins = Math.floor(secs / 60);
  const remSec = secs % 60;
  if (mins < 60) {
    return locale === 'zh'
      ? remSec > 0
        ? `${mins} 分 ${remSec} 秒`
        : `${mins} 分钟`
      : remSec > 0
        ? `${mins}m ${remSec}s`
        : `${mins}m`;
  }
  const hrs = Math.floor(mins / 60);
  const remMin = mins % 60;
  return locale === 'zh' ? `${hrs} 小时 ${remMin} 分` : `${hrs}h ${remMin}m`;
}

export function exportPracticeLogCsv(state: PracticeLogState): string {
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const header = 'Timestamp,Track,Section,Speed,Loops,DurationSec';
  const rows = state.history.map((e) =>
    [
      esc(e.timestamp),
      esc(e.trackTitle),
      esc(e.sectionLabel),
      `${e.speed.toFixed(2)}x`,
      String(e.loops),
      e.durationSec.toFixed(1),
    ].join(',')
  );
  return [header, ...rows].join('\n') + '\n';
}

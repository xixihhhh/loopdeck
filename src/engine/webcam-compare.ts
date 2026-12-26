export type WebcamStatus = 'off' | 'requesting' | 'active' | 'denied' | 'unavailable' | 'error';

export interface WebcamCompareState {
  enabled: boolean;
  status: WebcamStatus;
  mirrored: boolean;
  errorCode: string | null;
}

export interface SplitStageLayout {
  isSplit: boolean;
  choreoWidth: number;
  webcamWidth: number;
}

export function createInitialWebcamState(): WebcamCompareState {
  return {
    enabled: false,
    status: 'off',
    mirrored: true,
    errorCode: null,
  };
}

/**
 * Normalizes DOMException / MediaDevices errors into deterministic user-facing states.
 */
export function resolveWebcamErrorStatus(error: unknown): {
  status: WebcamStatus;
  code: string;
} {
  const errName =
    error && typeof error === 'object' && 'name' in error
      ? String((error as { name?: unknown }).name || '')
      : '';

  if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError' || errName === 'SecurityError') {
    return { status: 'denied', code: errName };
  }
  if (
    errName === 'NotFoundError' ||
    errName === 'DevicesNotFoundError' ||
    errName === 'OverconstrainedError' ||
    errName === 'NotReadableError'
  ) {
    return { status: 'unavailable', code: errName };
  }
  return { status: 'error', code: errName || 'UnknownError' };
}

export function computeSplitStageLayout(totalWidth: number, enabled: boolean): SplitStageLayout {
  const safeW = Math.max(0, Math.round(totalWidth));
  if (!enabled) {
    return { isSplit: false, choreoWidth: safeW, webcamWidth: 0 };
  }
  const gap = 1;
  const half = Math.max(0, Math.floor((safeW - gap) / 2));
  return {
    isSplit: true,
    choreoWidth: half,
    webcamWidth: Math.max(0, safeW - gap - half),
  };
}

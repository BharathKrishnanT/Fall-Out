/**
 * Pure, deterministic Mobile Fullscreen Landscape detection & prompt policy.
 * Ensures mobile visitors receive a clear fullscreen landscape request popup on arrival,
 * while desktop players are never interrupted and mobile users can always continue gracefully.
 */

export interface MobileEnvSnapshot {
  isTouchCapable: boolean;
  isCoarsePointer: boolean;
  isMobileUserAgent: boolean;
  viewportWidth: number;
  viewportHeight: number;
  isFullscreen: boolean;
  dismissedForSession: boolean;
  autostartParam?: boolean;
}

export type MobilePromptReason =
  | 'portrait_and_fullscreen'
  | 'portrait_only'
  | 'fullscreen_only'
  | 'none';

export interface MobilePromptEvaluation {
  isMobile: boolean;
  isPortrait: boolean;
  needsFullscreen: boolean;
  shouldShowPrompt: boolean;
  shouldShowTouchControls: boolean;
  isCompactViewport: boolean;
  reason: MobilePromptReason;
}

const MOBILE_UA_REGEX =
  /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|Tablet/i;

export function isMobileUserAgentString(ua: string): boolean {
  return MOBILE_UA_REGEX.test(ua);
}

export function detectMobileDevice(env: Pick<
  MobileEnvSnapshot,
  'isTouchCapable' | 'isCoarsePointer' | 'isMobileUserAgent' | 'viewportWidth' | 'viewportHeight'
>): boolean {
  const shortSide = Math.min(env.viewportWidth, env.viewportHeight);
  const longSide = Math.max(env.viewportWidth, env.viewportHeight);

  if (env.isMobileUserAgent && shortSide <= 1024) {
    return true;
  }
  if (env.isCoarsePointer && shortSide <= 920) {
    return true;
  }
  if (env.isTouchCapable && shortSide <= 600 && longSide <= 1024) {
    return true;
  }
  return false;
}

export function evaluateMobilePrompt(env: MobileEnvSnapshot): MobilePromptEvaluation {
  const isMobile = detectMobileDevice(env);
  const isPortrait = env.viewportHeight > env.viewportWidth;
  const needsFullscreen = !env.isFullscreen;
  const isCompactViewport = env.viewportWidth <= 960 || env.viewportHeight <= 540;

  if (!isMobile) {
    return {
      isMobile: false,
      isPortrait,
      needsFullscreen: false,
      shouldShowPrompt: false,
      shouldShowTouchControls: false,
      isCompactViewport,
      reason: 'none',
    };
  }

  let reason: MobilePromptReason = 'none';
  if (isPortrait && needsFullscreen) {
    reason = 'portrait_and_fullscreen';
  } else if (isPortrait) {
    reason = 'portrait_only';
  } else if (needsFullscreen) {
    reason = 'fullscreen_only';
  }

  const shouldShowPrompt =
    !env.dismissedForSession && !env.autostartParam && reason !== 'none';

  return {
    isMobile: true,
    isPortrait,
    needsFullscreen,
    shouldShowPrompt,
    shouldShowTouchControls: true,
    isCompactViewport,
    reason,
  };
}

/** Reads the live browser environment into a MobileEnvSnapshot. */
export function readBrowserMobileEnv(
  dismissedForSession: boolean,
  autostartParam = false,
): MobileEnvSnapshot {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return {
      isTouchCapable: false,
      isCoarsePointer: false,
      isMobileUserAgent: false,
      viewportWidth: 1440,
      viewportHeight: 900,
      isFullscreen: false,
      dismissedForSession,
      autostartParam,
    };
  }

  const doc = document as Document & {
    webkitFullscreenElement?: Element | null;
  };
  const isFullscreen = Boolean(document.fullscreenElement || doc.webkitFullscreenElement);
  const isCoarsePointer =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches ||
        window.matchMedia('(any-pointer: coarse)').matches
      : false;
  const isTouchCapable =
    'ontouchstart' in window || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0);
  const isMobileUserAgent =
    typeof navigator !== 'undefined' ? isMobileUserAgentString(navigator.userAgent || '') : false;

  return {
    isTouchCapable,
    isCoarsePointer,
    isMobileUserAgent,
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
    isFullscreen,
    dismissedForSession,
    autostartParam,
  };
}

/**
 * Requests Fullscreen + Landscape Orientation Lock on mobile browsers,
 * returning structured feedback so the UI can show rotate guidance if iOS Safari restricts lock.
 */
export async function requestMobileFullscreenLandscape(): Promise<{
  fullscreenGranted: boolean;
  orientationLocked: boolean;
  fallbackMessage: string | null;
}> {
  let fullscreenGranted = false;
  let orientationLocked = false;

  if (typeof document !== 'undefined') {
    const el = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    try {
      if (!document.fullscreenElement) {
        if (typeof el.requestFullscreen === 'function') {
          await el.requestFullscreen();
          fullscreenGranted = true;
        } else if (typeof el.webkitRequestFullscreen === 'function') {
          await el.webkitRequestFullscreen();
          fullscreenGranted = true;
        }
      } else {
        fullscreenGranted = true;
      }
    } catch {
      fullscreenGranted = Boolean(document.fullscreenElement);
    }
  }

  if (typeof screen !== 'undefined' && screen.orientation) {
    const orient = screen.orientation as ScreenOrientation & {
      lock?: (orientation: string) => Promise<void>;
    };
    if (typeof orient.lock === 'function') {
      try {
        await orient.lock('landscape');
        orientationLocked = true;
      } catch {
        orientationLocked = false;
      }
    }
  }

  const isStillPortrait =
    typeof window !== 'undefined' && window.innerHeight > window.innerWidth;

  let fallbackMessage: string | null = null;
  if (!orientationLocked && isStillPortrait) {
    fallbackMessage = fullscreenGranted
      ? 'Fullscreen enabled — now rotate your phone horizontally into landscape mode.'
      : 'Your mobile browser restricts automatic lock — rotate your phone sideways for the full landscape view.';
  } else if (!fullscreenGranted && !isStillPortrait) {
    fallbackMessage = 'Landscape detected. Tap Continue if your browser restricts fullscreen mode.';
  }

  return { fullscreenGranted, orientationLocked, fallbackMessage };
}

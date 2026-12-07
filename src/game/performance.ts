/**
 * Pure, deterministic Adaptive Performance Governor for SECTOR 4: BLACKOUT.
 * Smoothly tracks real frame duration (EMA) and scales GPU quality tiers
 * (pixel ratio, post-processing bloom, shadow update rate) so players maintain
 * fluid gameplay without sustained frame drops or input lag.
 */

export type QualityTier = 'high' | 'balanced' | 'performance';

export interface QualityPreset {
  tier: QualityTier;
  maxPixelRatio: number;
  enablePostProcessing: boolean;
  enableBloom: boolean;
  shadowUpdateIntervalSec: number;
  ashStepIntervalSec: number;
}

export const QUALITY_PRESETS: Record<QualityTier, QualityPreset> = {
  high: {
    tier: 'high',
    maxPixelRatio: 1.5,
    enablePostProcessing: true,
    enableBloom: true,
    shadowUpdateIntervalSec: 0.05, // 20Hz dynamic shadow map refresh
    ashStepIntervalSec: 0.033, // 30Hz aerodynamic ash step
  },
  balanced: {
    tier: 'balanced',
    maxPixelRatio: 1.15,
    enablePostProcessing: true,
    enableBloom: false, // Skips 10 fullscreen mip/Gaussian blur passes while keeping filmic grade
    shadowUpdateIntervalSec: 0.066, // 15Hz shadow map refresh
    ashStepIntervalSec: 0.04, // 25Hz ash step
  },
  performance: {
    tier: 'performance',
    maxPixelRatio: 1.0,
    enablePostProcessing: false, // Direct ACESFilmic WebGL pass (fastest possible frame time)
    enableBloom: false,
    shadowUpdateIntervalSec: 0.1, // 10Hz shadow map refresh
    ashStepIntervalSec: 0.05, // 20Hz ash step
  },
};

export interface PerformanceGovernorState {
  tier: QualityTier;
  smoothedFrameMs: number;
  slowAccumSec: number;
  fastAccumSec: number;
  cooldownSec: number;
}

export function createPerformanceGovernor(initialTier: QualityTier = 'high'): PerformanceGovernorState {
  return {
    tier: initialTier,
    smoothedFrameMs: 16.6,
    slowAccumSec: 0,
    fastAccumSec: 0,
    cooldownSec: 2.0, // Let initial shader/GLB hydration settle before adjusting
  };
}

/**
 * Steps the governor with the latest raw frame delta in seconds.
 * Returns { changed: true, preset } whenever a quality tier transition occurs.
 */
export function stepPerformanceGovernor(
  state: PerformanceGovernorState,
  rawDtSec: number,
): { changed: boolean; preset: QualityPreset } {
  const clampedSec = Math.min(Math.max(rawDtSec, 0.004), 0.12);
  const frameMs = clampedSec * 1000;

  // Exponential moving average reacts smoothly within ~0.5s without jittering on 1-frame spikes
  state.smoothedFrameMs = state.smoothedFrameMs * 0.9 + frameMs * 0.1;

  if (state.cooldownSec > 0) {
    state.cooldownSec = Math.max(0, state.cooldownSec - clampedSec);
    return { changed: false, preset: QUALITY_PRESETS[state.tier] };
  }

  // Sustained slow frames (> 25ms => < 40 FPS) step quality down to restore 60 FPS immediately
  if (state.smoothedFrameMs > 25.0) {
    state.slowAccumSec += clampedSec;
    state.fastAccumSec = 0;
    if (state.slowAccumSec >= 1.25) {
      state.slowAccumSec = 0;
      if (state.tier === 'high') {
        state.tier = 'balanced';
        state.cooldownSec = 2.0;
        return { changed: true, preset: QUALITY_PRESETS[state.tier] };
      }
      if (state.tier === 'balanced') {
        state.tier = 'performance';
        state.cooldownSec = 2.5;
        return { changed: true, preset: QUALITY_PRESETS[state.tier] };
      }
    }
  } else if (state.smoothedFrameMs < 13.5) {
    // Sustained headroom (< 13.5ms => > 74 FPS) gently upgrades quality back up
    state.fastAccumSec += clampedSec;
    state.slowAccumSec = 0;
    if (state.fastAccumSec >= 3.5) {
      state.fastAccumSec = 0;
      if (state.tier === 'performance') {
        state.tier = 'balanced';
        state.cooldownSec = 3.0;
        return { changed: true, preset: QUALITY_PRESETS[state.tier] };
      }
      if (state.tier === 'balanced') {
        state.tier = 'high';
        state.cooldownSec = 3.5;
        return { changed: true, preset: QUALITY_PRESETS[state.tier] };
      }
    }
  } else {
    state.slowAccumSec = Math.max(0, state.slowAccumSec - clampedSec * 0.5);
    state.fastAccumSec = Math.max(0, state.fastAccumSec - clampedSec * 0.5);
  }

  return { changed: false, preset: QUALITY_PRESETS[state.tier] };
}

/**
 * Pure helper: quantizes directional shadow camera center to texel-aligned world increments
 * so shadows track the player across the expanded 620m map without shimmering.
 */
export function quantizeShadowFocus(
  x: number,
  z: number,
  shadowFrustumWidth: number,
  shadowMapSize: number,
): { x: number; z: number } {
  const texelWorld = shadowFrustumWidth / Math.max(1, shadowMapSize);
  const step = Math.max(0.25, texelWorld * 4);
  return {
    x: Math.round(x / step) * step,
    z: Math.round(z / step) * step,
  };
}

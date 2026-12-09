import React from 'react';
import type { GasMaskState } from '../game/types';

interface GasMaskOverlayProps {
  gasMask: GasMaskState;
  reducedFlash: boolean;
}

export const GasMaskOverlay: React.FC<GasMaskOverlayProps> = ({ gasMask, reducedFlash }) => {
  if (!gasMask.equipped) return null;

  const lowFilter = gasMask.filterPct < 20;
  const depleted = gasMask.filterPct <= 0.1;
  const fogOpacity = Math.min(0.42, gasMask.condensation * 0.38 + (depleted ? 0.12 : 0));

  return (
    <div
      data-testid="gas-mask-overlay"
      className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden"
      aria-hidden="true"
    >
      {/* Soviet GP-5 dark rubber hood & dual-eye frame vignette (zero backdrop-filter for WebGL FPS) */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 68% 66% at 50% 50%, rgba(16,24,20,0.03) 56%, rgba(8,12,10,0.62) 82%, rgba(4,6,5,0.95) 100%)',
        }}
      />

      {/* Subtle green-tinted glass lens condensation / rain-ash haze */}
      <div
        className="absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: fogOpacity,
          background:
            'radial-gradient(circle at 50% 50%, rgba(154,196,178,0.06) 35%, rgba(132,174,158,0.45) 86%, rgba(92,130,116,0.68) 100%)',
        }}
      />

      {/* Low filter rim alert */}
      {lowFilter && (
        <div
          className={`absolute inset-0 ${!reducedFlash ? 'animate-pulse' : ''}`}
          style={{
            boxShadow: depleted
              ? 'inset 0 0 110px rgba(239, 68, 68, 0.42)'
              : 'inset 0 0 90px rgba(212, 155, 42, 0.30)',
          }}
        />
      )}

      {/* GP-5 Dual-Ring Goggle Frame & Progressive Visor Glass Cracks */}
      <svg
        viewBox="0 0 1000 560"
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full"
      >
        {/* Subtle inner metallic bezel edge */}
        <ellipse
          cx="500"
          cy="280"
          rx="476"
          ry="262"
          fill="none"
          stroke="#1d2621"
          strokeWidth="22"
          strokeOpacity="0.72"
        />
        <ellipse
          cx="500"
          cy="280"
          rx="462"
          ry="248"
          fill="none"
          stroke="#6b8274"
          strokeWidth="1.5"
          strokeOpacity="0.28"
        />

        {/* Lower rubber nose-bridge silhouette */}
        <path
          d="M 435 560 Q 500 486 565 560 Z"
          fill="#060807"
          fillOpacity="0.88"
        />

        {/* Crack Tier 1: upper-right fracture */}
        {gasMask.crackLevel >= 1 && (
          <g stroke="rgba(225,240,235,0.58)" strokeWidth="1.4" fill="none">
            <path d="M 885 74 L 820 128 L 774 146 L 732 184" />
            <path d="M 820 128 L 838 182 L 808 214" />
            <path d="M 774 146 L 748 112" />
          </g>
        )}

        {/* Crack Tier 2: lower-left impact spiderweb */}
        {gasMask.crackLevel >= 2 && (
          <g stroke="rgba(232,245,240,0.65)" strokeWidth="1.6" fill="none">
            <path d="M 118 462 L 194 398 L 246 372 L 292 332" />
            <path d="M 194 398 L 166 330 L 214 294" />
            <path d="M 194 398 L 258 432 L 308 424" />
            <circle cx="194" cy="398" r="10" strokeOpacity="0.45" />
          </g>
        )}

        {/* Crack Tier 3: severe upper-left & center-edge shatter */}
        {gasMask.crackLevel >= 3 && (
          <g stroke="rgba(245,250,248,0.78)" strokeWidth="1.8" fill="none">
            <path d="M 142 64 L 222 138 L 286 168 L 348 214" />
            <path d="M 222 138 L 188 210 L 242 252" />
            <path d="M 286 168 L 324 122" />
            <path d="M 845 436 L 764 384 L 714 352" />
          </g>
        )}
      </svg>
    </div>
  );
};

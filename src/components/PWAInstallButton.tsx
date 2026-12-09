import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center justify-center gap-1.5 rounded border border-emerald-500/50 bg-emerald-950/75 text-emerald-200 hover:bg-emerald-900/80 transition cursor-pointer font-mono uppercase tracking-wider ${
          compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-2 text-xs'
        }`}
        title="Install SECTOR 4 to Home Screen for true fullscreen landscape offline play"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-1.5 rounded border border-amber-500/45 bg-amber-950/60 text-amber-200 hover:bg-amber-900/70 transition cursor-pointer font-mono uppercase tracking-wider ${
            compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-2 text-xs'
          }`}
        >
          <Smartphone className="w-3.5 h-3.5 shrink-0" />
          <span>Install on iOS</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
            <div className="w-full max-w-sm rounded-lg border border-zinc-700 bg-[#121516] p-5 text-zinc-100 shadow-2xl">
              <div className="flex items-center justify-between gap-2 border-b border-zinc-800 pb-3">
                <h3 className="font-mono text-sm font-semibold uppercase tracking-wider text-amber-300">
                  Install SECTOR 4 (iOS)
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1 text-zinc-400 hover:text-zinc-100 cursor-pointer"
                  aria-label="Close iOS install instructions"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-xs text-zinc-300 leading-relaxed list-decimal list-inside">
                <li>
                  Tap the <strong className="text-zinc-100">Share</strong> button in the Safari toolbar.
                </li>
                <li>
                  Scroll down and tap <strong className="text-zinc-100">Add to Home Screen</strong>.
                </li>
                <li>
                  Launch <strong className="text-amber-300">SECTOR 4</strong> from your home screen in fullscreen landscape without browser bars.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full rounded border border-zinc-700 bg-zinc-800 py-2 font-mono text-xs uppercase tracking-wider text-zinc-200 hover:bg-zinc-700 cursor-pointer"
              >
                Got It
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

import React, { useState } from 'react';
import { CheckCircle2, Coins, Shield, Wrench, X } from 'lucide-react';
import type { CareerUpgradeId } from '../game/types';
import { CAREER_UPGRADES, CAREER_UPGRADE_LIST } from '../game/peerHorrorSystems';

interface Props {
  open: boolean;
  credits: number;
  unlockedUpgrades: CareerUpgradeId[];
  onPurchase: (upgradeId: CareerUpgradeId) => { ok: boolean; message: string };
  onClose: () => void;
}

export const CareerArmoryModal: React.FC<Props> = ({
  open,
  credits,
  unlockedUpgrades,
  onPurchase,
  onClose,
}) => {
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!open) return null;

  const handleBuy = (id: CareerUpgradeId) => {
    const res = onPurchase(id);
    setFeedback(res.message);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(6, 9, 10, 0.88)' }}
    >
      <div
        data-testid="career-armory-modal"
        className="w-full max-w-3xl border border-[#3a4236] bg-[#101311] text-[#ecebe2] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-[#293026] px-5 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <Wrench className="h-4 w-4 shrink-0 text-[#f59e0b]" />
            <div className="min-w-0">
              <h2 className="font-mono text-sm font-bold tracking-wider uppercase">
                Sector 4 Operator Rig &amp; Field Armory
              </h2>
              <p className="font-mono text-[11px] text-[#9aa396]">
                Spend Extraction Credits earned from evacuations, Contraband Cores, and Side Contracts
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div className="flex items-center gap-1.5 whitespace-nowrap border border-[#6e521b] bg-[#1f180a] px-3 py-1 font-mono text-xs font-bold text-[#fcd34d] tabular-nums">
              <Coins className="h-3.5 w-3.5 shrink-0" />
              <span>{credits} CR</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="border border-[#384035] bg-[#191e1a] p-1.5 text-[#cfd6ca] hover:border-[#f59e0b] hover:text-white"
              aria-label="Close Armory"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Grid of 6 Permanent Upgrades */}
        <div className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-2">
          {CAREER_UPGRADE_LIST.map((id) => {
            const spec = CAREER_UPGRADES[id];
            const owned = unlockedUpgrades.includes(id);
            const canAfford = credits >= spec.costCredits;
            return (
              <div
                key={id}
                className={`flex flex-col justify-between border p-3.5 font-mono ${
                  owned
                    ? 'border-[#2f6647] bg-[#0f1d15]'
                    : 'border-[#2d332b] bg-[#141815]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#f3f2ea]">{spec.name}</span>
                    <span
                      className={`px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                        spec.category === 'rig'
                          ? 'bg-[#2a2112] text-[#fbbf24]'
                          : 'bg-[#12242d] text-[#7dd3fc]'
                      }`}
                    >
                      {spec.category === 'rig' ? `${spec.operatorClass} RIG` : 'FIELD ISSUE'}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-[#adb5a8]">{spec.description}</p>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-[#242a22] pt-2.5">
                  <span className="text-xs font-bold text-[#fcd34d] tabular-nums">{spec.costCredits} CR</span>
                  {owned ? (
                    <span className="flex items-center gap-1 text-[11px] font-bold text-[#4ade80]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      ISSUED
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => handleBuy(id)}
                      className="flex items-center gap-1 border border-[#b45309] bg-[#2a1b08] px-3 py-1 text-[11px] font-bold text-[#fde68a] hover:bg-[#3f280b] disabled:cursor-not-allowed disabled:border-[#313630] disabled:bg-[#191c19] disabled:text-[#6f776c]"
                    >
                      <Shield className="h-3 w-3" />
                      {canAfford ? 'UNLOCK' : 'LOCKED'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {feedback && (
          <div className="border-t border-[#293026] bg-[#0c0f0d] px-5 py-2.5 font-mono text-xs text-[#fcd34d]">
            {feedback}
          </div>
        )}
      </div>
    </div>
  );
};

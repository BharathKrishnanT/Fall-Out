import React, { useEffect, useState } from 'react';
import { Check, ChevronDown, ChevronUp, ClipboardList } from 'lucide-react';
import type { ModeChecklist } from '../game/missionChecklist';

interface MissionChecklistPanelProps {
  checklist: ModeChecklist;
  variant: 'hud' | 'preview';
  defaultExpanded?: boolean;
  compact?: boolean;
  onOpenCrafting?: () => void;
}

export const MissionChecklistPanel: React.FC<MissionChecklistPanelProps> = ({
  checklist,
  variant,
  defaultExpanded = true,
  compact = false,
  onOpenCrafting,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);
  useEffect(() => {
    setExpanded(defaultExpanded);
  }, [defaultExpanded]);
  const isHud = variant === 'hud';

  return (
    <aside
      aria-label={`Mission Checklist for ${checklist.escapeTitle}`}
      data-testid="mission-checklist"
      data-checklist-mode={checklist.escapeMode}
      data-checklist-play-mode={checklist.playMode}
      className="bg-[#0e1112]/94 border border-white/10 rounded-sm text-[#e6e8e4] pointer-events-auto"
    >
      {/* Header row */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-white/10">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#f2f4ef]">
            <ClipboardList className="w-3.5 h-3.5 text-[#d49b2a] shrink-0" aria-hidden="true" />
            <span className="truncate">
              {isHud ? 'Mission Checklist' : `How to Complete · ${checklist.escapeTitle}`}
            </span>
          </div>
          <div className="text-[10px] text-[#9aa19c] mt-0.5 truncate">
            {isHud ? `${checklist.escapeTitle} · ${checklist.zoneName}` : `${checklist.vehicleName} · ${checklist.zoneName}`}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="font-mono-tech tabular-nums text-[11px] font-semibold text-[#d49b2a]">
            {checklist.completedSteps}/{checklist.totalSteps}
          </span>
          {isHud && (
            <button
              type="button"
              tabIndex={-1}
              aria-expanded={expanded}
              aria-label={expanded ? 'Collapse Mission Checklist' : 'Expand Mission Checklist'}
              onClick={(e) => {
                e.currentTarget.blur();
                setExpanded((v) => !v);
              }}
              className="w-6 h-6 flex items-center justify-center text-[#b4bab5] hover:text-white hover:bg-white/8 rounded-sm transition-colors cursor-pointer"
            >
              {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      </div>

      {/* Next action guidance line (always visible, compact on mobile) */}
      <div className="px-3 py-1.5 bg-[#14191b]/90 border-b border-white/8">
        <div className="text-[10px] font-medium text-[#98a09a]">
          {isHud ? 'Next Objective' : 'Extraction Goal'}
        </div>
        <p
          className={`text-[11px] leading-snug text-[#f0d08a] mt-0.5 ${compact && !expanded ? 'line-clamp-1' : ''}`}
          data-testid="checklist-next-action"
        >
          {checklist.nextAction}
        </p>
      </div>

      {/* Full checklist body — auto-condenses finished sections in HUD mode and uses a subtle dark scrollbar */}
      {(expanded || !isHud) && (
        <div
          className={`px-3 py-2 space-y-2.5 ${
            isHud
              ? compact
                ? 'max-h-[115px] overflow-y-auto [scrollbar-width:thin] [scrollbar-color:rgba(212,155,42,0.38)_transparent]'
                : 'max-h-[calc(100vh-405px)] min-h-[100px] overflow-y-auto [scrollbar-width:thin] [scrollbar-color:rgba(212,155,42,0.38)_transparent]'
              : ''
          }`}
        >
          {checklist.sections.map((section) => {
            // In live HUD, condense fully completed sections (e.g., 3/3 Power Breakers) to 1 clean green checked line
            if (isHud && section.completed) {
              return (
                <section
                  key={section.id}
                  className="flex items-center justify-between gap-2 py-0.5 text-[11px]"
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span
                      aria-hidden="true"
                      className="w-3.5 h-3.5 shrink-0 flex items-center justify-center rounded-[2px] border bg-[#20422e] border-[#52d68a] text-[#7cf0aa]"
                    >
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </span>
                    <span className="line-through text-[#8a948e] truncate">
                      {section.stepNumber}. {section.title}
                    </span>
                  </span>
                  <span className="font-mono-tech tabular-nums font-semibold text-[#52d68a] shrink-0">
                    {section.progressText}
                  </span>
                </section>
              );
            }

            return (
              <section key={section.id} className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-[#dce0dc]">
                    {section.stepNumber}. {section.title}
                  </span>
                  <span
                    className={`font-mono-tech tabular-nums font-semibold ${
                      section.completed ? 'text-[#52d68a]' : 'text-[#9ea5a0]'
                    }`}
                  >
                    {section.progressText}
                  </span>
                </div>

                <ul className="space-y-1">
                  {section.items.map((item) => {
                    const isDone = item.status === 'done';
                    const isReady = item.status === 'ready';
                    const clickableCraft = Boolean(isHud && item.canCraftNow && onOpenCrafting);

                    const rowContent = (
                      <>
                        <span
                          aria-hidden="true"
                          className={`mt-0.5 w-3.5 h-3.5 shrink-0 flex items-center justify-center rounded-[2px] border ${
                            isDone
                              ? 'bg-[#20422e] border-[#52d68a] text-[#7cf0aa]'
                              : isReady
                                ? 'bg-[#2e230d] border-[#d49b2a] text-[#f2d085]'
                                : 'border-white/25 bg-black/30'
                          }`}
                        >
                          {isDone && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                        </span>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <span
                              className={`text-[11px] leading-tight truncate ${
                                isDone
                                  ? 'line-through text-[#7e8781]'
                                  : isReady
                                    ? 'font-semibold text-[#f5f7f3]'
                                    : 'text-[#d2d7d3]'
                              }`}
                            >
                              {item.label}
                            </span>
                            <span
                              className={`font-mono-tech tabular-nums text-[10px] shrink-0 ${
                                isDone
                                  ? 'text-[#52d68a]'
                                  : isReady
                                    ? 'text-[#e8b443] font-semibold'
                                    : 'text-[#89908b]'
                              }`}
                            >
                              {item.statusText}
                            </span>
                          </div>
                          {!isDone && (
                            <div className="text-[10px] leading-snug text-[#8f9792] font-mono-tech tabular-nums mt-0.5">
                              {item.detail}
                            </div>
                          )}
                        </div>
                      </>
                    );

                    if (clickableCraft) {
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            tabIndex={-1}
                            onClick={(e) => {
                              e.currentTarget.blur();
                              onOpenCrafting?.();
                            }}
                            className="w-full text-left flex items-start gap-2 px-1.5 py-1 -mx-1.5 rounded-sm bg-[#231d10]/70 hover:bg-[#2f2614] transition-colors cursor-pointer"
                          >
                            {rowContent}
                          </button>
                        </li>
                      );
                    }

                    return (
                      <li key={item.id} className="flex items-start gap-2">
                        {rowContent}
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}

          {/* Mode-specific tactical footnote */}
          <div className="pt-1.5 border-t border-white/10 text-[10px] text-[#98a09a]">
            <p className="leading-snug text-[#a9b0ab]" data-testid="checklist-mode-tip">
              {checklist.playModeTip}
            </p>
          </div>
        </div>
      )}
    </aside>
  );
};

import React from 'react';
import { Check, Hammer, HeartPulse, Wrench, X } from 'lucide-react';
import type { CraftedItemId, GameHudSnapshot, ResourceId, ToolId } from '../game/types';
import { ESCAPE_MODE_INFO, RESOURCE_META, canCraftRecipe, getRecipesForMode } from '../game/rules';

interface CraftingModalProps {
  hud: GameHudSnapshot;
  onCraft: (id: CraftedItemId) => void;
  onClose: () => void;
}

export const CraftingModal: React.FC<CraftingModalProps> = ({ hud, onCraft, onClose }) => {
  const recipes = getRecipesForMode(hud.escapeMode);
  const vehicleRecipes = recipes.filter((r) => r.category === 'escape');
  const toolRecipes = recipes.filter((r) => r.category === 'tool');
  const medRecipes = recipes.filter((r) => r.category === 'medical');
  const routeInfo = ESCAPE_MODE_INFO[hud.escapeMode];
  const allResources = Object.keys(RESOURCE_META) as ResourceId[];

  return (
    <div className="fixed inset-0 z-30 bg-[#07090a]/85 flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-label="Sector 4 Crafting Workshop"
        data-testid="crafting-workshop-modal"
        className="w-full max-w-4xl max-h-[88vh] bg-[#111415] border border-white/15 rounded-sm flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-wide text-[#f2f4ef]">
              Sector 4 Crafting Workshop
            </h2>
            <p className="text-xs text-[#9ea5a0] mt-0.5">
              Active Route: {routeInfo.vehicleName} ({routeInfo.zoneName}) · Installed {hud.installedParts.length}/3
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Crafting Workshop"
            className="w-9 h-9 flex items-center justify-center bg-[#1b2022] hover:bg-[#272e31] border border-white/10 text-[#e6e8e4] rounded-sm cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Grid: Left Inventory, Right Blueprints */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-white/10">
          {/* Inventory Column */}
          <div className="md:col-span-4 p-5 space-y-4">
            <div className="text-xs font-semibold text-[#c79735]">Salvaged Materials</div>
            <div className="space-y-1.5">
              {allResources.map((resId) => {
                const count = hud.inventory[resId] ?? 0;
                const meta = RESOURCE_META[resId];
                return (
                  <div
                    key={resId}
                    className="flex items-center justify-between py-1.5 border-b border-white/5 text-xs"
                  >
                    <span className={count > 0 ? 'text-[#e6e8e4]' : 'text-[#6c736e]'}>{meta.name}</span>
                    <span
                      className={`font-mono-tech font-semibold ${
                        count > 0 ? 'text-[#d49b2a]' : 'text-[#5b615d]'
                      }`}
                    >
                      {count}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="pt-2 text-[11px] leading-relaxed text-[#959c97]">
              Breach chained supply boxes and armored vault safes across Sector 4 for vehicle spares, First-Aid kits,
              and Anti-Rad injectors, then bring components back to this Crafting Workshop to assemble extraction parts.
            </div>
          </div>

          {/* Blueprints Column */}
          <div className="md:col-span-8 p-5 space-y-6">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#3ec2e0] mb-3">
                <Hammer className="w-4 h-4" />
                <span>{routeInfo.title} Required Assemblies</span>
              </div>

              <div className="space-y-3">
                {vehicleRecipes.map((recipe) => {
                  const isInstalled = hud.installedParts.includes(recipe.id);
                  const isCrafted = hud.craftedParts.includes(recipe.id);
                  const craftable = !isInstalled && !isCrafted && canCraftRecipe(recipe, hud.inventory);

                  return (
                    <div
                      key={recipe.id}
                      className="p-3.5 bg-[#161a1b] border border-white/10 rounded-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="text-sm font-semibold text-[#f2f4ef]">{recipe.name}</div>
                        <p className="text-xs text-[#9ea5a0]">{recipe.description}</p>
                        <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1 text-[11px] font-mono-tech">
                          {Object.entries(recipe.ingredients).map(([k, needed]) => {
                            const have = hud.inventory[k as ResourceId] ?? 0;
                            const ok = have >= (needed ?? 0);
                            return (
                              <span key={k} className={ok ? 'text-[#52d68a]' : 'text-[#d68c72]'}>
                                {RESOURCE_META[k as ResourceId].short}: {have}/{needed}
                              </span>
                            );
                          })}
                        </div>
                      </div>

                      <div className="shrink-0">
                        {isInstalled ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#52d68a]">
                            <Check className="w-4 h-4" /> Installed
                          </span>
                        ) : isCrafted ? (
                          <span className="text-xs font-semibold text-[#d49b2a]">Ready to Install</span>
                        ) : (
                          <button
                            type="button"
                            disabled={!craftable}
                            onClick={() => onCraft(recipe.id)}
                            className={`px-4 py-2 text-xs font-bold rounded-sm transition-colors whitespace-nowrap ${
                              craftable
                                ? 'bg-[#d49b2a] hover:bg-[#e5aa36] text-[#0b0d0e] cursor-pointer'
                                : 'bg-[#222729] text-[#6d7470] cursor-not-allowed'
                            }`}
                          >
                            Craft Assembly
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#d49b2a] mb-3">
                <Wrench className="w-4 h-4" />
                <span>Breaching Tools (Locked Boxes &amp; Armored Safes)</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {toolRecipes.map((recipe) => {
                  const owned = Boolean(hud.tools[recipe.id as ToolId]);
                  const craftable = !owned && canCraftRecipe(recipe, hud.inventory);
                  return (
                    <div
                      key={recipe.id}
                      className="p-3.5 bg-[#161a1b] border border-white/10 rounded-sm flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="text-sm font-semibold text-[#f2f4ef]">{recipe.name}</div>
                        <p className="text-xs text-[#9ea5a0]">{recipe.description}</p>
                        <div className="flex flex-wrap gap-x-3 pt-1 text-[11px] font-mono-tech">
                          {Object.entries(recipe.ingredients).map(([k, needed]) => {
                            const have = hud.inventory[k as ResourceId] ?? 0;
                            const ok = have >= (needed ?? 0);
                            return (
                              <span key={k} className={ok ? 'text-[#52d68a]' : 'text-[#d68c72]'}>
                                {RESOURCE_META[k as ResourceId].short}: {have}/{needed}
                              </span>
                            );
                          })}
                        </div>
                      </div>

                      {owned ? (
                        <span className="inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-[#52d68a] bg-[#14241c] border border-[#52d68a]/30 rounded-sm">
                          <Check className="w-4 h-4" /> Tool Equipped
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!craftable}
                          onClick={() => onCraft(recipe.id)}
                          className={`w-full py-2 text-xs font-bold rounded-sm transition-colors ${
                            craftable
                              ? 'bg-[#d49b2a] hover:bg-[#e5aa36] text-[#0b0d0e] cursor-pointer'
                              : 'bg-[#222729] text-[#6d7470] cursor-not-allowed'
                          }`}
                        >
                          Craft Breaching Tool
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#52d68a] mb-3">
                <HeartPulse className="w-4 h-4" />
                <span>Medical &amp; Anti-Radiation Supplies</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {medRecipes.map((recipe) => {
                  const craftable = canCraftRecipe(recipe, hud.inventory);
                  return (
                    <div
                      key={recipe.id}
                      className="p-3.5 bg-[#161a1b] border border-white/10 rounded-sm flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="text-sm font-semibold text-[#f2f4ef]">{recipe.name}</div>
                        <p className="text-xs text-[#9ea5a0]">{recipe.description}</p>
                        <div className="flex flex-wrap gap-x-3 pt-1 text-[11px] font-mono-tech">
                          {Object.entries(recipe.ingredients).map(([k, needed]) => {
                            const have = hud.inventory[k as ResourceId] ?? 0;
                            const ok = have >= (needed ?? 0);
                            return (
                              <span key={k} className={ok ? 'text-[#52d68a]' : 'text-[#d68c72]'}>
                                {RESOURCE_META[k as ResourceId].short}: {have}/{needed}
                              </span>
                            );
                          })}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={!craftable}
                        onClick={() => onCraft(recipe.id)}
                        className={`w-full py-2 text-xs font-bold rounded-sm transition-colors ${
                          craftable
                            ? 'bg-[#46c97d] hover:bg-[#58db8f] text-[#0b0d0e] cursor-pointer'
                            : 'bg-[#222729] text-[#6d7470] cursor-not-allowed'
                        }`}
                      >
                        Craft Medical Supply
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

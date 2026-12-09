import type { FirearmId, WeaponSlotHud, WeaponsHudState } from './types';

export interface FirearmSpec {
  id: FirearmId;
  name: string;
  shortLabel: string;
  caliber: string;
  magSize: number;
  damage: number;
  critMultiplier: number;
  rangeMeters: number;
  fireIntervalSec: number;
  reloadDurationSec: number;
  noiseDb: number;
  staggerSec: number;
  falloffStartMeters: number;
  spreadRad: number;
  pellets: number;
  recoilPitch: number;
}

export const FIREARM_SPECS: Record<FirearmId, FirearmSpec> = {
  makarov_pm: {
    id: 'makarov_pm',
    name: 'Makarov PM',
    shortLabel: 'PM 9mm',
    caliber: '9×18mm',
    magSize: 8,
    damage: 42,
    critMultiplier: 1.5,
    rangeMeters: 44,
    fireIntervalSec: 0.28,
    reloadDurationSec: 1.45,
    noiseDb: 90,
    staggerSec: 0.25,
    falloffStartMeters: 22,
    spreadRad: 0.012,
    pellets: 1,
    recoilPitch: 0.032,
  },
  toz34_shotgun: {
    id: 'toz34_shotgun',
    name: 'TOZ-34 Double-Barrel',
    shortLabel: 'TOZ-34',
    caliber: '12 GA',
    magSize: 2,
    damage: 118,
    critMultiplier: 1.35,
    rangeMeters: 26,
    fireIntervalSec: 0.52,
    reloadDurationSec: 1.75,
    noiseDb: 98,
    staggerSec: 0.65,
    falloffStartMeters: 11,
    spreadRad: 0.048,
    pellets: 5,
    recoilPitch: 0.072,
  },
  aks74u_carbine: {
    id: 'aks74u_carbine',
    name: 'AKS-74U Krinkov',
    shortLabel: 'AKS-74U',
    caliber: '5.45mm',
    magSize: 20,
    damage: 36,
    critMultiplier: 1.5,
    rangeMeters: 62,
    fireIntervalSec: 0.14,
    reloadDurationSec: 1.95,
    noiseDb: 96,
    staggerSec: 0.2,
    falloffStartMeters: 30,
    spreadRad: 0.018,
    pellets: 1,
    recoilPitch: 0.024,
  },
};

export const FIREARM_ORDER: FirearmId[] = ['makarov_pm', 'toz34_shotgun', 'aks74u_carbine'];

export const MUTANT_MAX_HP: Record<'crawler' | 'spike_wraith' | 'jaw_fiend' | 'flayed_goliath', number> = {
  crawler: 110,
  spike_wraith: 150,
  jaw_fiend: 165,
  flayed_goliath: 240,
};

export const SLEEPER_NEST_MAX_HP = 60;
export const CREDITS_PER_MUTANT_KILL = 45;

export interface LockerWeaponStash {
  lockerId: string;
  weaponId: FirearmId;
  magAmmo: number;
  reserveAmmo: number;
  looted: boolean;
  label: string;
}

/**
 * Deterministic Soviet armory stashes tucked inside Sector 4 steel lockers.
 * Every locker yields a real firearm or scarce spare ammunition the first time
 * it is opened, then functions as a hiding locker afterward.
 */
export function createInitialLockerWeaponStashes(): LockerWeaponStash[] {
  return [
    {
      lockerId: 'locker_checkpoint',
      weaponId: 'makarov_pm',
      magAmmo: 8,
      reserveAmmo: 8,
      looted: false,
      label: 'Makarov PM (9×18mm) + 1 Spare Mag',
    },
    {
      lockerId: 'locker_workshop',
      weaponId: 'toz34_shotgun',
      magAmmo: 2,
      reserveAmmo: 4,
      looted: false,
      label: 'TOZ-34 12ga Shotgun + 4 Buckshot Shells',
    },
    {
      lockerId: 'locker_turbine',
      weaponId: 'aks74u_carbine',
      magAmmo: 20,
      reserveAmmo: 15,
      looted: false,
      label: 'AKS-74U Carbine (5.45mm) + 15 Reserve Rounds',
    },
    {
      lockerId: 'locker_relay',
      weaponId: 'makarov_pm',
      magAmmo: 8,
      reserveAmmo: 12,
      looted: false,
      label: 'Makarov PM & 9×18mm Ammo Pouch',
    },
    {
      lockerId: 'locker_motorpool',
      weaponId: 'toz34_shotgun',
      magAmmo: 2,
      reserveAmmo: 6,
      looted: false,
      label: 'TOZ-34 12ga & Guard Buckshot Box',
    },
  ];
}

export interface PlayerArsenalState {
  equippedId: FirearmId | null;
  slots: Partial<Record<FirearmId, { magAmmo: number; reserveAmmo: number }>>;
  reloading: boolean;
  reloadElapsedSec: number;
  fireCooldownSec: number;
  mutantsKilled: number;
  hitMarkerKind: 'none' | 'hit' | 'crit' | 'kill';
  hitMarkerTimerSec: number;
  lastTargetName: string | null;
  lastTargetHpPct: number | null;
}

export function createInitialArsenalState(): PlayerArsenalState {
  return {
    equippedId: null,
    slots: {},
    reloading: false,
    reloadElapsedSec: 0,
    fireCooldownSec: 0,
    mutantsKilled: 0,
    hitMarkerKind: 'none',
    hitMarkerTimerSec: 0,
    lastTargetName: null,
    lastTargetHpPct: null,
  };
}

export function pickupLockerStash(
  arsenal: PlayerArsenalState,
  stash: LockerWeaponStash,
): { nextArsenal: PlayerArsenalState; pickedUpNewGun: boolean; totalRoundsAdded: number } {
  const spec = FIREARM_SPECS[stash.weaponId];
  const existing = arsenal.slots[stash.weaponId];
  const totalAdded = stash.magAmmo + stash.reserveAmmo;

  if (existing) {
    const nextSlots = {
      ...arsenal.slots,
      [stash.weaponId]: {
        magAmmo: existing.magAmmo,
        reserveAmmo: existing.reserveAmmo + totalAdded,
      },
    };
    return {
      nextArsenal: {
        ...arsenal,
        slots: nextSlots,
        equippedId: arsenal.equippedId ?? stash.weaponId,
      },
      pickedUpNewGun: false,
      totalRoundsAdded: totalAdded,
    };
  }

  const nextSlots = {
    ...arsenal.slots,
    [stash.weaponId]: {
      magAmmo: Math.min(spec.magSize, stash.magAmmo),
      reserveAmmo: stash.reserveAmmo,
    },
  };

  return {
    nextArsenal: {
      ...arsenal,
      slots: nextSlots,
      equippedId: stash.weaponId,
      reloading: false,
      reloadElapsedSec: 0,
    },
    pickedUpNewGun: true,
    totalRoundsAdded: totalAdded,
  };
}

export function equipFirearm(
  arsenal: PlayerArsenalState,
  weaponId: FirearmId | null,
): PlayerArsenalState {
  if (weaponId !== null && !arsenal.slots[weaponId]) return arsenal;
  if (arsenal.equippedId === weaponId) return arsenal;
  return {
    ...arsenal,
    equippedId: weaponId,
    reloading: false,
    reloadElapsedSec: 0,
  };
}

export function cycleEquippedFirearm(arsenal: PlayerArsenalState, delta = 1): PlayerArsenalState {
  const owned = FIREARM_ORDER.filter((id) => Boolean(arsenal.slots[id]));
  if (owned.length === 0) return arsenal;
  if (!arsenal.equippedId) return equipFirearm(arsenal, owned[0]);
  const idx = owned.indexOf(arsenal.equippedId);
  const nextIdx = (idx + delta + owned.length) % owned.length;
  return equipFirearm(arsenal, owned[nextIdx]);
}

export function canFireEquipped(arsenal: PlayerArsenalState): {
  ok: boolean;
  reason?: 'no_weapon' | 'reloading' | 'cooldown' | 'empty';
} {
  if (!arsenal.equippedId) return { ok: false, reason: 'no_weapon' };
  const slot = arsenal.slots[arsenal.equippedId];
  if (!slot) return { ok: false, reason: 'no_weapon' };
  if (arsenal.reloading) return { ok: false, reason: 'reloading' };
  if (arsenal.fireCooldownSec > 0.001) return { ok: false, reason: 'cooldown' };
  if (slot.magAmmo <= 0) return { ok: false, reason: 'empty' };
  return { ok: true };
}

export function consumeShotAmmo(arsenal: PlayerArsenalState): {
  nextArsenal: PlayerArsenalState;
  spec: FirearmSpec | null;
} {
  const check = canFireEquipped(arsenal);
  if (!check.ok || !arsenal.equippedId) {
    return { nextArsenal: arsenal, spec: null };
  }
  const spec = FIREARM_SPECS[arsenal.equippedId];
  const slot = arsenal.slots[arsenal.equippedId]!;
  return {
    spec,
    nextArsenal: {
      ...arsenal,
      fireCooldownSec: spec.fireIntervalSec,
      slots: {
        ...arsenal.slots,
        [arsenal.equippedId]: {
          ...slot,
          magAmmo: Math.max(0, slot.magAmmo - 1),
        },
      },
    },
  };
}

export function startReload(arsenal: PlayerArsenalState): {
  nextArsenal: PlayerArsenalState;
  started: boolean;
} {
  if (!arsenal.equippedId || arsenal.reloading) return { nextArsenal: arsenal, started: false };
  const slot = arsenal.slots[arsenal.equippedId];
  const spec = FIREARM_SPECS[arsenal.equippedId];
  if (!slot || slot.magAmmo >= spec.magSize || slot.reserveAmmo <= 0) {
    return { nextArsenal: arsenal, started: false };
  }
  return {
    started: true,
    nextArsenal: {
      ...arsenal,
      reloading: true,
      reloadElapsedSec: 0,
    },
  };
}

export function stepArsenalTimers(
  arsenal: PlayerArsenalState,
  dt: number,
): { nextArsenal: PlayerArsenalState; reloadCompleted: boolean } {
  const nextCooldown = Math.max(0, arsenal.fireCooldownSec - dt);
  const nextHitTimer = Math.max(0, arsenal.hitMarkerTimerSec - dt);
  const nextHitKind = nextHitTimer > 0 ? arsenal.hitMarkerKind : 'none';

  if (!arsenal.reloading || !arsenal.equippedId) {
    return {
      reloadCompleted: false,
      nextArsenal: {
        ...arsenal,
        fireCooldownSec: nextCooldown,
        hitMarkerTimerSec: nextHitTimer,
        hitMarkerKind: nextHitKind,
      },
    };
  }

  const spec = FIREARM_SPECS[arsenal.equippedId];
  const slot = arsenal.slots[arsenal.equippedId];
  if (!slot) {
    return {
      reloadCompleted: false,
      nextArsenal: {
        ...arsenal,
        reloading: false,
        reloadElapsedSec: 0,
        fireCooldownSec: nextCooldown,
        hitMarkerTimerSec: nextHitTimer,
        hitMarkerKind: nextHitKind,
      },
    };
  }

  const elapsed = arsenal.reloadElapsedSec + dt;
  if (elapsed >= spec.reloadDurationSec) {
    const needed = Math.max(0, spec.magSize - slot.magAmmo);
    const loaded = Math.min(needed, slot.reserveAmmo);
    return {
      reloadCompleted: true,
      nextArsenal: {
        ...arsenal,
        reloading: false,
        reloadElapsedSec: 0,
        fireCooldownSec: nextCooldown,
        hitMarkerTimerSec: nextHitTimer,
        hitMarkerKind: nextHitKind,
        slots: {
          ...arsenal.slots,
          [arsenal.equippedId]: {
            magAmmo: slot.magAmmo + loaded,
            reserveAmmo: slot.reserveAmmo - loaded,
          },
        },
      },
    };
  }

  return {
    reloadCompleted: false,
    nextArsenal: {
      ...arsenal,
      reloadElapsedSec: elapsed,
      fireCooldownSec: nextCooldown,
      hitMarkerTimerSec: nextHitTimer,
      hitMarkerKind: nextHitKind,
    },
  };
}

export function computeShotDamage(
  weaponId: FirearmId,
  distanceMeters: number,
  isCrit: boolean,
): number {
  const spec = FIREARM_SPECS[weaponId];
  if (distanceMeters > spec.rangeMeters) return 0;
  let falloff = 1;
  if (distanceMeters > spec.falloffStartMeters) {
    const span = Math.max(1, spec.rangeMeters - spec.falloffStartMeters);
    const t = Math.min(1, (distanceMeters - spec.falloffStartMeters) / span);
    falloff = Math.max(0.35, 1 - t * 0.65);
  }
  const raw = spec.damage * falloff * (isCrit ? spec.critMultiplier : 1);
  return Math.max(1, Math.round(raw));
}

export function applyMutantDamage(
  currentHp: number,
  damage: number,
): { nextHp: number; killed: boolean } {
  if (currentHp <= 0) return { nextHp: 0, killed: false };
  const nextHp = Math.max(0, currentHp - Math.max(0, damage));
  return {
    nextHp,
    killed: nextHp <= 0,
  };
}

export function buildWeaponsHudSnapshot(
  arsenal: PlayerArsenalState,
  mutantsRemaining: number,
  mutantsTotal: number,
): WeaponsHudState {
  const owned: WeaponSlotHud[] = FIREARM_ORDER.filter((id) => Boolean(arsenal.slots[id])).map((id) => {
    const spec = FIREARM_SPECS[id];
    const slot = arsenal.slots[id]!;
    return {
      id,
      name: spec.name,
      shortLabel: spec.shortLabel,
      caliber: spec.caliber,
      magAmmo: slot.magAmmo,
      magSize: spec.magSize,
      reserveAmmo: slot.reserveAmmo,
    };
  });

  const activeSpec = arsenal.equippedId ? FIREARM_SPECS[arsenal.equippedId] : null;
  const reloadProgress =
    arsenal.reloading && activeSpec
      ? Math.max(0, Math.min(1, arsenal.reloadElapsedSec / activeSpec.reloadDurationSec))
      : 0;

  return {
    equippedId: arsenal.equippedId,
    owned,
    reloading: arsenal.reloading,
    reloadProgress,
    fireCooldownSec: Number(arsenal.fireCooldownSec.toFixed(2)),
    mutantsKilled: arsenal.mutantsKilled,
    mutantsRemaining,
    mutantsTotal,
    hitMarkerKind: arsenal.hitMarkerKind,
    hitMarkerTimerSec: arsenal.hitMarkerTimerSec,
    lastTargetName: arsenal.lastTargetName,
    lastTargetHpPct: arsenal.lastTargetHpPct,
  };
}

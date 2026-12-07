import type { WeatherType } from '../types';

export interface AshObstacleVolume {
  x: number;
  y: number;
  z: number;
  hx: number;
  hy: number;
  hz: number;
}

export interface WakeActor {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
}

export interface AshPhysicsState {
  count: number;
  positions: Float32Array; // length = count * 3
  velocities: Float32Array; // length = count * 3
  drag: Float32Array; // per-particle aerodynamic drag (lighter flakes drift more)
  settledTimer: Float32Array; // > 0 means particle is resting/skidding on ground or roof
  time: number;
}

const nearbyObstaclesScratch: AshObstacleVolume[] = [];

export function createAshPhysicsState(count: number, anchorX = 0, anchorZ = 24): AshPhysicsState {
  const positions = new Float32Array(count * 3);
  const velocities = new Float32Array(count * 3);
  const drag = new Float32Array(count);
  const settledTimer = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    positions[i3] = anchorX + (Math.random() - 0.5) * 68;
    positions[i3 + 1] = 1.0 + Math.random() * 21;
    positions[i3 + 2] = anchorZ + (Math.random() - 0.5) * 68;

    velocities[i3] = (Math.random() - 0.5) * 1.2;
    velocities[i3 + 1] = -(0.8 + Math.random() * 1.4);
    velocities[i3 + 2] = (Math.random() - 0.5) * 1.2;

    drag[i] = 1.1 + Math.random() * 1.9;
    settledTimer[i] = 0;
  }

  return { count, positions, velocities, drag, settledTimer, time: 0 };
}

/**
 * Pure 3D aerodynamic & collision physics for Chernobyl radioactive ash, fallout cinders, and rain:
 * - Gravity + per-particle air drag + weather-driven wind & turbulent curl eddies
 * - Building roof & wall collision/deflection (ash lands on roofs or deflects around walls, never falling through interiors)
 * - Terrain3D ground impact with surface skidding & temporary settling
 * - Dynamic aerodynamic wake push from moving player and lunging Anomaly Creatures
 */
export function stepAshPhysics(
  state: AshPhysicsState,
  dt: number,
  weather: WeatherType,
  anchorX: number,
  anchorZ: number,
  heightQuery: (x: number, z: number) => number,
  obstacles: AshObstacleVolume[],
  wakeActors: WakeActor[],
): void {
  const clampedDt = Math.min(Math.max(dt, 0.001), 0.05);
  state.time += clampedDt;

  // Weather-specific physical constants (gravity, base wind vector, turbulence strength)
  let gravity = -1.9;
  let windX = 0.85;
  let windZ = 0.35;
  let turbulence = 1.2;

  if (weather === 'acid_rain') {
    gravity = -13.5;
    windX = 1.8;
    windZ = 0.7;
    turbulence = 0.6;
  } else if (weather === 'fallout_storm') {
    gravity = -3.1;
    windX = 4.6 + Math.sin(state.time * 0.9) * 2.2;
    windZ = 1.9 + Math.cos(state.time * 0.7) * 1.4;
    turbulence = 3.1;
  } else if (weather === 'ash_blizzard') {
    gravity = -1.65;
    windX = 6.2 + Math.sin(state.time * 1.3) * 2.8;
    windZ = 2.6 + Math.cos(state.time * 0.95) * 1.8;
    turbulence = 3.8;
  }

  const pos = state.positions;
  const vel = state.velocities;
  const dragArr = state.drag;
  const settled = state.settledTimer;
  const t = state.time;

  const recycleParticle = (i: number) => {
    const i3 = i * 3;
    pos[i3] = anchorX + (Math.random() - 0.5) * 72 - windX * 1.1;
    pos[i3 + 1] = 13 + Math.random() * 11;
    pos[i3 + 2] = anchorZ + (Math.random() - 0.5) * 72 - windZ * 1.1;
    vel[i3] = windX * 0.65;
    vel[i3 + 1] = gravity * 0.35;
    vel[i3 + 2] = windZ * 0.65;
    settled[i] = 0;
  };

  // Pre-filter obstacles once per frame to only those overlapping the 44m ash simulation bubble
  nearbyObstaclesScratch.length = 0;
  for (let o = 0; o < obstacles.length; o++) {
    const obs = obstacles[o];
    if (Math.abs(obs.x - anchorX) <= 44 + obs.hx && Math.abs(obs.z - anchorZ) <= 44 + obs.hz) {
      nearbyObstaclesScratch.push(obs);
    }
  }
  const activeObsCount = nearbyObstaclesScratch.length;

  for (let i = 0; i < state.count; i++) {
    const i3 = i * 3;
    let px = pos[i3];
    let py = pos[i3 + 1];
    let pz = pos[i3 + 2];

    // Recycle particles that drifted too far from the active camera bubble
    if (Math.abs(px - anchorX) > 40 || Math.abs(pz - anchorZ) > 40) {
      recycleParticle(i);
      continue;
    }

    // Settled ash flakes skid lightly in high wind, wait briefly, then lift/recycle
    if (settled[i] > 0) {
      settled[i] -= clampedDt;
      if (weather === 'ash_blizzard' || weather === 'fallout_storm') {
        px += windX * 0.08 * clampedDt;
        pz += windZ * 0.08 * clampedDt;
        py = Math.max(py, heightQuery(px, pz) + 0.04);
      }
      // Kick settled ash back up if player or creature sprints through it!
      for (let a = 0; a < wakeActors.length; a++) {
        const actor = wakeActors[a];
        const dx = px - actor.x;
        const dz = pz - actor.z;
        const dSq = dx * dx + dz * dz;
        const r = actor.radius + 1.4;
        if (dSq < r * r) {
          const speed = Math.hypot(actor.vx, actor.vz);
          if (speed > 1.2) {
            settled[i] = 0;
            const d = Math.sqrt(dSq) || 0.1;
            vel[i3] = (dx / d) * speed * 0.85 + actor.vx * 0.35;
            vel[i3 + 1] = 1.6 + speed * 0.32;
            vel[i3 + 2] = (dz / d) * speed * 0.85 + actor.vz * 0.35;
            break;
          }
        }
      }
      if (settled[i] <= 0 && vel[i3 + 1] <= 0.1) {
        recycleParticle(i);
        continue;
      }
      pos[i3] = px;
      pos[i3 + 1] = py;
      pos[i3 + 2] = pz;
      continue;
    }

    let vx = vel[i3];
    let vy = vel[i3 + 1];
    let vz = vel[i3 + 2];
    const dCoef = dragArr[i];

    // Turbulent curl eddies so ash flutters and swirls organically
    const swirlX = Math.sin(py * 0.42 + pz * 0.17 + t * 1.9 + i * 0.13) * turbulence;
    const swirlY = Math.cos(px * 0.25 + pz * 0.25 + t * 1.4 + i * 0.07) * turbulence * 0.35;
    const swirlZ = Math.cos(py * 0.38 + px * 0.19 - t * 1.7 + i * 0.11) * turbulence;

    // Integrate velocity with gravity + aerodynamic drag toward local wind + swirl
    vx += ((windX + swirlX) - vx) * dCoef * clampedDt;
    vz += ((windZ + swirlZ) - vz) * dCoef * clampedDt;
    vy += (gravity + swirlY - vy * (dCoef * 0.55)) * clampedDt;

    // Aerodynamic wake push when player or creatures rush past airborne ash
    for (let a = 0; a < wakeActors.length; a++) {
      const actor = wakeActors[a];
      const dx = px - actor.x;
      const dy = py - actor.y;
      const dz = pz - actor.z;
      const r = actor.radius + 1.8;
      if (Math.abs(dy) < 2.2 && dx * dx + dz * dz < r * r) {
        const d = Math.hypot(dx, dz) || 0.15;
        const falloff = 1 - d / r;
        const actorSpeed = Math.hypot(actor.vx, actor.vz);
        const push = (2.2 + actorSpeed * 1.35) * falloff;
        vx += (dx / d) * push * clampedDt * 8;
        vz += (dz / d) * push * clampedDt * 8;
        vy += 1.4 * falloff * clampedDt * 6;
      }
    }

    px += vx * clampedDt;
    py += vy * clampedDt;
    pz += vz * clampedDt;

    // Building & structure collision: ash lands on roofs or deflects sideways off solid walls
    for (let o = 0; o < activeObsCount; o++) {
      const obs = nearbyObstaclesScratch[o];
      const dx = px - obs.x;
      const dy = py - obs.y;
      const dz = pz - obs.z;
      if (Math.abs(dx) < obs.hx && Math.abs(dy) < obs.hy && Math.abs(dz) < obs.hz) {
        const penX = obs.hx - Math.abs(dx);
        const penY = obs.hy - Math.abs(dy);
        const penZ = obs.hz - Math.abs(dz);
        if (penY <= penX && penY <= penZ && dy > 0) {
          // Settled on building roof!
          py = obs.y + obs.hy + 0.03;
          vx *= 0.25;
          vy = 0;
          vz *= 0.25;
          settled[i] = weather === 'acid_rain' ? 0.12 : 2.2;
        } else if (penX < penZ) {
          px = obs.x + (dx >= 0 ? obs.hx + 0.04 : -obs.hx - 0.04);
          vx = -vx * 0.35;
        } else {
          pz = obs.z + (dz >= 0 ? obs.hz + 0.04 : -obs.hz - 0.04);
          vz = -vz * 0.35;
        }
        break;
      }
    }

    // Terrain3D ground impact & ash settling
    const groundY = heightQuery(px, pz) + 0.04;
    if (py <= groundY) {
      py = groundY;
      vx *= 0.2;
      vy = 0;
      vz *= 0.2;
      settled[i] = weather === 'acid_rain' ? 0.08 : 1.8 + (i % 5) * 0.45;
    }

    pos[i3] = px;
    pos[i3 + 1] = py;
    pos[i3 + 2] = pz;
    vel[i3] = vx;
    vel[i3 + 1] = vy;
    vel[i3 + 2] = vz;
  }
}

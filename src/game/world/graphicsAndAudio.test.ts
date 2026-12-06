import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  IMPORTED_ASSET_MANIFEST,
  buildSector4AssetPlacements,
  computeNormalizedScale,
  computePivotYOffset,
} from './assetLoader';
import {
  computeGeigerClicksPerSec,
  computeHorrorTension,
  computeIndoorAcoustics,
} from '../audio';

test('all imported 3D GLTF models and their referenced binary/texture URIs exist locally in public/', () => {
  const publicDir = path.resolve(process.cwd(), 'public');
  const entries = Object.values(IMPORTED_ASSET_MANIFEST);
  assert.ok(entries.length >= 7, 'Expected at least 7 imported photogrammetry 3D models');

  for (const spec of entries) {
    const gltfAbs = path.join(publicDir, spec.url.replace(/^\//, ''));
    assert.ok(fs.existsSync(gltfAbs), `Missing GLTF file on disk: ${gltfAbs}`);

    const parsed = JSON.parse(fs.readFileSync(gltfAbs, 'utf8')) as {
      buffers?: Array<{ uri?: string }>;
      images?: Array<{ uri?: string }>;
    };
    const baseDir = path.dirname(gltfAbs);
    const uris = [
      ...(parsed.buffers ?? []).map((b) => b.uri),
      ...(parsed.images ?? []).map((i) => i.uri),
    ].filter((u): u is string => Boolean(u));

    assert.ok(uris.length > 0, `Expected buffers/textures in ${spec.id}`);
    for (const uri of uris) {
      const depAbs = path.join(baseDir, uri);
      assert.ok(fs.existsSync(depAbs), `Missing referenced GLTF dependency ${uri} for ${spec.id}`);
    }
  }
});

test('asset scale normalization and ground/ceiling pivot offsets are accurate', () => {
  assert.equal(computeNormalizedScale(2, 1.0), 0.5);
  assert.equal(computeNormalizedScale(0, 1.5, 1.2), 1.2);
  // Ground pivot moves minY up to y=0
  assert.equal(computePivotYOffset(-0.5, 1.5, 2.0, false), 1.0);
  // Ceiling hang pivot moves maxY down to y=0
  assert.equal(computePivotYOffset(-0.5, 1.5, 2.0, true), -3.0);
});

test('Sector 4 imported asset placements keep player spawn corridor clear', () => {
  const placements = buildSector4AssetPlacements([]);
  assert.ok(placements.length >= 25, 'Expected rich outdoor placement density');
  for (const p of placements) {
    const insideSpawn = Math.abs(p.x) < 4.0 && p.z > 20 && p.z < 31;
    assert.equal(
      insideSpawn,
      false,
      `Asset ${p.assetId} at (${p.x}, ${p.z}) overlaps player spawn corridor`,
    );
  }
});

test('audio DSP helpers scale Geiger CPM, horror tension, and indoor reverb accurately', () => {
  assert.ok(computeGeigerClicksPerSec(0) >= 0.5);
  assert.ok(computeGeigerClicksPerSec(800) > computeGeigerClicksPerSec(120));
  assert.equal(computeGeigerClicksPerSec(99999), 26);

  assert.equal(computeHorrorTension(50, 0), 0);
  assert.ok(computeHorrorTension(4, 0.5) > computeHorrorTension(20, 0.1));
  assert.ok(computeHorrorTension(0, 1) <= 1);

  const indoor = computeIndoorAcoustics(true);
  const outdoor = computeIndoorAcoustics(false);
  assert.ok(indoor.reverbWet > outdoor.reverbWet, 'Indoor bunkers should have stronger concrete reverb');
  assert.ok(indoor.weatherMuffleHz < outdoor.weatherMuffleHz, 'Indoor bunkers should muffle outdoor storm frequencies');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADDITIONAL_RED_PETAL_COLORS,
  BASE_DESKTOP_PETAL_COUNT,
  BASE_MOBILE_PETAL_COUNT,
  CELEBRATION_DURATION_MS,
  EXTRA_DESKTOP_PETAL_COUNT,
  EXTRA_MOBILE_PETAL_COUNT,
  createParticles,
} from './celebrationPetalsLogic';

test('preserves all existing mobile and desktop petal specs identically', () => {
  const mobile = createParticles(true, 844, 390);
  const desktop = createParticles(false, 900, 1440);

  assert.equal(mobile.length, BASE_MOBILE_PETAL_COUNT + EXTRA_MOBILE_PETAL_COUNT);
  assert.equal(desktop.length, BASE_DESKTOP_PETAL_COUNT + EXTRA_DESKTOP_PETAL_COUNT);

  const preservedMobile = mobile.slice(0, BASE_MOBILE_PETAL_COUNT);
  const preservedDesktop = desktop.slice(0, BASE_DESKTOP_PETAL_COUNT);

  assert.ok(preservedMobile.every((p) => !p.isAdditional));
  assert.ok(preservedDesktop.every((p) => !p.isAdditional));

  // Verify original first item and original shapes remain intact
  assert.equal(preservedDesktop[0].shape, 'heart');
  assert.equal(preservedDesktop[0].delay, 0.2);
  assert.equal(preservedDesktop[0].duration, 5.53);
  assert.ok(preservedDesktop.some((p) => p.shape === 'blossom'));
  assert.ok(preservedDesktop.some((p) => p.shape === 'fleck'));
  assert.ok(preservedDesktop.some((p) => p.shape === 'rose-petal'));
});

test('adds varied red flower petal shapes and red heart-shaped petals alongside existing rain', () => {
  const desktop = createParticles(false, 900, 1440);
  const added = desktop.slice(BASE_DESKTOP_PETAL_COUNT);

  assert.equal(added.length, EXTRA_DESKTOP_PETAL_COUNT);
  assert.ok(added.every((p) => p.isAdditional === true));
  assert.ok(
    added.every((p) => ADDITIONAL_RED_PETAL_COLORS.includes(p.color)),
    'all additional petals should be vivid red shades'
  );

  const heartPetals = added.filter((p) => p.shape === 'heart-petal');
  const flowerPetals = added.filter(
    (p) =>
      p.shape === 'rose-petal-wide' ||
      p.shape === 'rose-petal-teardrop' ||
      p.shape === 'rose-petal-curled'
  );

  assert.ok(heartPetals.length >= 14, `expected >= 14 added heart petals, got ${heartPetals.length}`);
  assert.ok(flowerPetals.length >= 18, `expected >= 18 added flower petals, got ${flowerPetals.length}`);

  // All 3 natural flower petal variations appear
  assert.ok(added.some((p) => p.shape === 'rose-petal-wide'));
  assert.ok(added.some((p) => p.shape === 'rose-petal-teardrop'));
  assert.ok(added.some((p) => p.shape === 'rose-petal-curled'));
});

test('extends total duration slightly and lets every petal finish before cleanup', () => {
  assert.ok(
    CELEBRATION_DURATION_MS > 10000 && CELEBRATION_DURATION_MS <= 13000,
    `expected extended duration around 12s, got ${CELEBRATION_DURATION_MS}ms`
  );

  for (const list of [
    createParticles(true, 844, 390),
    createParticles(false, 900, 1440),
  ]) {
    const maxEndMs = Math.max(...list.map((p) => (p.delay + p.duration) * 1000));
    assert.ok(
      maxEndMs <= CELEBRATION_DURATION_MS,
      `particle finishes at ${maxEndMs}ms after cleanup ${CELEBRATION_DURATION_MS}ms`
    );
    assert.ok(
      maxEndMs >= 10200,
      `extended tail should exceed 10.2s for continuous smooth finish, got ${maxEndMs}ms`
    );
  }
});

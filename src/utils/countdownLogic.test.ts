import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCountdown,
  formatCountdownUnit,
  getWeddingTargetTimestampMs,
  isDirectAudioSourceUrl,
  NASHEED_START_SECONDS,
  resolveAudioStartPosition,
} from './countdownLogic.ts';

test('getWeddingTargetTimestampMs resolves exact December 19, 2026 00:00:00 IST timestamp', () => {
  // 2026-12-19 00:00:00 UTC+05:30 equals 2026-12-18 18:30:00 UTC
  const expectedUtc = Date.UTC(2026, 11, 18, 18, 30, 0);
  assert.equal(getWeddingTargetTimestampMs(), expectedUtc);
});

test('calculateCountdown accurately computes remaining days, hours, minutes, and seconds in IST', () => {
  const target = getWeddingTargetTimestampMs();
  // 16 days, 7 hours, 26 minutes, 45 seconds before midnight IST
  const deltaMs = (((16 * 24 + 7) * 60 + 26) * 60 + 45) * 1000;
  const result = calculateCountdown(target - deltaMs, target);

  assert.equal(result.isComplete, false);
  assert.equal(result.days, 16);
  assert.equal(result.hours, 7);
  assert.equal(result.minutes, 26);
  assert.equal(result.seconds, 45);
});

test('calculateCountdown completes cleanly at zero or past target time', () => {
  const target = getWeddingTargetTimestampMs();

  const atZero = calculateCountdown(target, target);
  assert.equal(atZero.isComplete, true);
  assert.equal(atZero.days, 0);
  assert.equal(atZero.hours, 0);
  assert.equal(atZero.minutes, 0);
  assert.equal(atZero.seconds, 0);

  const pastTarget = calculateCountdown(target + 60_000, target);
  assert.equal(pastTarget.isComplete, true);
});

test('formatCountdownUnit zero-pads single digits and preserves multi-digit values', () => {
  assert.equal(formatCountdownUnit(0), '00');
  assert.equal(formatCountdownUnit(9), '09');
  assert.equal(formatCountdownUnit(10), '10');
  assert.equal(formatCountdownUnit(125), '125');
});

test('resolveAudioStartPosition starts at 9 seconds and clamps if track is shorter', () => {
  assert.equal(NASHEED_START_SECONDS, 9);
  assert.equal(resolveAudioStartPosition(9, 180), 9);
  assert.equal(resolveAudioStartPosition(9, undefined), 9);
  assert.equal(resolveAudioStartPosition(9, 5), 0);
});

test('isDirectAudioSourceUrl rejects YouTube page links and accepts authorized direct audio URLs', () => {
  assert.equal(isDirectAudioSourceUrl('https://youtu.be/ivrumxRUz_Y?t=9'), false);
  assert.equal(isDirectAudioSourceUrl('https://www.youtube.com/watch?v=ivrumxRUz_Y'), false);
  assert.equal(isDirectAudioSourceUrl(''), false);
  assert.equal(isDirectAudioSourceUrl('/audio/nasheed.mp3'), true);
  assert.equal(isDirectAudioSourceUrl('https://cdn.example.com/audio/wedding-nasheed.mp3'), true);
});

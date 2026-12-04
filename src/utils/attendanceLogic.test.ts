import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateAttendanceInput,
  isValidResponseId,
  formatGuestDisplayName,
  computeAttendanceStats,
  filterAndSortAttendance,
  sanitizeExternalUrl,
  generateClientResponseId,
  resolveDeviceResponseId,
  mergeAttendanceRecords,
  parseJsonResponseSafely,
  type AttendanceRecord,
} from './attendanceLogic';

test('validateAttendanceInput allows optional empty guestName and valid familyMemberCount 1..10', () => {
  const res = validateAttendanceInput({
    guestName: '',
    familyMemberCount: 1,
  });
  assert.equal(res.valid, true);
  assert.deepEqual(res.sanitized, {
    guestName: '',
    familyMemberCount: 1,
  });

  const withName = validateAttendanceInput({
    guestName: '  Amina   Kareem  ',
    familyMemberCount: 10,
  });
  assert.equal(withName.valid, true);
  assert.deepEqual(withName.sanitized, {
    guestName: 'Amina Kareem',
    familyMemberCount: 10,
  });
});

test('validateAttendanceInput rejects out-of-range familyMemberCount and oversized name', () => {
  const low = validateAttendanceInput({ guestName: 'Ali', familyMemberCount: 0 });
  assert.equal(low.valid, false);
  assert.ok(low.errors.familyMemberCount);

  const high = validateAttendanceInput({ guestName: 'Ali', familyMemberCount: 11 });
  assert.equal(high.valid, false);
  assert.ok(high.errors.familyMemberCount);

  const longName = validateAttendanceInput({
    guestName: 'A'.repeat(101),
    familyMemberCount: 8,
  });
  assert.equal(longName.valid, false);
  assert.ok(longName.errors.guestName);
});

test('isValidResponseId enforces att_ prefix and valid length', () => {
  assert.equal(isValidResponseId('att_7a4f9c2e8b1d05a3e6c491b2d8f03a1c'), true);
  assert.equal(isValidResponseId('att_short'), false);
  assert.equal(isValidResponseId('bad_7a4f9c2e8b1d05a3e6c491b2d8f03a1c'), false);
  assert.equal(isValidResponseId(null), false);
});

test('formatGuestDisplayName falls back to Anonymous Guest when empty', () => {
  assert.equal(formatGuestDisplayName(''), 'Anonymous Guest');
  assert.equal(formatGuestDisplayName('   '), 'Anonymous Guest');
  assert.equal(formatGuestDisplayName('Fathima'), 'Fathima');
});

test('computeAttendanceStats sums totalResponses and totalConfirmedGuests accurately', () => {
  const records: AttendanceRecord[] = [
    {
      responseId: 'att_aaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      guestName: '',
      familyMemberCount: 2,
      createdAtMs: 1000,
      updatedAtMs: 1000,
    },
    {
      responseId: 'att_bbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      guestName: 'Yusuf',
      familyMemberCount: 4,
      createdAtMs: 2000,
      updatedAtMs: 2000,
    },
  ];
  assert.deepEqual(computeAttendanceStats(records), {
    totalResponses: 2,
    totalConfirmedGuests: 6,
  });
});

test('filterAndSortAttendance searches including Anonymous Guest and sorts latest first', () => {
  const records: AttendanceRecord[] = [
    {
      responseId: 'att_aaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      guestName: '',
      familyMemberCount: 2,
      createdAtMs: 1000,
      updatedAtMs: 1000,
    },
    {
      responseId: 'att_bbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      guestName: 'Rashid Paleth',
      familyMemberCount: 3,
      createdAtMs: 3000,
      updatedAtMs: 3000,
    },
  ];

  const all = filterAndSortAttendance(records, '');
  assert.deepEqual(
    all.map((r) => r.responseId),
    ['att_bbbbbbbbbbbbbbbbbbbbbbbbbbbb', 'att_aaaaaaaaaaaaaaaaaaaaaaaaaaaa']
  );

  const anonOnly = filterAndSortAttendance(records, 'anonymous');
  assert.equal(anonOnly.length, 1);
  assert.equal(anonOnly[0].responseId, 'att_aaaaaaaaaaaaaaaaaaaaaaaaaaaa');
});

test('sanitizeExternalUrl blocks javascript: scheme', () => {
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), '#');
  assert.equal(
    sanitizeExternalUrl('https://share.google/X5IXu0PsMEnIGFZuF'),
    'https://share.google/X5IXu0PsMEnIGFZuF'
  );
});

test('generateClientResponseId produces valid att_ response IDs matching Firestore constraints', () => {
  const id1 = generateClientResponseId();
  const id2 = generateClientResponseId();
  assert.equal(isValidResponseId(id1), true);
  assert.equal(isValidResponseId(id2), true);
  assert.notEqual(id1, id2);
});

test('parseJsonResponseSafely returns null on HTML doctype responses and parses valid JSON', async () => {
  const htmlRes = new Response('<!doctype html><html><body>SPA</body></html>', {
    status: 200,
    headers: { 'Content-Type': 'text/html' },
  });
  assert.equal(await parseJsonResponseSafely(htmlRes), null);

  const jsonRes = new Response(JSON.stringify({ ok: true, responseId: 'att_123' }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
  assert.deepEqual(await parseJsonResponseSafely(jsonRes), {
    ok: true,
    responseId: 'att_123',
  });
});

test('resolveDeviceResponseId prioritizes in-memory, then cookie, then localStorage, otherwise generates valid new ID', () => {
  const memId = 'att_11111111111111111111111111111111';
  const cookieId = 'att_22222222222222222222222222222222';
  const storedId = 'att_33333333333333333333333333333333';

  assert.deepEqual(
    resolveDeviceResponseId({ inMemoryId: memId, cookieId, storedId }),
    { responseId: memId, isExisting: true }
  );
  assert.deepEqual(
    resolveDeviceResponseId({ inMemoryId: 'invalid', cookieId, storedId }),
    { responseId: cookieId, isExisting: true }
  );
  assert.deepEqual(
    resolveDeviceResponseId({ inMemoryId: null, cookieId: null, storedId }),
    { responseId: storedId, isExisting: true }
  );

  const fresh = resolveDeviceResponseId({ inMemoryId: null, cookieId: null, storedId: 'bad' });
  assert.equal(fresh.isExisting, false);
  assert.equal(isValidResponseId(fresh.responseId), true);
});

test('mergeAttendanceRecords deduplicates by responseId and replaces count rather than adding (3 -> 5 -> 2)', () => {
  const device1 = 'att_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
  const device2 = 'att_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';

  const initial: AttendanceRecord[] = [
    {
      responseId: device1,
      guestName: '',
      familyMemberCount: 3,
      createdAtMs: 1000,
      updatedAtMs: 1000,
    },
    {
      responseId: device2,
      guestName: 'Second Family',
      familyMemberCount: 4,
      createdAtMs: 1200,
      updatedAtMs: 1200,
    },
  ];

  // Device 1 edits from 3 to 5 -> totalResponses stays 2, totalConfirmedGuests becomes 5 + 4 = 9
  const afterIncrease = mergeAttendanceRecords(initial, [
    {
      responseId: device1,
      guestName: 'First Family',
      familyMemberCount: 5,
      createdAtMs: 2500, // Even if secondary has newer createdAt, original createdAtMs is preserved
      updatedAtMs: 2500,
    },
  ]);

  assert.equal(afterIncrease.length, 2);
  const d1Inc = afterIncrease.find((r) => r.responseId === device1)!;
  assert.equal(d1Inc.createdAtMs, 1000);
  assert.equal(d1Inc.updatedAtMs, 2500);
  assert.equal(d1Inc.guestName, 'First Family');
  assert.equal(d1Inc.familyMemberCount, 5);
  assert.deepEqual(computeAttendanceStats(afterIncrease), {
    totalResponses: 2,
    totalConfirmedGuests: 9,
  });

  // Device 1 edits from 5 down to 2 -> totalResponses stays 2, totalConfirmedGuests drops to 2 + 4 = 6
  const afterDecrease = mergeAttendanceRecords(afterIncrease, [
    {
      responseId: device1,
      guestName: 'First Family',
      familyMemberCount: 2,
      createdAtMs: 1000,
      updatedAtMs: 3500,
    },
  ]);

  assert.deepEqual(computeAttendanceStats(afterDecrease), {
    totalResponses: 2,
    totalConfirmedGuests: 6,
  });
});

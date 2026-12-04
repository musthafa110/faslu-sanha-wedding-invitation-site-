import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPasscode, verifyEnvPasscode, verifyPasscodeHash } from './adminPasscode';

test('hashPasscode and verifyPasscodeHash verify matching passcodes and reject mismatches', () => {
  const stored = hashPasscode('hello');
  assert.ok(stored.salt.length === 32);
  assert.ok(stored.hash.length === 128);
  assert.equal(verifyPasscodeHash('hello', stored), true);
  assert.equal(verifyPasscodeHash('wrong', stored), false);
  assert.equal(verifyPasscodeHash('', stored), false);
});

test('verifyEnvPasscode uses timing-safe equality correctly', () => {
  assert.equal(verifyEnvPasscode('hello', 'hello'), true);
  assert.equal(verifyEnvPasscode('Hello', 'hello'), false);
  assert.equal(verifyEnvPasscode('', 'hello'), false);
});

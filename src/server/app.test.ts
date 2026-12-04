import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ADMIN_PASSCODE,
  getAdminAuthMode,
  getAdminPasscode,
  issueAdminBearerToken,
  parseCookies,
  signResponseId,
  verifyAdminBearerToken,
  verifySignedToken,
} from './app';

test('getAdminPasscode defaults to "hello" and getAdminAuthMode is always "env"', () => {
  const orig = process.env.ADMIN_PASSCODE;
  delete process.env.ADMIN_PASSCODE;

  assert.equal(getAdminPasscode(), DEFAULT_ADMIN_PASSCODE);
  assert.equal(getAdminPasscode(), 'hello');
  assert.equal(getAdminAuthMode(), 'env');

  process.env.ADMIN_PASSCODE = 'custom-passcode-123';
  assert.equal(getAdminPasscode(), 'custom-passcode-123');

  if (orig !== undefined) {
    process.env.ADMIN_PASSCODE = orig;
  } else {
    delete process.env.ADMIN_PASSCODE;
  }
});

test('stateless admin Bearer token issues and verifies with HMAC signature', () => {
  const token = issueAdminBearerToken();
  assert.ok(typeof token === 'string' && token.includes('.'));

  const isValid = verifyAdminBearerToken(token);
  assert.equal(isValid, true, 'freshly issued token should be valid');

  // Tampered payload
  const [data, sig] = token.split('.');
  const tampered = `${data}x.${sig}`;
  assert.equal(verifyAdminBearerToken(tampered), false, 'tampered token should be rejected');

  // Tampered signature
  const badSig = `${data}.${sig.slice(0, -2)}aa`;
  assert.equal(verifyAdminBearerToken(badSig), false, 'bad signature should be rejected');

  // Random garbage
  assert.equal(verifyAdminBearerToken('invalid.token'), false);
  assert.equal(verifyAdminBearerToken(''), false);
  assert.equal(verifyAdminBearerToken(undefined), false);
});

test('guest response ID cookies are signed and verified with timing-safe HMAC', () => {
  const testId = 'att_0123456789abcdef0123456789abcdef';
  const signed = signResponseId(testId);
  assert.ok(signed.startsWith(`${testId}.`));

  const verified = verifySignedToken(signed);
  assert.equal(verified, testId);

  // Tampered token
  const tampered = `${testId}.0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef`;
  assert.equal(verifySignedToken(tampered), null);
  assert.equal(verifySignedToken('invalid'), null);
});

test('parseCookies parses standard cookie header correctly', () => {
  const header = 'wl_attendance_identity=test%20val; other=123; foo=bar';
  const parsed = parseCookies(header);
  assert.equal(parsed.wl_attendance_identity, 'test val');
  assert.equal(parsed.other, '123');
  assert.equal(parsed.foo, 'bar');

  assert.deepEqual(parseCookies(undefined), {});
  assert.deepEqual(parseCookies(''), {});
});

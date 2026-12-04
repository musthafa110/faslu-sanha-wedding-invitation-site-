import crypto from 'node:crypto';

export interface StoredPasscodeHash {
  salt: string;
  hash: string;
}

export function hashPasscode(passcode: string): StoredPasscodeHash {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return { salt, hash: derived };
}

export function verifyPasscodeHash(passcode: string, stored: StoredPasscodeHash): boolean {
  if (!passcode || !stored?.salt || !stored?.hash) return false;
  try {
    const derived = crypto.scryptSync(passcode, stored.salt, 64);
    const expected = Buffer.from(stored.hash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function verifyEnvPasscode(submitted: string, configuredEnvPasscode: string): boolean {
  if (!submitted || !configuredEnvPasscode) return false;
  const subDigest = crypto.createHash('sha256').update(submitted).digest();
  const envDigest = crypto.createHash('sha256').update(configuredEnvPasscode).digest();
  return crypto.timingSafeEqual(subDigest, envDigest);
}

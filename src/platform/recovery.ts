/**
 * Purchase recovery code (launch P1, Doruk 2026-12-10). Every install gets a random code; RevenueCat knows the
 * player by it (app user id `hl_<code>`). On a new phone, after a failed "Restore purchases" (another Apple ID, or
 * moving between iPhone and Android), the player types the code and the purchases follow it.
 * 16 Crockford base32 characters: 80 random bits, no I/L/O/U, shown as XXXX-XXXX-XXXX-XXXX.
 */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const CODE_LENGTH = 16;
const APP_USER_PREFIX = 'hl_';

/** A new random code. `bytes` is injectable for tests; the app uses the platform's crypto RNG. */
export function newRecoveryCode(bytes: (n: number) => Uint8Array = cryptoBytes): string {
  const b = bytes(CODE_LENGTH);
  let out = '';
  for (let i = 0; i < CODE_LENGTH; i++) out += ALPHABET[b[i] & 31];
  return out;
}

function cryptoBytes(n: number): Uint8Array {
  const a = new Uint8Array(n);
  globalThis.crypto.getRandomValues(a);
  return a;
}

/** "ABCD-EFGH-JKMN-PQRS". */
export const formatCode = (code: string) => code.match(/.{1,4}/g)?.join('-') ?? code;

/**
 * Reads what the player typed: any case, with or without dashes or spaces; O is read as 0 and I/L as 1, the way
 * Crockford base32 is meant to be read back. Null when it is not a code.
 */
export function parseCode(input: string): string | null {
  const s = input
    .toUpperCase()
    .replace(/[\s\-_.]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
  if (s.length !== CODE_LENGTH) return null;
  for (const ch of s) if (!ALPHABET.includes(ch)) return null;
  return s;
}

export const appUserIdOf = (code: string) => `${APP_USER_PREFIX}${code}`;

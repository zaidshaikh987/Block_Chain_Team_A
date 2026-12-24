import { describe, expect, it } from 'vitest';
import { isCommonPassword } from './common-passwords';
import { passwordSchema } from './dto/auth.dto';
import { hashPassword, verifyPassword } from './password.util';

describe('auth password rules', () => {
  it('rejects common passwords and weak variants while accepting strong passphrases', () => {
    expect(isCommonPassword('Password1234')).toBe(true);
    expect(isCommonPassword('Welcome2026!')).toBe(true);
    expect(passwordSchema.safeParse('Password1234').success).toBe(false);
    expect(passwordSchema.safeParse('Short1!').success).toBe(false);
    expect(passwordSchema.safeParse('alllowercase1234').success).toBe(false);
    expect(passwordSchema.safeParse('NoDigitsHere!Ab').success).toBe(false);
    expect(passwordSchema.safeParse('K9#mV2!pL7@qX4').success).toBe(true);
  });

  it('hashes and verifies passwords with Argon2id exact parameters', async () => {
    const hash = await hashPassword('K9#mV2!pL7@qX4');
    expect(hash).toContain('$argon2id$v=19$m=19456,t=2,p=1$');
    expect(await verifyPassword(hash, 'K9#mV2!pL7@qX4')).toBe(true);
    expect(await verifyPassword(hash, 'WrongPassword1!')).toBe(false);
  });
});

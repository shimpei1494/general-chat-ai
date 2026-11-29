import { describe, expect, it } from 'vitest';
import { decodeJwtPayload } from './oidc-authenticator';

describe('decodeJwtPayload', () => {
  it('JWTの中身を読み、壊れた値は空にする', () => {
    const payload = Buffer.from(JSON.stringify({ sub: 's1', groups: ['a'] })).toString('base64url');
    expect(decodeJwtPayload(`h.${payload}.sig`)).toEqual({ sub: 's1', groups: ['a'] });
    expect(decodeJwtPayload('broken')).toEqual({});
    expect(decodeJwtPayload('h.!!!.sig')).toEqual({});
  });
});

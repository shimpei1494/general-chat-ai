import { describe, expect, it } from 'vitest';
import { isAdmin, readGroups } from './auth';

describe('isAdmin', () => {
  const rule = { groups: ['chat-admins'], emails: ['Boss@Example.com'] };

  it('管理者グループに入っていれば管理者', () => {
    expect(isAdmin({ groups: ['staff', 'chat-admins'], email: null }, rule)).toBe(true);
  });

  it('メールアドレスの列挙でも管理者になり、大文字小文字は区別しない', () => {
    expect(isAdmin({ groups: [], email: 'boss@example.COM' }, rule)).toBe(true);
  });

  it('どちらにも当たらなければ管理者ではない', () => {
    expect(isAdmin({ groups: ['staff'], email: 'member@example.com' }, rule)).toBe(false);
    expect(isAdmin({ groups: [], email: null }, { groups: [], emails: [] })).toBe(false);
  });
});

describe('readGroups', () => {
  it('配列・カンマ区切り・未設定を文字列の配列にそろえる', () => {
    expect(readGroups({ groups: ['a', 1, 'b'] }, 'groups')).toEqual(['a', 'b']);
    expect(readGroups({ roles: 'a, b' }, 'roles')).toEqual(['a', 'b']);
    expect(readGroups({}, 'groups')).toEqual([]);
  });
});

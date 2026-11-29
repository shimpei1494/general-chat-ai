import { describe, expect, it } from 'vitest';
import { modelSettings, oidcSettings, parseServerEnv } from './env';

describe('parseServerEnv', () => {
  it('何も設定しなければOpenAIを既定にする', () => {
    const env = parseServerEnv({});
    expect(env.LLM_PROVIDER).toBe('openai');
    expect(env.OPENAI_API_KEY).toBeUndefined();
    expect(env.DATABASE_AUTO_MIGRATE).toBe(true);
  });

  it('空文字は未設定として扱う', () => {
    const env = parseServerEnv({ OPENAI_API_KEY: '', AWS_ENDPOINT_URL: '' });
    expect(env.OPENAI_API_KEY).toBeUndefined();
    expect(env.AWS_ENDPOINT_URL).toBeUndefined();
  });

  it('未対応のプロバイダーは拒否する', () => {
    expect(() => parseServerEnv({ LLM_PROVIDER: 'unknown' })).toThrow();
  });

  it('利用可能モデルはカンマ区切りで、既定は先頭になる', () => {
    const env = parseServerEnv({ LLM_MODELS: ' gpt-a , gpt-b,,' });
    expect(modelSettings(env)).toEqual({
      allowed: ['gpt-a', 'gpt-b'],
      defaultModel: 'gpt-a',
      titleModel: 'gpt-a',
    });
  });

  it('既定モデルとタイトル用モデルを指定できる', () => {
    const env = parseServerEnv({
      LLM_MODELS: 'gpt-a,gpt-b',
      LLM_DEFAULT_MODEL: 'gpt-b',
      LLM_TITLE_MODEL: 'gpt-mini',
    });
    expect(modelSettings(env)).toMatchObject({ defaultModel: 'gpt-b', titleModel: 'gpt-mini' });
  });

  it('利用可能モデルにない既定モデルは拒否する', () => {
    expect(() => parseServerEnv({ LLM_MODELS: 'gpt-a', LLM_DEFAULT_MODEL: 'gpt-z' })).toThrow();
  });

  it('AUTH_MODE=oidcでは発行者URL・クライアントID・鍵・アプリのURLを必須にする', () => {
    expect(() => parseServerEnv({ AUTH_MODE: 'oidc' })).toThrow(/OIDC_ISSUER/);
    const env = parseServerEnv({
      AUTH_MODE: 'oidc',
      APP_URL: 'https://chat.example.com',
      AUTH_SECRET: 'x'.repeat(32),
      OIDC_ISSUER: 'https://login.example.com/realms/acme',
      OIDC_CLIENT_ID: 'chat',
      ADMIN_GROUPS: 'chat-admins, ops',
    });
    expect(oidcSettings(env)).toMatchObject({
      issuer: 'https://login.example.com/realms/acme',
      scopes: ['openid', 'profile', 'email'],
      groupsClaim: 'groups',
    });
    expect(env.ADMIN_GROUPS).toEqual(['chat-admins', 'ops']);
  });

  it('短すぎる鍵は拒否する', () => {
    expect(() => parseServerEnv({ AUTH_SECRET: 'short' })).toThrow();
  });
});

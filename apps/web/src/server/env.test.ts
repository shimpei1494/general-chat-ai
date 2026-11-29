import { describe, expect, it } from 'vitest';
import { parseServerEnv } from './env';

describe('parseServerEnv', () => {
  it('何も設定しなければOpenAIを既定にする', () => {
    const env = parseServerEnv({});
    expect(env.LLM_PROVIDER).toBe('openai');
    expect(env.OPENAI_API_KEY).toBeUndefined();
  });

  it('空文字は未設定として扱う', () => {
    const env = parseServerEnv({ OPENAI_API_KEY: '', AWS_ENDPOINT_URL: '' });
    expect(env.OPENAI_API_KEY).toBeUndefined();
    expect(env.AWS_ENDPOINT_URL).toBeUndefined();
  });

  it('未対応のプロバイダーは拒否する', () => {
    expect(() => parseServerEnv({ LLM_PROVIDER: 'unknown' })).toThrow();
  });
});

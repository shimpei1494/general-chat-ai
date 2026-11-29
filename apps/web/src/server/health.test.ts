import { describe, expect, it } from 'vitest';
import { parseServerEnv } from './env';
import { buildHealthReport } from './health';

const now = new Date('2026-11-29T00:00:00.000Z');

describe('buildHealthReport', () => {
  it('APIキーの値は含めず、設定済みかどうかだけを返す', () => {
    const report = buildHealthReport(
      parseServerEnv({ OPENAI_API_KEY: 'sk-secret', LLM_MODELS: 'gpt-a' }),
      now,
    );
    expect(report.llm).toEqual({ provider: 'openai', configured: true, models: 1 });
    expect(JSON.stringify(report)).not.toContain('sk-secret');
  });

  it('エミュレーター等の接続先が設定されていればcustomと報告する', () => {
    const report = buildHealthReport(
      parseServerEnv({ AWS_ENDPOINT_URL: 'https://127.0.0.1:9297' }),
      now,
    );
    expect(report.awsEndpoint).toBe('custom');
    expect(report.checkedAt).toBe('2026-11-29T00:00:00.000Z');
  });
});

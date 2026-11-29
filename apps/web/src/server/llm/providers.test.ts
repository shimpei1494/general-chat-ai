import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error 型定義のないテスト用スクリプト
import { createFakeOpenAiServer } from '../../../../../scripts/fake-openai.mjs';
import { parseServerEnv } from '../env';
import { generateText, LlmError } from '../services/llm';
import { createLlmProvider } from './providers';

describe('OpenAIプロバイダー', () => {
  const server = createFakeOpenAiServer();
  let baseUrl = '';

  beforeAll(async () => {
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
  });
  afterAll(() => {
    server.close();
  });

  const provider = () =>
    createLlmProvider(
      parseServerEnv({ OPENAI_API_KEY: 'sk-test', OPENAI_BASE_URL: baseUrl, LLM_MODELS: 'gpt-a' }),
    );

  it('本文の差分と使用量を流す', async () => {
    const result = await generateText(provider(), {
      model: 'gpt-a',
      messages: [{ role: 'user', content: 'こんにちは' }],
    });
    expect(result.text).toBe('gpt-aより: 「こんにちは」への回答です。');
    expect(result.usage).toEqual({ inputTokens: 5, outputTokens: result.text.length });
  });

  it('接続先の失敗は利用者向けの文言のLlmErrorにする', async () => {
    const run = generateText(provider(), {
      model: 'gpt-a',
      messages: [{ role: 'user', content: '[error]' }],
    });
    await expect(run).rejects.toBeInstanceOf(LlmError);
    await expect(run).rejects.toThrow('AIの応答を取得できませんでした。');
  });

  it('中断したら例外にせず終わる', async () => {
    const controller = new AbortController();
    const events: string[] = [];
    for await (const event of provider().streamText({
      model: 'gpt-a',
      messages: [{ role: 'user', content: '[slow]' }],
      signal: controller.signal,
    })) {
      events.push(event.type);
      controller.abort();
    }
    expect(events).toEqual(['text-delta']);
  });

  it('APIキーがなければ作成時に知らせる', () => {
    expect(() => createLlmProvider(parseServerEnv({}))).toThrow('OPENAI_API_KEY');
  });
});

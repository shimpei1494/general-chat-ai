/**
 * LLMの呼び出し口（port）。OpenAI・Bedrockなどの具体実装はserver/llmにあり、
 * LLM_PROVIDERに応じてserver/dependenciesで選ぶ。呼び出し側は接続先を知らない。
 */

export type LlmMessage = { role: 'user' | 'assistant'; content: string };

export type LlmUsage = { inputTokens: number; outputTokens: number };

export type LlmStreamEvent =
  | { type: 'text-delta'; delta: string }
  | { type: 'finish'; usage: LlmUsage | null };

export type LlmRequest = {
  model: string;
  system?: string;
  messages: LlmMessage[];
  signal?: AbortSignal;
  /** ログやトレースで会話をたどるためのID。 */
  conversationId?: string;
};

export interface LlmProvider {
  streamText(request: LlmRequest): AsyncIterable<LlmStreamEvent>;
}

/** LLM側の失敗。messageは利用者に見せてよい文言だけにする（詳細はcauseに残す）。 */
export class LlmError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'LlmError';
  }
}

/** ストリームを最後まで読み、本文と使用量を返す（タイトル生成など短い用途向け）。 */
export async function generateText(
  provider: LlmProvider,
  request: LlmRequest,
): Promise<{ text: string; usage: LlmUsage | null }> {
  let text = '';
  let usage: LlmUsage | null = null;
  for await (const event of provider.streamText(request)) {
    if (event.type === 'text-delta') text += event.delta;
    else usage = event.usage;
  }
  return { text, usage };
}

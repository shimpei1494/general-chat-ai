import { chat, type AnyTextAdapter } from '@tanstack/ai';
import { LlmError, type LlmProvider, type LlmStreamEvent } from '../services/llm';

/** モデルIDからTanStack AIのテキストアダプターを作る関数。プロバイダーごとに用意する。 */
export type TextAdapterFactory = (model: string) => AnyTextAdapter;

type Chunk = {
  type: string;
  delta?: unknown;
  usage?: { promptTokens?: number; completionTokens?: number };
  error?: { message?: string };
  message?: string;
};

/**
 * TanStack AIのアダプターをLlmProviderとして使う。
 * TanStack AIはAG-UI形式のイベントを流すので、本文の差分と使用量だけを取り出す。
 */
export function createTanStackLlmProvider(createAdapter: TextAdapterFactory): LlmProvider {
  return {
    async *streamText({ model, system, messages, signal, conversationId }) {
      const abortController = new AbortController();
      const abort = () => abortController.abort(signal?.reason);
      if (signal?.aborted) abort();
      signal?.addEventListener('abort', abort, { once: true });
      try {
        const stream = chat({
          adapter: createAdapter(model),
          messages,
          systemPrompts: system ? [system] : undefined,
          threadId: conversationId ?? crypto.randomUUID(),
          runId: crypto.randomUUID(),
          abortController,
          stream: true,
        }) as AsyncIterable<Chunk>;
        let finished = false;
        for await (const chunk of stream) {
          const event = toEvent(chunk);
          if (!event) continue;
          if (event.type === 'finish') finished = true;
          yield event;
        }
        if (!finished && !signal?.aborted) yield { type: 'finish', usage: null };
      } catch (error) {
        if (signal?.aborted) return;
        if (error instanceof LlmError) throw error;
        throw new LlmError('AIの応答を取得できませんでした。', { cause: error });
      } finally {
        signal?.removeEventListener('abort', abort);
      }
    },
  };
}

function toEvent(chunk: Chunk): LlmStreamEvent | null {
  switch (chunk.type) {
    case 'TEXT_MESSAGE_CONTENT':
      return typeof chunk.delta === 'string' && chunk.delta
        ? { type: 'text-delta', delta: chunk.delta }
        : null;
    case 'RUN_FINISHED':
      return {
        type: 'finish',
        usage: chunk.usage
          ? {
              inputTokens: chunk.usage.promptTokens ?? 0,
              outputTokens: chunk.usage.completionTokens ?? 0,
            }
          : null,
      };
    case 'RUN_ERROR':
      throw new LlmError('AIの応答を取得できませんでした。', {
        cause: chunk.error?.message ?? chunk.message,
      });
    default:
      return null;
  }
}

import { bedrockText, type BedrockConverseModels } from '@tanstack/ai-bedrock';
import { createOpenaiChat } from '@tanstack/ai-openai';
import type { ServerEnv } from '../env';
import type { LlmProvider } from '../services/llm';
import { createTanStackLlmProvider } from './tanstack-provider';

// アダプターはモデルIDを型で絞るが、利用可能モデルは環境変数で決めるため文字列のまま渡す。
type OpenAiModel = Parameters<typeof createOpenaiChat>[0];

/** LLM_PROVIDERに応じた具体実装を返す。新しい接続先はここに足す。 */
export function createLlmProvider(env: ServerEnv): LlmProvider {
  switch (env.LLM_PROVIDER) {
    case 'openai': {
      const apiKey = env.OPENAI_API_KEY;
      if (!apiKey) throw new Error('OPENAI_API_KEYが設定されていません。');
      return createTanStackLlmProvider((model) =>
        createOpenaiChat(model as OpenAiModel, apiKey, { baseURL: env.OPENAI_BASE_URL }),
      );
    }
    case 'bedrock':
      // 認証はAWS SDKの既定の順序（環境変数、ECSタスクロールなど）で解決する。
      return createTanStackLlmProvider((model) =>
        bedrockText(model as BedrockConverseModels, { region: env.AWS_REGION }),
      );
  }
}

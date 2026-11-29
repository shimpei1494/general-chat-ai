import { z } from 'zod';

/**
 * サーバー側の設定。環境変数はここでだけ読み、他のモジュールには検証済みの値を渡す。
 * LLMの接続先はLLM_PROVIDERで切り替える（開発の既定はOpenAI、企業利用ではBedrock等）。
 */
const envSchema = z.object({
  APP_NAME: z.string().min(1).default('General Chat AI'),
  DATABASE_URL: z.string().min(1).optional(),
  LLM_PROVIDER: z.enum(['openai', 'bedrock']).default('openai'),
  OPENAI_API_KEY: z.string().min(1).optional(),
  OPENAI_MODEL: z.string().min(1).optional(),
  AWS_REGION: z.string().min(1).default('ap-northeast-1'),
  AWS_ENDPOINT_URL: z.url().optional(),
});

export type ServerEnv = z.infer<typeof envSchema>;

export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  // 空文字は未設定として扱う（.envに `KEY=` だけ書かれた場合など）。
  const cleaned = Object.fromEntries(
    Object.entries(source).filter(([, value]) => value !== undefined && value !== ''),
  );
  return envSchema.parse(cleaned);
}

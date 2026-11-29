import type { ServerEnv } from './env';

export type HealthReport = {
  status: 'ok';
  app: string;
  llm: { provider: ServerEnv['LLM_PROVIDER']; configured: boolean; models: number };
  awsEndpoint: 'aws' | 'custom';
  checkedAt: string;
};

/** 秘密情報は返さず、設定の有無だけを報告する。 */
export function buildHealthReport(env: ServerEnv, now: Date): HealthReport {
  const credentials = env.LLM_PROVIDER === 'openai' ? Boolean(env.OPENAI_API_KEY) : true;
  return {
    status: 'ok',
    app: env.APP_NAME,
    llm: {
      provider: env.LLM_PROVIDER,
      configured: credentials && env.LLM_MODELS.length > 0,
      models: env.LLM_MODELS.length,
    },
    awsEndpoint: env.AWS_ENDPOINT_URL ? 'custom' : 'aws',
    checkedAt: now.toISOString(),
  };
}

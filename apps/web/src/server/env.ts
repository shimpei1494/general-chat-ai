import { z } from 'zod';

/** カンマ区切りの一覧。空要素と前後の空白は捨てる。 */
const commaList = z
  .string()
  .transform((value) =>
    value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
  )
  .pipe(z.array(z.string().min(1)));

/**
 * サーバー側の設定。環境変数はここでだけ読み、他のモジュールには検証済みの値を渡す。
 * LLMの接続先はLLM_PROVIDERで切り替える（開発の既定はOpenAI、企業利用ではBedrock等）。
 */
const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    APP_NAME: z.string().min(1).default('General Chat AI'),
    DATABASE_URL: z.string().min(1).optional(),
    /** 起動後最初のDB接続でマイグレーションを流すか。 */
    DATABASE_AUTO_MIGRATE: z.stringbool().default(true),
    LLM_PROVIDER: z.enum(['openai', 'bedrock']).default('openai'),
    /** 利用可能モデル（カンマ区切り）。管理画面ができるまでは環境変数で決める。 */
    LLM_MODELS: commaList.default([]),
    /** 既定モデル。省略時はLLM_MODELSの先頭。 */
    LLM_DEFAULT_MODEL: z.string().min(1).optional(),
    /** 会話タイトルの自動付与に使う軽量モデル。省略時は既定モデル。 */
    LLM_TITLE_MODEL: z.string().min(1).optional(),
    OPENAI_API_KEY: z.string().min(1).optional(),
    /** OpenAI互換のゲートウェイやテスト用サーバーへ向けるときだけ設定する。 */
    OPENAI_BASE_URL: z.url().optional(),
    AWS_REGION: z.string().min(1).default('ap-northeast-1'),
    AWS_ENDPOINT_URL: z.url().optional(),
    /** dev: ログインなしの開発ユーザー（本番では拒否）。oidc: 社内IdPでログインする。 */
    AUTH_MODE: z.enum(['dev', 'oidc']).default('dev'),
    /** 利用者がブラウザで開くURL（例: https://chat.example.co.jp）。IdPへ登録するコールバックの元になる。 */
    APP_URL: z.url().optional(),
    /** セッションの署名・暗号化に使う鍵。32文字以上のランダムな文字列。 */
    AUTH_SECRET: z.string().min(32).optional(),
    /** OIDCの発行者URL。末尾に/.well-known/openid-configurationを付けて設定を取りに行く。 */
    OIDC_ISSUER: z.url().optional(),
    OIDC_CLIENT_ID: z.string().min(1).optional(),
    OIDC_CLIENT_SECRET: z.string().min(1).optional(),
    OIDC_SCOPES: commaList.default(['openid', 'profile', 'email']),
    /** IDトークンの中で、所属グループが入るクレーム名。 */
    OIDC_GROUPS_CLAIM: z.string().min(1).default('groups'),
    /** ログイン画面のボタンに出すIdPの名前。 */
    OIDC_PROVIDER_NAME: z.string().min(1).default('社内アカウント'),
    /** 管理者にするIdPのグループ（カンマ区切り。Entra IDならグループのオブジェクトID）。 */
    ADMIN_GROUPS: commaList.default([]),
    /** 管理者にするメールアドレス（カンマ区切り）。グループの準備前の初期セットアップ用。 */
    ADMIN_EMAILS: commaList.default([]),
    /** CopilotKitの外部へのテレメトリ送信。社内向けテンプレートなので既定で止める。 */
    COPILOTKIT_TELEMETRY_DISABLED: z.stringbool().default(true),
  })
  .superRefine((env, ctx) => {
    if (env.AUTH_MODE === 'oidc') {
      for (const key of ['APP_URL', 'AUTH_SECRET', 'OIDC_ISSUER', 'OIDC_CLIENT_ID'] as const) {
        if (!env[key]) {
          ctx.addIssue({
            code: 'custom',
            path: [key],
            message: `AUTH_MODE=oidcでは${key}が必要です。`,
          });
        }
      }
    }
    if (env.LLM_DEFAULT_MODEL && !env.LLM_MODELS.includes(env.LLM_DEFAULT_MODEL)) {
      ctx.addIssue({
        code: 'custom',
        path: ['LLM_DEFAULT_MODEL'],
        message: 'LLM_DEFAULT_MODELはLLM_MODELSに含まれるモデルにしてください。',
      });
    }
  });

export type ServerEnv = z.infer<typeof envSchema>;

export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  // 空文字は未設定として扱う（.envに `KEY=` だけ書かれた場合など）。
  const cleaned = Object.fromEntries(
    Object.entries(source).filter(([, value]) => value !== undefined && value !== ''),
  );
  return envSchema.parse(cleaned);
}

export type ModelSettings = {
  /** 利用可能モデル。 */
  allowed: string[];
  /** 既定モデル。利用可能モデルが空ならnull（チャットは使えない）。 */
  defaultModel: string | null;
  titleModel: string | null;
};

export function modelSettings(env: ServerEnv): ModelSettings {
  const defaultModel = env.LLM_DEFAULT_MODEL ?? env.LLM_MODELS[0] ?? null;
  return {
    allowed: env.LLM_MODELS,
    defaultModel,
    titleModel: env.LLM_TITLE_MODEL ?? defaultModel,
  };
}

/**
 * ライブラリが自分で環境変数を読む設定に、検証済みの値を渡す。
 * CopilotKitはprocess.envのCOPILOTKIT_TELEMETRY_DISABLEDを見るため、ランタイムを作る前に呼ぶ。
 */
export function applyLibraryEnv(env: ServerEnv, target: NodeJS.ProcessEnv = process.env): void {
  target.COPILOTKIT_TELEMETRY_DISABLED = String(env.COPILOTKIT_TELEMETRY_DISABLED);
}

export type OidcSettings = {
  appUrl: string;
  secret: string;
  issuer: string;
  clientId: string;
  clientSecret: string | undefined;
  scopes: string[];
  groupsClaim: string;
  providerName: string;
};

/** AUTH_MODE=oidcの設定。必須項目はparseServerEnvで検証済み。 */
export function oidcSettings(env: ServerEnv): OidcSettings {
  if (!env.APP_URL || !env.AUTH_SECRET || !env.OIDC_ISSUER || !env.OIDC_CLIENT_ID) {
    throw new Error('OIDCの設定が足りません。');
  }
  return {
    appUrl: env.APP_URL,
    secret: env.AUTH_SECRET,
    issuer: env.OIDC_ISSUER,
    clientId: env.OIDC_CLIENT_ID,
    clientSecret: env.OIDC_CLIENT_SECRET,
    scopes: env.OIDC_SCOPES,
    groupsClaim: env.OIDC_GROUPS_CLAIM,
    providerName: env.OIDC_PROVIDER_NAME,
  };
}

import { defineConfig, devices } from '@playwright/test';

// E2EはOpenAIの代わりに偽サーバー（scripts/fake-openai.mjs）へつなぐ。DBは実物を使う。
// 社内IdPでのログイン（tests/e2e-sso）は、E2E_SSO=1のときだけ動かす。
// 先にKeycloakを起動しておく: docker compose --profile auth up -d keycloak
const sso = process.env.E2E_SSO === '1';
const keycloakIssuer =
  process.env.E2E_OIDC_ISSUER ?? 'http://127.0.0.1:8080/realms/general-chat-ai';

const databaseUrl =
  process.env.E2E_DATABASE_URL ??
  process.env.DATABASE_URL ??
  'postgresql://app:app@localhost:5432/general_chat_ai';

const llmEnv = {
  LLM_PROVIDER: 'openai',
  LLM_MODELS: 'fake-large,fake-small',
  LLM_TITLE_MODEL: 'fake-small',
  OPENAI_API_KEY: 'sk-e2e-dummy',
  OPENAI_BASE_URL: 'http://127.0.0.1:4011/v1',
};

export default defineConfig({
  timeout: 30_000,
  use: {
    baseURL: 'http://127.0.0.1:3101',
    trace: 'retain-on-failure',
    // 事前にブラウザが入っている環境では PLAYWRIGHT_CHROMIUM_PATH で指定できる。
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH }
      : {},
  },
  projects: [
    { name: 'chromium', testDir: './tests/e2e', use: { ...devices['Desktop Chrome'] } },
    ...(sso
      ? [
          {
            name: 'sso',
            testDir: './tests/e2e-sso',
            use: { ...devices['Desktop Chrome'], baseURL: 'http://127.0.0.1:3102' },
          },
        ]
      : []),
  ],
  webServer: [
    {
      command: 'node scripts/fake-openai.mjs 4011',
      port: 4011,
      reuseExistingServer: false,
    },
    {
      command: 'npm run start',
      url: 'http://127.0.0.1:3101/api/health',
      reuseExistingServer: false,
      env: {
        PORT: '3101',
        HOST: '127.0.0.1',
        NODE_ENV: 'development',
        DATABASE_URL: databaseUrl,
        ...llmEnv,
      },
    },
    ...(sso
      ? [
          {
            command: 'npm run start',
            url: 'http://127.0.0.1:3102/api/health',
            reuseExistingServer: false,
            env: {
              PORT: '3102',
              HOST: '127.0.0.1',
              // 本番と同じく開発ユーザーを拒否する設定で、社内IdPのログインを確かめる。
              NODE_ENV: 'production',
              DATABASE_URL: databaseUrl,
              ...llmEnv,
              AUTH_MODE: 'oidc',
              APP_URL: 'http://127.0.0.1:3102',
              AUTH_SECRET: 'e2e-only-secret-0123456789abcdef0123456789',
              OIDC_ISSUER: keycloakIssuer,
              OIDC_CLIENT_ID: 'general-chat-ai',
              OIDC_CLIENT_SECRET: 'local-dev-secret',
              OIDC_PROVIDER_NAME: 'Keycloak',
              ADMIN_GROUPS: 'chat-admins',
            },
          },
        ]
      : []),
  ],
});

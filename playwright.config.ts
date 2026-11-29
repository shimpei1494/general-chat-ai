import { defineConfig, devices } from '@playwright/test';

// E2EはOpenAIの代わりに偽サーバー（scripts/fake-openai.mjs）へつなぐ。DBは実物を使う。
const databaseUrl =
  process.env.E2E_DATABASE_URL ??
  process.env.DATABASE_URL ??
  'postgresql://app:app@localhost:5432/general_chat_ai';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30_000,
  use: {
    baseURL: 'http://127.0.0.1:3101',
    trace: 'retain-on-failure',
    // 事前にブラウザが入っている環境では PLAYWRIGHT_CHROMIUM_PATH で指定できる。
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH }
      : {},
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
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
        LLM_PROVIDER: 'openai',
        LLM_MODELS: 'fake-large,fake-small',
        LLM_TITLE_MODEL: 'fake-small',
        OPENAI_API_KEY: 'sk-e2e-dummy',
        OPENAI_BASE_URL: 'http://127.0.0.1:4011/v1',
      },
    },
  ],
});

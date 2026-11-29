# General Chat AI

社内向けAIチャットアプリのテンプレートです。TanStack Startでフロントエンドとバックエンドをまとめて持ち、ローカルではDocker、本番ではAWSで動かすことを目指しています。

現在はフェーズ0（土台づくり）の段階です。左にスレッド一覧、右にチャット欄を置いた画面の骨組み、ヘルスチェックAPI、Docker Compose、Lint・テスト・CIまでがそろっています。チャットの送受信はまだ動きません。

## 構成

| ディレクトリ      | 内容                                                                 |
| ----------------- | -------------------------------------------------------------------- |
| `apps/web`        | TanStack Startのアプリ（画面、Server Functions、APIルート）          |
| `agents/`         | AgentCore Runtimeで動かすエージェント（フェーズ2で追加）             |
| `infra/terraform` | AWS構成のTerraform（現在はproviderと変数のみ）                       |
| `docker/`         | ローカル用のコンテナ定義（AWS Emulator）                             |
| `tests/e2e`       | Playwrightのブラウザテスト                                           |
| `packages/`       | 共有パッケージ。必要になった時点で`apps/web`から切り出す（現在は空） |

npm workspacesのモノレポです。共有パッケージは最初から作らず、DBスキーマやAG-UIの契約などを複数箇所で使うようになったら`packages/`へ移します。

## はじめかた

Node.js 26、npm 12、Dockerを使います。npmは `npm install -g npm@12` で更新してください（Node 26の同梱はnpm 11）。

```sh
npm ci
cp .env.example .env   # OPENAI_API_KEY と LLM_MODELS を設定
docker compose up -d db
npm run db:migrate    # テーブルを作成（スキーマ変更後も実行）
npm run dev
```

[http://localhost:3000](http://localhost:3000) を開きます。[http://localhost:3000/api/health](http://localhost:3000/api/health) で設定状況（APIキーの有無など。値そのものは返さない）を確認できます。

Dockerだけで起動する場合は次のとおりです。

```sh
docker compose up --build -d
```

AWS Emulatorの使い方は[ローカル開発](docs/local-development.md)を参照してください。

## データベース

PostgreSQLにDrizzle ORMでつなぎます。スキーマは`apps/web/src/server/db/schema.ts`、マイグレーションは`apps/web/drizzle/`です。スキーマを変えたら`npm run db:generate -- --name <変更名>`でマイグレーションを作ります。

保存するのはユーザー・会話・メッセージです。メッセージは親を持つ木構造で保存します（[ADR 0001](docs/adr/0001-messages-form-a-tree.md)）。リポジトリのテストは`TEST_DATABASE_URL`を設定したときだけ実DBで動きます（CIでは設定済み）。

## LLMの切り替え

`LLM_PROVIDER`で接続先を選びます。呼び出し側は`LlmProvider`（`apps/web/src/server/services/llm.ts`）だけを使い、具体実装は`apps/web/src/server/llm/`にあります。どちらもTanStack AIのアダプターを使っています。

| `LLM_PROVIDER`   | 必要な設定                                                     |
| ---------------- | -------------------------------------------------------------- |
| `openai`（既定） | `OPENAI_API_KEY`。互換ゲートウェイを使うなら`OPENAI_BASE_URL`  |
| `bedrock`        | `AWS_REGION`。認証はAWS SDKの既定の順序（ECSならタスクロール） |

利用可能モデルは`LLM_MODELS`（カンマ区切り）、既定モデルは`LLM_DEFAULT_MODEL`、会話タイトル用の軽量モデルは`LLM_TITLE_MODEL`で決めます。モデルIDは接続先の表記で書きます（Bedrockなら`apac.anthropic.claude-...`のような推論プロファイルID）。

APIキーなしで画面を試すときは、OpenAIの応答を真似る偽サーバーを使えます。

```sh
npm run fake-openai   # http://127.0.0.1:4010/v1
# .env: OPENAI_API_KEY=sk-dummy / OPENAI_BASE_URL=http://127.0.0.1:4010/v1
```

## 検証

```sh
npm run lint          # 型検査 + Lint
npm run format:check
npm test              # Vitest
npm run build
npm run test:e2e      # Playwright（初回は npx playwright install chromium）
```

`npm run check`でE2E以外をまとめて実行できます。GitHub Actionsでは上記すべてと、Terraformの`fmt`・`validate`を実行します。

## ロードマップ

1. フェーズ0: 土台づくり（このリポジトリの現状）
2. フェーズ1: チャット完成（CopilotKit＋TanStack AIでOpenAIを直接呼ぶ、スレッドの保存、認証）
3. フェーズ2: エージェントとMCP（AgentCore Runtime連携、MCPサーバー管理、generative UI、AWS検証環境）
4. フェーズ3: ChatGPT系機能の追随と管理機能
5. フェーズ4: 本番化と発展機能
6. フェーズ5: テンプレート化

# AGENTS.md

社内向けAIチャットのテンプレート。TanStack Startのフルスタック構成。READMEとdocs/を先に読むこと。

## 方針

- 回答・ドキュメント・コメントは日本語。
- 層は「routes → server functions → services → port（interface）→ 具体実装」。具体実装の組み立ては`apps/web/src/server/dependencies`に集める（フェーズ1で作成）。
- 環境変数は`apps/web/src/server/env.ts`でだけ読み、検証済みの値を渡す。秘密情報をクライアントやログ、APIの応答に出さない。
- LLM・認証・ストレージ・MCPは差し替え可能なportとして扱う。開発の既定LLMはOpenAI、企業利用ではBedrock等に切り替える。
- IaCはTerraform（`infra/terraform`）。CDKは使わない。
- 共有パッケージは必要になるまで`packages/`に作らない。
- 依存のバージョンは固定（exact）で追加する。Node 26とnpm 12を使う（package.jsonのengines・packageManagerで固定。npm 10ではinstallが失敗する）。

## 変更後の確認

`npm run check`（lint、format、test、build）と`npm run test:e2e`。Terraformを変えたら`terraform fmt`と`terraform validate`。

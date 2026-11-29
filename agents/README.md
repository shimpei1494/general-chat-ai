# agents

AgentCore Runtimeで動かすエージェント（方式B）を置く。フェーズ2で追加する。

- AG-UIプロトコルで応答するコンテナ（`POST /invocations`、`GET /ping`、ポート8080）
- ローカルではDocker Composeで同じコンテナを起動し、webから接続する
- 実装はStrands Agents（Python）を第一候補とする

Webアプリ側（方式A）はTanStack Startの中でLLMを直接呼ぶため、このディレクトリに依存しない。

# ローカル開発

## サービスの役割

| サービス       | 起動方法                                          | 用途                                  |
| -------------- | ------------------------------------------------- | ------------------------------------- |
| `db`           | `docker compose up -d db`                         | PostgreSQL 17＋pgvector。ポート5432   |
| `web`          | `npm run dev`、または`docker compose up web`      | TanStack Start。ポート3000            |
| `aws-emulator` | `docker compose --profile aws up -d aws-emulator` | S3・SQSなどの代替。必要なときだけ起動 |

LLMはOpenAI APIを直接呼びます。ローカル用のLLMサーバーは置いていません。

## AWS Emulator

[AWS Emulator](https://docs.aws.amazon.com/emulator/latest/userguide/what-is-service.html)はAWS公式のローカルエミュレーターです。公開イメージがないため、`docker/aws-emulator/Dockerfile`でユーザーガイドの手順どおりにイメージを作ります。Apple siliconでは自動でarm64版を使います。

```sh
mkdir -p ~/.aws/emulator
docker compose --profile aws up -d --build aws-emulator
curl -k https://127.0.0.1:9297/__admin/health
```

起動すると、ホストの`~/.aws/emulator/9297/`に認証情報・設定・CA証明書が書き出されます。ホストで動かすアプリやAWS CLIは、次の環境変数でエミュレーターへ向けます。

```sh
export AWS_ENDPOINT_URL=https://127.0.0.1:9297
export AWS_SHARED_CREDENTIALS_FILE=~/.aws/emulator/9297/credentials
export AWS_CONFIG_FILE=~/.aws/emulator/9297/config
export AWS_CA_BUNDLE=~/.aws/emulator/9297/ca.pem
export NODE_EXTRA_CA_CERTS=~/.aws/emulator/9297/ca.pem
```

ファイル名は起動後に`~/.aws/emulator/9297/`の中身で確認してください。Linuxでは書き出されたファイルの所有者がずれることがあるため、必要に応じて`docker compose run --user "$(id -u):$(id -g)"`で起動します。

注意点:

- IAMポリシーをAWSと同じようには評価しません。権限のテストには使えません。
- 状態はメモリ内だけで、停止すると消えます。バケット等は起動のたびに作り直します。
- Bedrockはモデルを実行せず固定の応答を返します。LLMはOpenAIか実際のBedrockを使います。
- テレメトリは既定で有効なため、Composeでは`EMULATOR_TELEMETRY=off`を設定しています。
- 現時点ではアプリ本体はエミュレーターを使っていません。S3（添付ファイル）やSQSを使うフェーズで接続します。Compose内の`web`から使う場合の証明書設定もそのときに決めます。

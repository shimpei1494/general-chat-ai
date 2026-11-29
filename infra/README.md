# infra

AWSの構成はTerraformで管理する。現時点ではproviderと変数だけを置いており、リソースはまだ作らない。

```sh
cd infra/terraform
terraform init -backend=false
terraform validate
```

フェーズ2でAWS検証環境（VPC、ALB、ECS Fargate、Aurora PostgreSQL、S3、Secrets Manager、AgentCore Runtime）を追加する。stateはS3バックエンドで管理する予定。

provider "aws" {
  region = var.region

  default_tags {
    tags = {
      Project     = var.project
      Environment = var.environment
      ManagedBy   = "terraform"
    }
  }
}

# リソース定義はフェーズ2（AWS検証環境）から追加する。
# 予定: VPC、ALB、ECS Fargate（web）、Aurora PostgreSQL、S3、Secrets Manager、AgentCore Runtime。

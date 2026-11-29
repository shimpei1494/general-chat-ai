terraform {
  required_version = ">= 1.9"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  # 環境ごとのstateはS3バックエンドで管理する（AWS検証環境を作るフェーズ2で設定）。
  # backend "s3" {}
}

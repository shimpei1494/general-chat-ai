variable "project" {
  description = "リソース名とタグに使うプロジェクト名"
  type        = string
  default     = "general-chat-ai"
}

variable "environment" {
  description = "環境名（dev、stg、prodなど）"
  type        = string
  default     = "dev"
}

variable "region" {
  description = "デプロイ先のAWSリージョン"
  type        = string
  default     = "ap-northeast-1"
}

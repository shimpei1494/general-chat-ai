import type { ResponseStatus } from './conversation-repository';

/** AIの回答1回分の使用量。本文やメールアドレスは含めない。 */
export type UsageEntry = {
  userId: string;
  conversationId: string;
  model: string;
  /** response: 回答、title: 会話タイトルの自動付与 */
  purpose: 'response' | 'title';
  inputTokens: number | null;
  outputTokens: number | null;
  status: ResponseStatus;
};

/** 使用量の記録先（port）。フェーズ1はJSONログ（CloudWatch Logsで集計する）。 */
export interface UsageRecorder {
  record(entry: UsageEntry): void;
}

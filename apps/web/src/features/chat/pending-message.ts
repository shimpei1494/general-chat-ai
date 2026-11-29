/**
 * 新しいチャットで最初に送った発言を、会話を作って画面を移った先へ渡す。
 * 画面内の一時的な受け渡しなので保存はしない。
 */
const pending = new Map<string, string>();

export function setPendingMessage(conversationId: string, text: string): void {
  pending.set(conversationId, text);
}

export function takePendingMessage(conversationId: string): string | undefined {
  const text = pending.get(conversationId);
  pending.delete(conversationId);
  return text;
}

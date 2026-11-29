/** 利用者に見せてよい文言を持つ失敗。それ以外の例外は一般的な文言に置き換えて返す。 */
export class PublicError extends Error {
  constructor(
    message: string,
    readonly kind: 'invalid' | 'not-found' | 'unavailable' = 'invalid',
  ) {
    super(message);
    this.name = 'PublicError';
  }
}

export function publicMessage(error: unknown): string {
  if (error instanceof PublicError) return error.message;
  return '処理に失敗しました。時間をおいてもう一度お試しください。';
}

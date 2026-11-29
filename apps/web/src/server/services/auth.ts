/**
 * 認証（port）。リクエストからログイン中の人を割り出す。
 * 具体実装はserver/auth（フェーズ1は開発ユーザーのみ。社内IdPのログインは次の段階で追加）。
 */

export type Identity = {
  /** IdPのsubject。ユーザーの作成・照合に使う。 */
  externalId: string;
  email: string | null;
  name: string | null;
};

export interface Authenticator {
  /** ログインしていなければnull。 */
  authenticate(request: Request): Promise<Identity | null>;
}

/** 利用者に見せてよい理由付きの、認証・認可の失敗。 */
export class AuthError extends Error {
  constructor(
    message: string,
    readonly status: 401 | 403 = 401,
  ) {
    super(message);
    this.name = 'AuthError';
  }
}

/**
 * 認証（port）。リクエストからログイン中の人を割り出す。
 * 具体実装はserver/auth（開発ユーザーと、社内IdPのOIDC）。
 */

export type Identity = {
  /** IdPのsubjectから作る、ユーザーの作成・照合に使う値。 */
  externalId: string;
  email: string | null;
  name: string | null;
  /** 管理者か。ログインのたびにIdPのグループから決め、DBには保存しない。 */
  isAdmin: boolean;
};

export interface Authenticator {
  /** ログインしていなければnull。 */
  authenticate(request: Request): Promise<Identity | null>;
  /**
   * ログイン画面からの開始・IdPからの戻り・ログアウトなど、/api/auth/* の処理。
   * ログイン操作のない方式（開発ユーザー）ではnull。
   */
  readonly login: {
    providerName: string;
    handle(request: Request): Promise<Response>;
  } | null;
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

export type AdminRule = {
  /** 管理者にするIdPのグループ。 */
  groups: string[];
  /** 管理者にするメールアドレス（初期セットアップ用）。大文字小文字は区別しない。 */
  emails: string[];
};

/** IdPのグループかメールアドレスで管理者かを決める（ADR 0002）。 */
export function isAdmin(
  person: { groups: string[]; email: string | null },
  rule: AdminRule,
): boolean {
  if (person.groups.some((group) => rule.groups.includes(group))) return true;
  const email = person.email?.toLowerCase();
  return Boolean(email && rule.emails.some((item) => item.toLowerCase() === email));
}

/**
 * IDトークンのクレームから所属グループを取り出す。
 * IdPによって配列・カンマ区切りの文字列・未設定がありうるので、文字列の配列にそろえる。
 */
export function readGroups(claims: Record<string, unknown>, claimName: string): string[] {
  const value = claims[claimName];
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === 'string');
  if (typeof value === 'string') {
    return value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

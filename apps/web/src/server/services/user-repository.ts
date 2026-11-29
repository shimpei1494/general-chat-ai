/** ユーザーの保存先（port）。具体実装はserver/db。 */

export type UserRecord = {
  id: string;
  externalId: string;
  email: string | null;
  name: string | null;
};

export interface UserRepository {
  /** 初回ログインで作成し、以後はメール・名前を最新にする。 */
  upsertByExternalId(input: {
    externalId: string;
    email: string | null;
    name: string | null;
  }): Promise<UserRecord>;
}

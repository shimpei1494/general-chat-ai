import { AuthError, type Authenticator, type Identity } from '../services/auth';

export const DEV_USER: Identity = {
  externalId: 'dev-user',
  email: 'dev@localhost',
  name: '開発ユーザー',
  // ローカルで管理者向けの機能も試せるよう、開発ユーザーは管理者にする。
  isAdmin: true,
};

/**
 * IdPのないローカル開発で使う固定の開発ユーザー。
 * 本番（NODE_ENV=production）では誤って全員が同じユーザーになるのを防ぐため拒否する。
 */
export function createDevAuthenticator(options: { production: boolean }): Authenticator {
  return {
    login: null,
    async authenticate() {
      if (options.production) {
        throw new AuthError(
          '本番環境では開発ユーザーを使えません。認証の設定を確認してください。',
          403,
        );
      }
      return DEV_USER;
    },
  };
}

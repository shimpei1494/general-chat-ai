import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { genericOAuth } from 'better-auth/plugins/generic-oauth';
import { and, desc, eq } from 'drizzle-orm';
import type { Database } from '../db/client';
import { authAccounts, authSessions, authUsers, authVerifications } from '../db/schema';
import type { OidcSettings } from '../env';
import { type AdminRule, type Authenticator, isAdmin, readGroups } from '../services/auth';

/** Better Authに登録するIdPのID。コールバックURLは {APP_URL}/api/auth/callback/oidc。 */
export const OIDC_PROVIDER_ID = 'oidc';

/**
 * 社内IdPでのログイン（OIDC、ADR 0002）。Entra ID・Okta・Google Workspace・Cognito・Keycloakなどを
 * 発行者URLの差し替えだけで使う。ログイン状態はBetter AuthのDBセッションに置く。
 */
export function createOidcAuthenticator(deps: {
  db: Database;
  settings: OidcSettings;
  admins: AdminRule;
}): Authenticator {
  const { db, settings, admins } = deps;
  const auth = betterAuth({
    appName: 'General Chat AI',
    baseURL: settings.appUrl,
    basePath: '/api/auth',
    secret: settings.secret,
    trustedOrigins: [settings.appUrl],
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema: {
        user: authUsers,
        session: authSessions,
        account: authAccounts,
        verification: authVerifications,
      },
    }),
    // ALBなどのリバースプロキシ越しに、ログイン試行の回数制限を利用者のIPごとに数える。
    advanced: { ipAddress: { ipAddressHeaders: ['x-forwarded-for'] } },
    // 外部への利用統計の送信はしない。
    telemetry: { enabled: false },
    // メール・パスワードのログインは使わない（IdPだけ）。
    emailAndPassword: { enabled: false },
    // アクセストークン・リフレッシュトークンはAUTH_SECRETで暗号化して保存する。
    account: { encryptOAuthTokens: true },
    plugins: [
      genericOAuth({
        config: [
          {
            providerId: OIDC_PROVIDER_ID,
            name: settings.providerName,
            discoveryUrl: `${settings.issuer.replace(/\/$/, '')}/.well-known/openid-configuration`,
            // 管理者判定にIDトークンのクレームを使うため、署名を検証できるIdPだけを受け付ける。
            requireIdTokenVerification: true,
            clientId: settings.clientId,
            clientSecret: settings.clientSecret,
            scopes: settings.scopes,
            pkce: true,
            // ログインのたびに名前・メールをIdPの最新に合わせる。
            overrideUserInfo: true,
          },
        ],
      }),
    ],
  });

  return {
    login: {
      providerName: settings.providerName,
      handle: (request) => auth.handler(request),
    },
    async authenticate(request) {
      const session = await auth.api.getSession({ headers: request.headers });
      if (!session) return null;
      // IdPのsubjectと、最後のログインで受け取った（署名検証済みの）IDトークン。
      const [account] = await db
        .select({ subject: authAccounts.accountId, idToken: authAccounts.idToken })
        .from(authAccounts)
        .where(
          and(
            eq(authAccounts.userId, session.user.id),
            eq(authAccounts.providerId, OIDC_PROVIDER_ID),
          ),
        )
        .orderBy(desc(authAccounts.updatedAt))
        .limit(1);
      if (!account) return null;
      const claims = account.idToken ? decodeJwtPayload(account.idToken) : {};
      const email = session.user.email || null;
      return {
        externalId: `oidc:${account.subject}`,
        email,
        name: session.user.name || null,
        isAdmin: isAdmin({ groups: readGroups(claims, settings.groupsClaim), email }, admins),
      };
    },
  };
}

/** 保存済みのIDトークンの中身を読む。署名はログイン時にBetter Authが検証している。 */
export function decodeJwtPayload(token: string): Record<string, unknown> {
  const payload = token.split('.')[1];
  if (!payload) return {};
  try {
    const parsed: unknown = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

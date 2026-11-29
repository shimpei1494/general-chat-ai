import path from 'node:path';
import { createDevAuthenticator } from '../auth/dev-authenticator';
import { createOidcAuthenticator } from '../auth/oidc-authenticator';
import { createDatabase, type Database, migrateDatabase } from '../db/client';
import { createConversationRepository } from '../db/conversation-repository';
import { createUserRepository } from '../db/user-repository';
import {
  applyLibraryEnv,
  modelSettings,
  oidcSettings,
  parseServerEnv,
  type ServerEnv,
} from '../env';
import { createLlmProvider } from '../llm/providers';
import { createJsonUsageRecorder } from '../logging/json-usage-recorder';
import { AuthError, type Authenticator } from '../services/auth';
import { createChatService } from '../services/chat';
import { createConversationService } from '../services/conversations';
import { PublicError } from '../services/errors';
import type { UserRecord } from '../services/user-repository';

/**
 * 具体実装の組み立て場所。LLM・認証・保存先の差し替えはここで行う。
 * 最初に使われたときに組み立てる（import しただけでは接続や秘密情報の読み込みをしない）。
 */
let app: ReturnType<typeof build> | undefined;

async function build(env: ServerEnv) {
  if (!env.DATABASE_URL) throw new Error('DATABASE_URLが設定されていません。');
  applyLibraryEnv(env);
  const database = createDatabase(env.DATABASE_URL);
  if (env.DATABASE_AUTO_MIGRATE) {
    await migrateDatabase(database.pool, path.resolve(process.cwd(), 'drizzle'));
  }
  const conversations = createConversationRepository(database.db);
  const users = createUserRepository(database.db);
  const models = modelSettings(env);
  const authenticator = createAuthenticator(env, database.db);

  let chat: ReturnType<typeof createChatService> | undefined;
  return {
    env,
    models,
    users,
    authenticator,
    conversations: createConversationService({ conversations, models }),
    /** LLMの設定不足はチャットを使うときにだけ知らせる（一覧の表示などは動かす）。 */
    chat() {
      chat ??= createChatService({
        conversations,
        llm: createLlmProvider(env),
        models,
        usage: createJsonUsageRecorder(),
      });
      return chat;
    },
  };
}

function createAuthenticator(env: ServerEnv, db: Database): Authenticator {
  switch (env.AUTH_MODE) {
    case 'dev':
      return createDevAuthenticator({ production: env.NODE_ENV === 'production' });
    case 'oidc':
      return createOidcAuthenticator({
        db,
        settings: oidcSettings(env),
        admins: { groups: env.ADMIN_GROUPS, emails: env.ADMIN_EMAILS },
      });
  }
}

export function getApp() {
  app ??= build(parseServerEnv(process.env)).catch((error: unknown) => {
    app = undefined; // DBが起動前だった場合などに、次のリクエストでやり直せるようにする
    throw error;
  });
  return app;
}

/** ログイン中のユーザー。管理者かどうかはリクエストごとに認証から受け取る（DBには持たない）。 */
export type CurrentUser = UserRecord & { isAdmin: boolean };

const resolvedUsers = new WeakMap<Request, Promise<CurrentUser>>();

/** ログイン中のユーザーを返す。初回ログインならユーザーを作る。 */
export function requireUser(request: Request): Promise<CurrentUser> {
  let user = resolvedUsers.get(request);
  if (!user) {
    user = (async () => {
      const { authenticator, users } = await getApp();
      const identity = await authenticator.authenticate(request);
      if (!identity) throw new AuthError('ログインしてください。');
      const user = await users.upsertByExternalId(identity);
      return { ...user, isAdmin: identity.isAdmin };
    })();
    resolvedUsers.set(request, user);
  }
  return user;
}

export { AuthError, PublicError };

/** ログイン中ならそのユーザー、ログインしていなければnull（ログイン画面へ送るかの判断に使う）。 */
export async function findCurrentUser(request: Request): Promise<CurrentUser | null> {
  try {
    return await requireUser(request);
  } catch (error) {
    if (error instanceof AuthError && error.status === 401) return null;
    throw error;
  }
}

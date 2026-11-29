import path from 'node:path';
import { createDevAuthenticator } from '../auth/dev-authenticator';
import { createDatabase, migrateDatabase } from '../db/client';
import { createConversationRepository } from '../db/conversation-repository';
import { createUserRepository } from '../db/user-repository';
import { applyLibraryEnv, modelSettings, parseServerEnv, type ServerEnv } from '../env';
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
  const authenticator = createAuthenticator(env);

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

function createAuthenticator(env: ServerEnv): Authenticator {
  switch (env.AUTH_MODE) {
    case 'dev':
      return createDevAuthenticator({ production: env.NODE_ENV === 'production' });
  }
}

export function getApp() {
  app ??= build(parseServerEnv(process.env)).catch((error: unknown) => {
    app = undefined; // DBが起動前だった場合などに、次のリクエストでやり直せるようにする
    throw error;
  });
  return app;
}

const resolvedUsers = new WeakMap<Request, Promise<UserRecord>>();

/** ログイン中のユーザーを返す。初回ログインならユーザーを作る。 */
export function requireUser(request: Request): Promise<UserRecord> {
  let user = resolvedUsers.get(request);
  if (!user) {
    user = (async () => {
      const { authenticator, users } = await getApp();
      const identity = await authenticator.authenticate(request);
      if (!identity) throw new AuthError('ログインしてください。');
      return users.upsertByExternalId(identity);
    })();
    resolvedUsers.set(request, user);
  }
  return user;
}

export { AuthError, PublicError };

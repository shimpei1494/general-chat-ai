import { sql } from 'drizzle-orm';
import type { UserRepository } from '../services/user-repository';
import type { Database } from './client';
import { users } from './schema';

export function createUserRepository(db: Database): UserRepository {
  return {
    async upsertByExternalId({ externalId, email, name }) {
      const [row] = await db
        .insert(users)
        .values({ externalId, email, name })
        .onConflictDoUpdate({
          target: users.externalId,
          set: { email, name, updatedAt: sql`now()` },
        })
        .returning({
          id: users.id,
          externalId: users.externalId,
          email: users.email,
          name: users.name,
        });
      if (!row) throw new Error('ユーザーを保存できませんでした。');
      return row;
    },
  };
}

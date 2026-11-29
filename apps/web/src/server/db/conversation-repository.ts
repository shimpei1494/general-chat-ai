import { and, desc, eq, ilike, isNotNull, isNull, sql } from 'drizzle-orm';
import type {
  ConversationRecord,
  ConversationRepository,
  MessageRecord,
} from '../services/conversation-repository';
import type { Database } from './client';
import { conversations, messages } from './schema';

const summaryColumns = {
  id: conversations.id,
  title: conversations.title,
  updatedAt: conversations.updatedAt,
};

/** LIKEの特殊文字を文字として扱う。 */
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

export function createConversationRepository(db: Database): ConversationRepository {
  return {
    async create({ userId, model }) {
      const [row] = await db.insert(conversations).values({ userId, model }).returning();
      return row as ConversationRecord;
    },

    async findForUser(userId, conversationId) {
      const [row] = await db
        .select()
        .from(conversations)
        .where(and(eq(conversations.id, conversationId), eq(conversations.userId, userId)));
      return row ?? null;
    },

    async listForUser(userId, { titleQuery, limit }) {
      const query = titleQuery?.trim();
      return db
        .select(summaryColumns)
        .from(conversations)
        .where(
          and(
            eq(conversations.userId, userId),
            // 発言がまだない会話（送信前に失敗した・画面を離れたなど）は一覧に出さない。
            isNotNull(conversations.currentMessageId),
            query ? ilike(conversations.title, `%${escapeLike(query)}%`) : undefined,
          ),
        )
        .orderBy(desc(conversations.updatedAt), desc(conversations.id))
        .limit(limit);
    },

    async rename(userId, conversationId, title) {
      const rows = await db
        .update(conversations)
        .set({ title, titleSetByUser: true })
        .where(and(eq(conversations.id, conversationId), eq(conversations.userId, userId)))
        .returning({ id: conversations.id });
      return rows.length > 0;
    },

    async setAutoTitle(conversationId, title) {
      await db
        .update(conversations)
        .set({ title })
        .where(
          and(
            eq(conversations.id, conversationId),
            eq(conversations.titleSetByUser, false),
            isNull(conversations.title),
          ),
        );
    },

    async setModel(userId, conversationId, model) {
      const rows = await db
        .update(conversations)
        .set({ model })
        .where(and(eq(conversations.id, conversationId), eq(conversations.userId, userId)))
        .returning({ id: conversations.id });
      return rows.length > 0;
    },

    async delete(userId, conversationId) {
      const rows = await db
        .delete(conversations)
        .where(and(eq(conversations.id, conversationId), eq(conversations.userId, userId)))
        .returning({ id: conversations.id });
      return rows.length > 0;
    },

    async findMessage(messageId) {
      const [row] = await db.select().from(messages).where(eq(messages.id, messageId));
      return row ?? null;
    },

    async getBranch(conversationId, leafMessageId) {
      // 末端から親へたどり、古い順に並べ直す。
      const result = await db.execute<{
        id: string;
        conversation_id: string;
        parent_id: string | null;
        role: MessageRecord['role'];
        content: string;
        model: string | null;
        status: MessageRecord['status'];
        created_at: Date | string;
        depth: number;
      }>(sql`
        with recursive branch as (
          select m.*, 0 as depth from ${messages} m
          where m.id = ${leafMessageId} and m.conversation_id = ${conversationId}
          union all
          select p.*, b.depth + 1 from ${messages} p
          join branch b on p.id = b.parent_id
          where p.conversation_id = ${conversationId}
        )
        select * from branch order by depth desc
      `);
      return result.rows.map((row) => ({
        id: row.id,
        conversationId: row.conversation_id,
        parentId: row.parent_id,
        role: row.role,
        content: row.content,
        model: row.model,
        status: row.status,
        createdAt: new Date(row.created_at),
      }));
    },

    async appendMessage(message) {
      return db.transaction(async (tx) => {
        const [row] = await tx
          .insert(messages)
          .values({ ...message, model: message.model ?? null, status: message.status ?? null })
          .returning();
        await tx
          .update(conversations)
          .set({ currentMessageId: message.id, updatedAt: sql`now()` })
          .where(eq(conversations.id, message.conversationId));
        return row as MessageRecord;
      });
    },
  };
}

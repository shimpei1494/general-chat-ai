import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  boolean,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

export const messageRole = pgEnum('message_role', ['user', 'assistant']);
export const responseStatus = pgEnum('response_status', ['completed', 'stopped', 'failed']);

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** IdPのsubject。開発ユーザーは固定値。 */
  externalId: text('external_id').notNull().unique(),
  email: text('email'),
  name: text('name'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const conversations = pgTable(
  'conversations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title'),
    titleSetByUser: boolean('title_set_by_user').notNull().default(false),
    model: text('model'),
    // 循環参照を避けるため外部キーは張らない。会話の削除でメッセージごと消える。
    currentMessageId: text('current_message_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('conversations_user_updated_idx').on(table.userId, table.updatedAt.desc())],
);

export const messages = pgTable(
  'messages',
  {
    // ユーザーの発言は画面側で採番したIDをそのまま使う（AG-UIのメッセージIDと揃える）。
    id: text('id').primaryKey(),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    parentId: text('parent_id').references((): AnyPgColumn => messages.id, {
      onDelete: 'cascade',
    }),
    role: messageRole('role').notNull(),
    content: text('content').notNull(),
    model: text('model'),
    status: responseStatus('status'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(sql`clock_timestamp()`),
  },
  (table) => [
    index('messages_conversation_idx').on(table.conversationId),
    index('messages_parent_idx').on(table.parentId),
  ],
);

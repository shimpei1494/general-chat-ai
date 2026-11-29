import type {
  ConversationRecord,
  ConversationRepository,
  MessageRecord,
} from '../services/conversation-repository';

/** サービスのテスト用。PostgreSQL実装と同じ約束（持ち主だけ・枝は古い順）を守る。 */
export function createInMemoryConversations(): ConversationRepository & {
  messages: Map<string, MessageRecord>;
  conversations: Map<string, ConversationRecord>;
} {
  const conversations = new Map<string, ConversationRecord>();
  const messages = new Map<string, MessageRecord>();
  let clock = 0;
  const tick = () => new Date(Date.UTC(2026, 10, 29) + clock++ * 1000);
  const owned = (userId: string, id: string) => {
    const conversation = conversations.get(id);
    return conversation && conversation.userId === userId ? conversation : null;
  };

  return {
    conversations,
    messages,
    async create({ userId, model }) {
      const now = tick();
      const record: ConversationRecord = {
        id: crypto.randomUUID(),
        userId,
        title: null,
        titleSetByUser: false,
        model,
        currentMessageId: null,
        createdAt: now,
        updatedAt: now,
      };
      conversations.set(record.id, record);
      return { ...record };
    },
    async findForUser(userId, id) {
      const conversation = owned(userId, id);
      return conversation ? { ...conversation } : null;
    },
    async listForUser(userId, { titleQuery, limit }) {
      return [...conversations.values()]
        .filter((c) => c.userId === userId && c.currentMessageId !== null)
        .filter(
          (c) => !titleQuery || (c.title ?? '').toLowerCase().includes(titleQuery.toLowerCase()),
        )
        .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
        .slice(0, limit)
        .map(({ id, title, updatedAt }) => ({ id, title, updatedAt }));
    },
    async rename(userId, id, title) {
      const conversation = owned(userId, id);
      if (!conversation) return false;
      Object.assign(conversation, { title, titleSetByUser: true });
      return true;
    },
    async setAutoTitle(id, title) {
      const conversation = conversations.get(id);
      if (conversation && !conversation.titleSetByUser && !conversation.title)
        conversation.title = title;
    },
    async setModel(userId, id, model) {
      const conversation = owned(userId, id);
      if (!conversation) return false;
      conversation.model = model;
      return true;
    },
    async delete(userId, id) {
      if (!owned(userId, id)) return false;
      conversations.delete(id);
      for (const [key, message] of messages)
        if (message.conversationId === id) messages.delete(key);
      return true;
    },
    async findMessage(id) {
      const message = messages.get(id);
      return message ? { ...message } : null;
    },
    async getBranch(conversationId, leafId) {
      const branch: MessageRecord[] = [];
      let current = messages.get(leafId);
      while (current && current.conversationId === conversationId) {
        branch.unshift({ ...current });
        current = current.parentId ? messages.get(current.parentId) : undefined;
      }
      return branch;
    },
    async appendMessage(input) {
      if (messages.has(input.id)) throw new Error('duplicate message id');
      const record: MessageRecord = {
        ...input,
        model: input.model ?? null,
        status: input.status ?? null,
        createdAt: tick(),
      };
      messages.set(record.id, record);
      const conversation = conversations.get(input.conversationId);
      if (conversation)
        Object.assign(conversation, { currentMessageId: input.id, updatedAt: tick() });
      return { ...record };
    },
  };
}

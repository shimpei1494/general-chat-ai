import type { ModelSettings } from '../env';
import type {
  ConversationRepository,
  ConversationSummary,
  MessageRecord,
} from './conversation-repository';
import { PublicError } from './errors';
import { resolveModel } from './models';

export const TITLE_MAX_LENGTH = 100;

export type ConversationView = {
  id: string;
  title: string | null;
  /** この会話で次に使うモデル。 */
  model: string;
  /** 選んでいたモデルが利用可能モデルから外れていたら、そのモデル名。 */
  replacedModel: string | null;
  /** 選んでいる枝。古い順。 */
  messages: MessageRecord[];
};

/** 会話の一覧・表示・名前変更・削除。すべて持ち主本人の会話だけを扱う。 */
export function createConversationService(deps: {
  conversations: ConversationRepository;
  models: ModelSettings;
}) {
  const { conversations, models } = deps;

  async function requireConversation(userId: string, conversationId: string) {
    const conversation = await conversations.findForUser(userId, conversationId);
    if (!conversation) throw new PublicError('会話が見つかりません。', 'not-found');
    return conversation;
  }

  return {
    list(userId: string, titleQuery?: string): Promise<ConversationSummary[]> {
      return conversations.listForUser(userId, { titleQuery, limit: 100 });
    },

    async create(userId: string, model?: string): Promise<{ id: string }> {
      const { model: resolved } = resolveModel(models, model);
      const conversation = await conversations.create({ userId, model: resolved });
      return { id: conversation.id };
    },

    async get(userId: string, conversationId: string): Promise<ConversationView> {
      const conversation = await requireConversation(userId, conversationId);
      const { model, replaced } = resolveModel(models, conversation.model);
      if (replaced) await conversations.setModel(userId, conversationId, model);
      const messages = conversation.currentMessageId
        ? await conversations.getBranch(conversationId, conversation.currentMessageId)
        : [];
      return {
        id: conversation.id,
        title: conversation.title,
        model,
        replacedModel: replaced,
        messages,
      };
    },

    async rename(userId: string, conversationId: string, title: string): Promise<void> {
      const trimmed = title.trim();
      if (!trimmed || trimmed.length > TITLE_MAX_LENGTH) {
        throw new PublicError(`タイトルは1〜${TITLE_MAX_LENGTH}文字で入力してください。`);
      }
      if (!(await conversations.rename(userId, conversationId, trimmed))) {
        throw new PublicError('会話が見つかりません。', 'not-found');
      }
    },

    async setModel(userId: string, conversationId: string, model: string): Promise<void> {
      if (!models.allowed.includes(model)) throw new PublicError('このモデルは使えません。');
      if (!(await conversations.setModel(userId, conversationId, model))) {
        throw new PublicError('会話が見つかりません。', 'not-found');
      }
    },

    async delete(userId: string, conversationId: string): Promise<void> {
      if (!(await conversations.delete(userId, conversationId))) {
        throw new PublicError('会話が見つかりません。', 'not-found');
      }
    },
  };
}

export type ConversationService = ReturnType<typeof createConversationService>;

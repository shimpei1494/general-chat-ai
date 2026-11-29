import type { ModelSettings } from '../env';
import type {
  ConversationRecord,
  ConversationRepository,
  MessageRecord,
  ResponseStatus,
} from './conversation-repository';
import { PublicError } from './errors';
import { generateText, LlmError, type LlmMessage, type LlmProvider, type LlmUsage } from './llm';
import { resolveModel } from './models';
import type { UsageRecorder } from './usage';

export const MESSAGE_MAX_LENGTH = 32_000;
const TITLE_TIMEOUT_MS = 15_000;
/** 回答の後、一覧にタイトルを出すためにタイトル生成を待つ上限。超えても生成は裏で続く。 */
const TITLE_WAIT_MS = 3_000;
const TITLE_PROMPT =
  '利用者の最初の発言から、会話の内容を表す短いタイトルを日本語で1つだけ返してください。' +
  '20文字程度にし、引用符・記号・説明は付けないでください。';

export type ChatTurnRequest = {
  userId: string;
  conversationId: string;
  /**
   * 画面に出ている枝の最後のメッセージ（ユーザーの発言）。
   * 保存済みのIDなら「再生成」、新しいIDなら「新しい発言」（編集もこれで、同じ親の下に枝が増える）。
   */
  userMessage: { id: string; content: string };
  /** 画面でuserMessageの直前にあるメッセージのID。会話の最初ならnull。 */
  parentId: string | null;
  model?: string | null;
  signal: AbortSignal;
};

export type ChatTurnEvent =
  | { type: 'started'; assistantMessageId: string; model: string }
  | { type: 'delta'; text: string }
  | { type: 'finished'; status: ResponseStatus; errorMessage?: string };

export type ChatServiceDeps = {
  conversations: ConversationRepository;
  llm: LlmProvider;
  models: ModelSettings;
  usage: UsageRecorder;
  newId?: () => string;
  /** タイトル生成の失敗など、利用者には見せない問題の記録先。 */
  logError?: (message: string, error: unknown) => void;
};

/**
 * 1回のやり取り（ユーザーの発言→AIの回答）を進める。
 * 履歴は画面から送られた内容ではなく、保存済みの枝から組み立てる。
 */
export function createChatService(deps: ChatServiceDeps) {
  const { conversations, llm, models, usage } = deps;
  const newId = deps.newId ?? (() => crypto.randomUUID());
  const logError = deps.logError ?? ((message, error) => console.error(message, error));

  async function prepare(request: ChatTurnRequest) {
    const conversation = await conversations.findForUser(request.userId, request.conversationId);
    if (!conversation) throw new PublicError('会話が見つかりません。', 'not-found');

    const { model } = resolveModel(models, request.model ?? conversation.model);
    if (model !== conversation.model) {
      await conversations.setModel(request.userId, conversation.id, model);
    }

    const existing = await conversations.findMessage(request.userMessage.id);
    let userMessage: MessageRecord;
    if (existing) {
      // 再生成: 保存済みのユーザー発言に新しい回答を付ける。
      if (existing.conversationId !== conversation.id || existing.role !== 'user') {
        throw new PublicError('再生成するメッセージが見つかりません。');
      }
      userMessage = existing;
    } else {
      const content = request.userMessage.content.trim();
      if (!content) throw new PublicError('メッセージを入力してください。');
      if (content.length > MESSAGE_MAX_LENGTH) {
        throw new PublicError(`メッセージは${MESSAGE_MAX_LENGTH}文字以内にしてください。`);
      }
      if (request.parentId) {
        const parent = await conversations.findMessage(request.parentId);
        if (!parent || parent.conversationId !== conversation.id || parent.role !== 'assistant') {
          throw new PublicError('会話の流れが変わりました。画面を再読み込みしてください。');
        }
      }
      userMessage = await conversations.appendMessage({
        id: request.userMessage.id,
        conversationId: conversation.id,
        parentId: request.parentId,
        role: 'user',
        content,
      });
    }

    const branch = await conversations.getBranch(conversation.id, userMessage.id);
    const history: LlmMessage[] = branch
      .filter((message) => message.content.length > 0)
      .map((message) => ({ role: message.role, content: message.content }));
    return { conversation, model, userMessage, history };
  }

  async function generateTitle(
    conversation: ConversationRecord,
    userId: string,
    firstMessage: string,
  ): Promise<void> {
    const model = models.titleModel;
    if (!model) return;
    const signal = AbortSignal.timeout(TITLE_TIMEOUT_MS);
    let status: ResponseStatus = 'completed';
    let tokens: LlmUsage | null = null;
    try {
      const result = await generateText(llm, {
        model,
        system: TITLE_PROMPT,
        messages: [{ role: 'user', content: firstMessage.slice(0, 2_000) }],
        signal,
        conversationId: conversation.id,
      });
      tokens = result.usage;
      const title = cleanTitle(result.text);
      if (title) await conversations.setAutoTitle(conversation.id, title);
    } catch (error) {
      status = 'failed';
      logError('会話タイトルを付けられませんでした。', error);
    } finally {
      usage.record({
        userId,
        conversationId: conversation.id,
        model,
        purpose: 'title',
        inputTokens: tokens?.inputTokens ?? null,
        outputTokens: tokens?.outputTokens ?? null,
        status,
      });
    }
  }

  return {
    /** 準備（会話の確認・発言の保存）で失敗したらPublicErrorを投げる。開始後の失敗はfinishedで返す。 */
    async *runTurn(request: ChatTurnRequest): AsyncGenerator<ChatTurnEvent> {
      const { conversation, model, userMessage, history } = await prepare(request);
      const assistantMessageId = newId();
      yield { type: 'started', assistantMessageId, model };

      const titlePromise =
        !conversation.title && !conversation.titleSetByUser && userMessage.parentId === null
          ? generateTitle(conversation, request.userId, userMessage.content)
          : Promise.resolve();

      let content = '';
      let tokens: LlmUsage | null = null;
      let status: ResponseStatus = 'completed';
      let errorMessage: string | undefined;
      try {
        for await (const event of llm.streamText({
          model,
          messages: history,
          signal: request.signal,
          conversationId: conversation.id,
        })) {
          if (event.type === 'text-delta') {
            content += event.delta;
            yield { type: 'delta', text: event.delta };
          } else {
            tokens = event.usage;
          }
        }
        if (request.signal.aborted) status = 'stopped';
      } catch (error) {
        if (request.signal.aborted) {
          status = 'stopped';
        } else {
          status = 'failed';
          errorMessage =
            error instanceof LlmError ? error.message : 'AIの応答を取得できませんでした。';
          logError('AIの応答に失敗しました。', error instanceof LlmError ? error.cause : error);
        }
      }

      // 停止・失敗でも途中までの内容は残す。
      await conversations.appendMessage({
        id: assistantMessageId,
        conversationId: conversation.id,
        parentId: userMessage.id,
        role: 'assistant',
        content,
        model,
        status,
      });
      usage.record({
        userId: request.userId,
        conversationId: conversation.id,
        model,
        purpose: 'response',
        inputTokens: tokens?.inputTokens ?? null,
        outputTokens: tokens?.outputTokens ?? null,
        status,
      });
      if (status !== 'stopped') {
        await Promise.race([
          titlePromise,
          new Promise((resolve) => setTimeout(resolve, TITLE_WAIT_MS)),
        ]);
      }
      yield { type: 'finished', status, errorMessage };
    },
  };
}

export type ChatService = ReturnType<typeof createChatService>;

export function cleanTitle(text: string): string {
  return text
    .replace(/^(タイトル[:：]\s*)/u, '')
    .replace(/["'「」『』【】]/gu, '')
    .replace(/\s+/gu, ' ')
    .trim()
    .slice(0, 40);
}

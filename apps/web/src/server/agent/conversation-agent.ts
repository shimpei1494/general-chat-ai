import { AbstractAgent, type BaseEvent, EventType, type RunAgentInput } from '@ag-ui/client';
import { Observable } from 'rxjs';
import type { ChatService } from '../services/chat';
import { publicMessage } from '../services/errors';

/** 画面から送られたforwardedPropsのうち、このエージェントが読むもの。 */
type ForwardedProps = { model?: unknown };

type InputMessage = RunAgentInput['messages'][number];

function textOf(message: InputMessage): string {
  const content: unknown = 'content' in message ? message.content : '';
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .map((part: unknown) =>
      part && typeof part === 'object' && 'text' in part && typeof part.text === 'string'
        ? part.text
        : '',
    )
    .join('');
}

/**
 * 方式A: Startの中でLLMを直接呼ぶAG-UIエージェント。threadIdを会話IDとして扱う。
 * 方式B（AgentCore Runtime）ではこのクラスの代わりにHttpAgentを登録する。
 */
export class ConversationAgent extends AbstractAgent {
  constructor(
    private readonly deps: { chat: ChatService; userId: string },
    config?: ConstructorParameters<typeof AbstractAgent>[0],
  ) {
    super({ description: '社内向けAIアシスタント', ...config });
  }

  /** 実行中のやり取りを止めるためのもの。ランタイムの停止要求はabortRun()で届く。 */
  private activeRun: AbortController | null = null;

  /**
   * 購読を切らずにLLMの呼び出しだけを止める。runの最後まで流してイベントを閉じるので、
   * ランタイムは停止として後始末でき、途中までの回答は「停止」として保存される。
   */
  override abortRun(): void {
    this.activeRun?.abort();
  }

  override clone(): ConversationAgent {
    const agent = new ConversationAgent(this.deps, {
      agentId: this.agentId,
      description: this.description,
      threadId: this.threadId,
      initialMessages: structuredClone(this.messages),
      initialState: structuredClone(this.state),
    });
    // use()で足したミドルウェアを複製先にも引き継ぐ。
    agent.middlewares = [...this.middlewares];
    return agent;
  }

  run(input: RunAgentInput): Observable<BaseEvent> {
    return new Observable<BaseEvent>((subscriber) => {
      const controller = new AbortController();
      this.activeRun = controller;
      const { threadId, runId } = input;
      const emit = (event: BaseEvent) => {
        if (!subscriber.closed) subscriber.next(event);
      };

      void (async () => {
        emit({ type: EventType.RUN_STARTED, threadId, runId } as BaseEvent);
        try {
          const last = input.messages.at(-1);
          if (!last || last.role !== 'user')
            throw new Error('最後のメッセージがユーザーの発言ではありません。');
          const previous = input.messages.at(-2);
          const forwarded = (input.forwardedProps ?? {}) as ForwardedProps;

          let messageId: string | null = null;
          for await (const event of this.deps.chat.runTurn({
            userId: this.deps.userId,
            conversationId: threadId,
            userMessage: { id: last.id, content: textOf(last) },
            parentId: previous?.id ?? null,
            model: typeof forwarded.model === 'string' ? forwarded.model : null,
            signal: controller.signal,
          })) {
            if (event.type === 'started') {
              messageId = event.assistantMessageId;
              emit({
                type: EventType.TEXT_MESSAGE_START,
                messageId,
                role: 'assistant',
              } as BaseEvent);
            } else if (event.type === 'delta' && messageId) {
              emit({
                type: EventType.TEXT_MESSAGE_CONTENT,
                messageId,
                delta: event.text,
              } as BaseEvent);
            } else if (event.type === 'finished') {
              if (messageId) emit({ type: EventType.TEXT_MESSAGE_END, messageId } as BaseEvent);
              if (event.status === 'failed') {
                emit({
                  type: EventType.RUN_ERROR,
                  message: event.errorMessage ?? 'AIの応答を取得できませんでした。',
                } as BaseEvent);
              } else {
                emit({ type: EventType.RUN_FINISHED, threadId, runId } as BaseEvent);
              }
            }
          }
        } catch (error) {
          emit({ type: EventType.RUN_ERROR, message: publicMessage(error) } as BaseEvent);
        }
        if (this.activeRun === controller) this.activeRun = null;
        if (!subscriber.closed) subscriber.complete();
      })();

      // 利用者が止めた・接続が切れたときは、LLMの呼び出しを止める（途中までは停止として保存される）。
      return () => controller.abort();
    });
  }
}

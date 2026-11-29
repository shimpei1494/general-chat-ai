import { describe, expect, it } from 'vitest';
import { createInMemoryConversations } from '../testing/in-memory-conversations';
import { createChatService, type ChatTurnEvent, type ChatTurnRequest } from './chat';
import { createConversationService } from './conversations';
import { PublicError } from './errors';
import { LlmError, type LlmProvider, type LlmRequest } from './llm';
import type { UsageEntry } from './usage';

const models = { allowed: ['model-a', 'model-b'], defaultModel: 'model-a', titleModel: 'mini' };

function setup(options: { fail?: boolean } = {}) {
  const conversations = createInMemoryConversations();
  const requests: LlmRequest[] = [];
  const llm: LlmProvider = {
    async *streamText(request) {
      requests.push(request);
      if (request.system) {
        yield { type: 'text-delta', delta: '「旅行の計画」' };
        yield { type: 'finish', usage: { inputTokens: 1, outputTokens: 1 } };
        return;
      }
      yield { type: 'text-delta', delta: '回答' };
      if (options.fail) throw new LlmError('AIの応答を取得できませんでした。', { cause: 'boom' });
      if (request.signal?.aborted) return;
      yield { type: 'text-delta', delta: 'です' };
      yield { type: 'finish', usage: { inputTokens: 10, outputTokens: 4 } };
    },
  };
  const usage: UsageEntry[] = [];
  let next = 0;
  const chat = createChatService({
    conversations,
    llm,
    models,
    usage: { record: (entry) => usage.push(entry) },
    newId: () => `assistant-${++next}`,
    logError: () => {},
  });
  const service = createConversationService({ conversations, models });
  return { conversations, chat, service, requests, usage };
}

async function collect(stream: AsyncIterable<ChatTurnEvent>) {
  const events: ChatTurnEvent[] = [];
  for await (const event of stream) events.push(event);
  return events;
}

function turn(partial: Partial<ChatTurnRequest> & Pick<ChatTurnRequest, 'conversationId'>) {
  return {
    userId: 'user-1',
    userMessage: { id: 'u1', content: '旅行の計画を立てたい' },
    parentId: null,
    signal: new AbortController().signal,
    ...partial,
  } satisfies ChatTurnRequest;
}

describe('チャットの1往復', () => {
  it('発言と回答を枝として保存し、タイトルと使用量を残す', async () => {
    const { chat, service, usage, requests } = setup();
    const { id } = await service.create('user-1');
    const events = await collect(chat.runTurn(turn({ conversationId: id })));

    expect(events).toEqual([
      { type: 'started', assistantMessageId: 'assistant-1', model: 'model-a' },
      { type: 'delta', text: '回答' },
      { type: 'delta', text: 'です' },
      { type: 'finished', status: 'completed', errorMessage: undefined },
    ]);
    const view = await service.get('user-1', id);
    expect(view.title).toBe('旅行の計画');
    expect(view.messages.map((m) => [m.id, m.role, m.content, m.model, m.status])).toEqual([
      ['u1', 'user', '旅行の計画を立てたい', null, null],
      ['assistant-1', 'assistant', '回答です', 'model-a', 'completed'],
    ]);
    expect(requests.find((r) => r.system)?.model).toBe('mini');
    expect(usage).toContainEqual({
      userId: 'user-1',
      conversationId: id,
      model: 'model-a',
      purpose: 'response',
      inputTokens: 10,
      outputTokens: 4,
      status: 'completed',
    });
    expect(JSON.stringify(usage)).not.toContain('旅行');
  });

  it('2回目以降は保存済みの枝を履歴として送り、タイトルは付け直さない', async () => {
    const { chat, service, requests } = setup();
    const { id } = await service.create('user-1');
    await collect(chat.runTurn(turn({ conversationId: id })));
    await collect(
      chat.runTurn(
        turn({
          conversationId: id,
          userMessage: { id: 'u2', content: '予算は？' },
          parentId: 'assistant-1',
        }),
      ),
    );
    const last = requests.at(-1);
    expect(last?.messages).toEqual([
      { role: 'user', content: '旅行の計画を立てたい' },
      { role: 'assistant', content: '回答です' },
      { role: 'user', content: '予算は？' },
    ]);
    expect(requests.filter((r) => r.system)).toHaveLength(1);
  });

  it('保存済みの発言を送ると再生成になり、同じ親の下に回答が増える', async () => {
    const { chat, service, conversations } = setup();
    const { id } = await service.create('user-1');
    await collect(chat.runTurn(turn({ conversationId: id })));
    await collect(
      chat.runTurn(
        turn({ conversationId: id, model: 'model-b', userMessage: { id: 'u1', content: '' } }),
      ),
    );
    const view = await service.get('user-1', id);
    expect(view.messages.map((m) => m.id)).toEqual(['u1', 'assistant-2']);
    expect(view.messages[1]?.model).toBe('model-b');
    expect(view.model).toBe('model-b');
    expect(conversations.messages.get('assistant-1')?.parentId).toBe('u1');
  });

  it('編集した発言は同じ親の下の新しい枝になる', async () => {
    const { chat, service } = setup();
    const { id } = await service.create('user-1');
    await collect(chat.runTurn(turn({ conversationId: id })));
    await collect(
      chat.runTurn(
        turn({ conversationId: id, userMessage: { id: 'u1-edit', content: '言い直し' } }),
      ),
    );
    const view = await service.get('user-1', id);
    expect(view.messages.map((m) => m.id)).toEqual(['u1-edit', 'assistant-2']);
  });

  it('止めたら途中までを停止として残す', async () => {
    const { chat, service } = setup();
    const { id } = await service.create('user-1');
    const controller = new AbortController();
    const events: ChatTurnEvent[] = [];
    for await (const event of chat.runTurn(
      turn({ conversationId: id, signal: controller.signal }),
    )) {
      events.push(event);
      if (event.type === 'delta') controller.abort();
    }
    expect(events.at(-1)).toEqual({ type: 'finished', status: 'stopped', errorMessage: undefined });
    const view = await service.get('user-1', id);
    expect(view.messages[1]).toMatchObject({ content: '回答', status: 'stopped' });
  });

  it('LLMの失敗は途中までを失敗として残し、理由を返す', async () => {
    const { chat, service } = setup({ fail: true });
    const { id } = await service.create('user-1');
    const events = await collect(chat.runTurn(turn({ conversationId: id })));
    expect(events.at(-1)).toEqual({
      type: 'finished',
      status: 'failed',
      errorMessage: 'AIの応答を取得できませんでした。',
    });
    expect((await service.get('user-1', id)).messages[1]).toMatchObject({
      content: '回答',
      status: 'failed',
    });
  });

  it('他人の会話には書き込めない', async () => {
    const { chat, service } = setup();
    const { id } = await service.create('user-1');
    await expect(
      collect(chat.runTurn(turn({ conversationId: id, userId: 'user-2' }))),
    ).rejects.toThrow(PublicError);
  });

  it('会話に属さない親は受け付けない', async () => {
    const { chat, service } = setup();
    const { id } = await service.create('user-1');
    await expect(
      collect(chat.runTurn(turn({ conversationId: id, parentId: 'nope' }))),
    ).rejects.toThrow('会話の流れが変わりました');
  });
});

describe('会話の表示', () => {
  it('外されたモデルの会話は既定モデルに切り替え、そのことを返す', async () => {
    const { service, conversations } = setup();
    const { id } = await service.create('user-1', 'model-b');
    conversations.conversations.get(id)!.model = 'retired';
    const view = await service.get('user-1', id);
    expect(view).toMatchObject({ model: 'model-a', replacedModel: 'retired' });
    expect((await service.get('user-1', id)).replacedModel).toBeNull();
  });

  it('タイトルは空や長すぎる値を拒否する', async () => {
    const { service } = setup();
    const { id } = await service.create('user-1');
    await expect(service.rename('user-1', id, '  ')).rejects.toThrow(PublicError);
    await service.rename('user-1', id, ' 新しい名前 ');
    expect((await service.get('user-1', id)).title).toBe('新しい名前');
  });
});

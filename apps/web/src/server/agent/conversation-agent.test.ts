import type { BaseEvent, RunAgentInput } from '@ag-ui/client';
import { lastValueFrom, toArray } from 'rxjs';
import { describe, expect, it } from 'vitest';
import type { ChatService, ChatTurnEvent, ChatTurnRequest } from '../services/chat';
import { PublicError } from '../services/errors';
import { ConversationAgent } from './conversation-agent';

function fakeChat(events: ChatTurnEvent[] | Error, seen: ChatTurnRequest[] = []): ChatService {
  return {
    async *runTurn(request) {
      seen.push(request);
      if (events instanceof Error) throw events;
      yield* events;
    },
  };
}

const input = (messages: RunAgentInput['messages'], forwardedProps = {}): RunAgentInput => ({
  threadId: 'conversation-1',
  runId: 'run-1',
  messages,
  state: {},
  tools: [],
  context: [],
  forwardedProps,
});

const run = (agent: ConversationAgent, value: RunAgentInput) =>
  lastValueFrom(agent.run(value).pipe(toArray())) as Promise<
    (BaseEvent & Record<string, unknown>)[]
  >;

describe('ConversationAgent', () => {
  it('最後の発言と直前のIDをチャットへ渡し、回答をAG-UIのイベントにする', async () => {
    const seen: ChatTurnRequest[] = [];
    const agent = new ConversationAgent({
      userId: 'user-1',
      chat: fakeChat(
        [
          { type: 'started', assistantMessageId: 'a-2', model: 'm' },
          { type: 'delta', text: 'こん' },
          { type: 'finished', status: 'completed' },
        ],
        seen,
      ),
    });
    const events = await run(
      agent,
      input(
        [
          { id: 'u-1', role: 'user', content: '前' },
          { id: 'a-1', role: 'assistant', content: '前の回答' },
          { id: 'u-2', role: 'user', content: [{ type: 'text', text: '次' }] },
        ],
        { model: 'gpt-b' },
      ),
    );
    expect(seen[0]).toMatchObject({
      userId: 'user-1',
      conversationId: 'conversation-1',
      userMessage: { id: 'u-2', content: '次' },
      parentId: 'a-1',
      model: 'gpt-b',
    });
    expect(events.map((e) => e.type)).toEqual([
      'RUN_STARTED',
      'TEXT_MESSAGE_START',
      'TEXT_MESSAGE_CONTENT',
      'TEXT_MESSAGE_END',
      'RUN_FINISHED',
    ]);
    expect(events[1]).toMatchObject({ messageId: 'a-2', role: 'assistant' });
  });

  it('回答の失敗はRUN_ERRORで理由を伝える', async () => {
    const agent = new ConversationAgent({
      userId: 'user-1',
      chat: fakeChat([
        { type: 'started', assistantMessageId: 'a-1', model: 'm' },
        { type: 'finished', status: 'failed', errorMessage: 'AIの応答を取得できませんでした。' },
      ]),
    });
    const events = await run(agent, input([{ id: 'u-1', role: 'user', content: 'x' }]));
    expect(events.at(-1)).toMatchObject({
      type: 'RUN_ERROR',
      message: 'AIの応答を取得できませんでした。',
    });
  });

  it('準備での失敗は利用者向けの文言だけを返す', async () => {
    const agent = new ConversationAgent({
      userId: 'user-1',
      chat: fakeChat(new PublicError('会話が見つかりません。', 'not-found')),
    });
    const events = await run(agent, input([{ id: 'u-1', role: 'user', content: 'x' }]));
    expect(events.at(-1)).toMatchObject({ type: 'RUN_ERROR', message: '会話が見つかりません。' });

    const crashing = new ConversationAgent({
      userId: 'user-1',
      chat: fakeChat(new Error('connection refused at 10.0.0.1')),
    });
    const crashed = await run(crashing, input([{ id: 'u-1', role: 'user', content: 'x' }]));
    expect(JSON.stringify(crashed)).not.toContain('10.0.0.1');
  });
});

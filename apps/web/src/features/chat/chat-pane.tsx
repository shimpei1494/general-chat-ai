import type { Message } from '@ag-ui/core';
import {
  CopilotChatAssistantMessage,
  CopilotChatConfigurationProvider,
  CopilotChatUserMessage,
  CopilotChatView,
  useAgent,
  useCopilotKit,
  type CopilotChatAssistantMessageProps,
  type CopilotChatUserMessageProps,
} from '@copilotkit/react-core/v2';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createConversationFn, setConversationModelFn } from '../../server/functions/conversations';
import { chatLabels } from './labels';
import { ModelSelect } from './model-select';
import { setPendingMessage, takePendingMessage } from './pending-message';
import { chatKeys, conversationQuery, type ConversationData } from './queries';

/** サーバーのエージェント名（server/agent/runtime.tsのCHAT_AGENT_IDと揃える）。 */
const RUNTIME_AGENT_ID = 'chat';

type Status = 'completed' | 'stopped' | 'failed' | null;

const STATUS_NOTE: Record<'stopped' | 'failed', string> = {
  stopped: '回答を停止しました',
  failed: 'エラーで回答が止まりました',
};

type Settings = { models: string[]; defaultModel: string | null };

/** 新しいチャット。最初の発言で会話を作り、その会話の画面へ移る。 */
export function NewChatPane({ settings }: { settings: Settings }) {
  const navigate = useNavigate();
  const [model, setModel] = useState(settings.defaultModel);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (text: string) => {
    if (busy || !text.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const { id } = await createConversationFn({ data: { model: model ?? undefined } });
      setPendingMessage(id, text);
      await navigate({ to: '/c/$conversationId', params: { conversationId: id } });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'チャットを開始できませんでした。');
      setBusy(false);
    }
  };

  return (
    <div className="chat">
      <header className="chat-header">
        <ModelSelect models={settings.models} value={model} onChange={setModel} disabled={busy} />
      </header>
      {error && (
        <p className="chat-alert" role="alert">
          {error}
        </p>
      )}
      <CopilotChatConfigurationProvider labels={chatLabels}>
        <CopilotChatView
          className="chat-view"
          messages={[]}
          isRunning={busy}
          onSubmitMessage={(text) => void submit(text)}
        />
      </CopilotChatConfigurationProvider>
    </div>
  );
}

function toAgentMessages(data: ConversationData): Message[] {
  return data.messages.map((message) => ({
    id: message.id,
    role: message.role,
    content: message.content,
  })) as Message[];
}

/** 保存済みの会話。表示は選んでいる枝だけ。 */
export function ConversationPane({
  data,
  settings,
}: {
  data: ConversationData;
  settings: Settings;
}) {
  const conversationId = data.id;
  const queryClient = useQueryClient();
  const { copilotkit } = useCopilotKit();
  const { agent, isReady } = useAgent({
    agentId: `chat-${conversationId}`,
    runtimeAgentId: RUNTIME_AGENT_ID,
    threadId: conversationId,
  });
  const [model, setModel] = useState(data.model);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState(
    data.replacedModel
      ? `以前のモデル「${data.replacedModel}」は使えなくなったため、既定のモデル「${data.model}」に切り替えました。`
      : null,
  );
  const [statuses, setStatuses] = useState<Map<string, Status>>(
    () => new Map(data.messages.map((m) => [m.id, m.status])),
  );
  const [editing, setEditing] = useState<{ id: string } | null>(null);
  const [input, setInput] = useState('');
  // ランタイムにつながると、useAgentは会話用のエージェントを作り直す。最初に準備できたものに枝を載せる。
  const initializedAgent = useRef<typeof agent | null>(null);

  const refreshAfterRun = useCallback(async () => {
    void queryClient.invalidateQueries({ queryKey: chatKeys.conversations });
    // 停止したときは、サーバーが途中までの回答を保存し終えるのを少し待つ。
    for (let attempt = 0; attempt < 10; attempt += 1) {
      try {
        const latest = await queryClient.fetchQuery({
          ...conversationQuery(conversationId),
          staleTime: 0,
        });
        setStatuses(new Map(latest.messages.map((m) => [m.id, m.status])));
        if (latest.messages.at(-1)?.role === 'assistant') return;
      } catch {
        return; // 状態表示の更新に失敗しても会話は続けられる
      }
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  }, [conversationId, queryClient]);

  const run = useCallback(
    async (messages: Message[]) => {
      agent.setMessages(messages);
      try {
        await copilotkit.runAgent({ agent, forwardedProps: { model } });
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : 'AIの応答を取得できませんでした。');
      } finally {
        await refreshAfterRun();
      }
    },
    [agent, copilotkit, model, refreshAfterRun],
  );

  useEffect(() => {
    const subscription = copilotkit.subscribe({
      onError: (event) => {
        if (event.context?.agentId && event.context.agentId !== agent.agentId) return;
        if (/stopped/i.test(event.error.message)) return;
        setError(event.error.message || 'AIの応答を取得できませんでした。');
      },
    });
    return () => subscription.unsubscribe();
  }, [agent, copilotkit]);

  // 保存済みの枝を表示し、新しいチャットから来た最初の発言があれば送る。
  useEffect(() => {
    if (!isReady || initializedAgent.current === agent) return;
    const previous = initializedAgent.current;
    initializedAgent.current = agent;
    const messages = previous ? previous.messages : toAgentMessages(data);
    agent.setMessages(messages);
    if (previous) return;
    const pending = takePendingMessage(conversationId);
    if (pending) queueMicrotask(() => void run([...messages, newUserMessage(pending)]));
  }, [agent, isReady, conversationId, data, run]);

  const submit = (text: string) => {
    if (!text.trim() || agent.isRunning) return;
    setError(null);
    const current = agent.messages;
    if (editing) {
      // 編集: 編集した発言より前までを残し、新しい発言として送る（同じ親の下に枝ができる）。
      const index = current.findIndex((m) => m.id === editing.id);
      setEditing(null);
      setInput('');
      void run([...current.slice(0, Math.max(index, 0)), newUserMessage(text)]);
      return;
    }
    setInput('');
    void run([...current, newUserMessage(text)]);
  };

  const regenerate = (message: Message) => {
    if (agent.isRunning) return;
    const index = agent.messages.findIndex((m) => m.id === message.id);
    if (index <= 0) return;
    setError(null);
    void run(agent.messages.slice(0, index));
  };

  const changeModel = (next: string) => {
    setModel(next);
    setNotice(null);
    setConversationModelFn({ data: { conversationId, model: next } }).catch(() =>
      setError('モデルを切り替えられませんでした。'),
    );
  };

  const edit = (message: Message) => {
    setEditing({ id: message.id });
    setInput(typeof message.content === 'string' ? message.content : '');
  };

  return (
    <div className="chat">
      <header className="chat-header">
        <h1 className="chat-title">{data.title ?? '新しいチャット'}</h1>
        <ModelSelect
          models={settings.models}
          value={model}
          onChange={changeModel}
          disabled={agent.isRunning}
        />
      </header>
      {notice && <output className="chat-notice">{notice}</output>}
      {error && (
        <p className="chat-alert" role="alert">
          {error}
        </p>
      )}
      {editing && (
        <output className="chat-editing">
          メッセージを編集しています。送信すると新しい版として回答し直します。
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setInput('');
            }}
          >
            キャンセル
          </button>
        </output>
      )}
      <MessageActions.Provider value={{ statuses, regenerate, edit }}>
        <CopilotChatConfigurationProvider
          labels={chatLabels}
          agentId={agent.agentId}
          threadId={conversationId}
        >
          <CopilotChatView
            className="chat-view"
            messages={agent.messages}
            isRunning={agent.isRunning}
            welcomeScreen={agent.messages.length === 0}
            onSubmitMessage={submit}
            onStop={() => copilotkit.stopAgent({ agent })}
            inputValue={input}
            onInputChange={setInput}
            messageView={{ assistantMessage: AssistantMessage, userMessage: UserMessage }}
          />
        </CopilotChatConfigurationProvider>
      </MessageActions.Provider>
    </div>
  );
}

/** メッセージの表示部品（CopilotKitのスロット）へ、会話ごとの状態と操作を渡す。 */
const MessageActions = createContext<{
  statuses: Map<string, Status>;
  regenerate: (message: Message) => void;
  edit: (message: Message) => void;
}>({ statuses: new Map(), regenerate: () => {}, edit: () => {} });

function AssistantMessageView(props: CopilotChatAssistantMessageProps) {
  const { statuses, regenerate } = useContext(MessageActions);
  const status = statuses.get(props.message.id);
  return (
    <CopilotChatAssistantMessage
      {...props}
      onRegenerate={regenerate}
      additionalToolbarItems={
        status === 'stopped' || status === 'failed' ? (
          <span className={`status-note status-${status}`}>{STATUS_NOTE[status]}</span>
        ) : null
      }
    />
  );
}

function UserMessageView(props: CopilotChatUserMessageProps) {
  const { edit } = useContext(MessageActions);
  return <CopilotChatUserMessage {...props} onEditMessage={({ message }) => edit(message)} />;
}

// スロットは静的メンバー付きの型を求めるが、描画に使うのは関数部分だけなので型を合わせる。
const AssistantMessage = AssistantMessageView as unknown as typeof CopilotChatAssistantMessage;
const UserMessage = UserMessageView as unknown as typeof CopilotChatUserMessage;

function newUserMessage(text: string): Message {
  return { id: crypto.randomUUID(), role: 'user', content: text.trim() } as Message;
}

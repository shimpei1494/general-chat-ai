import { useSuspenseQuery } from '@tanstack/react-query';
import { ClientOnly, createFileRoute, Link } from '@tanstack/react-router';
import { ConversationPane } from '../../features/chat/chat-pane';
import { chatSettingsQuery, conversationQuery } from '../../features/chat/queries';

export const Route = createFileRoute('/c/$conversationId')({
  loader: async ({ context, params }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(chatSettingsQuery()),
      context.queryClient.ensureQueryData(conversationQuery(params.conversationId)),
    ]);
  },
  component: Conversation,
  errorComponent: () => (
    <div className="route-message">
      <h1>会話を開けませんでした</h1>
      <p>削除されたか、アクセスできない会話です。</p>
      <Link to="/">新しいチャットへ</Link>
    </div>
  ),
});

function Conversation() {
  const { conversationId } = Route.useParams();
  const { data: settings } = useSuspenseQuery(chatSettingsQuery());
  const { data } = useSuspenseQuery(conversationQuery(conversationId));
  return (
    <ClientOnly fallback={<div className="chat" />}>
      {/* 会話ごとに作り直し、前の会話の状態を持ち越さない */}
      <ConversationPane key={conversationId} data={data} settings={settings} />
    </ClientOnly>
  );
}

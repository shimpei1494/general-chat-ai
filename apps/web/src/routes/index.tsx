import { useSuspenseQuery } from '@tanstack/react-query';
import { ClientOnly, createFileRoute } from '@tanstack/react-router';
import { NewChatPane } from '../features/chat/chat-pane';
import { chatSettingsQuery } from '../features/chat/queries';

export const Route = createFileRoute('/')({
  loader: ({ context }) => context.queryClient.ensureQueryData(chatSettingsQuery()),
  component: NewChat,
});

function NewChat() {
  const { data: settings } = useSuspenseQuery(chatSettingsQuery());
  return (
    <ClientOnly fallback={<div className="chat" />}>
      <NewChatPane settings={settings} />
    </ClientOnly>
  );
}

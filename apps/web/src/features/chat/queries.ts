import { queryOptions } from '@tanstack/react-query';
import {
  getChatSettingsFn,
  getConversationFn,
  listConversationsFn,
} from '../../server/functions/conversations';

export const chatKeys = {
  settings: ['chat-settings'] as const,
  conversations: ['conversations'] as const,
  conversation: (id: string) => ['conversation', id] as const,
};

export const chatSettingsQuery = () =>
  queryOptions({
    queryKey: chatKeys.settings,
    queryFn: () => getChatSettingsFn(),
    staleTime: 60_000,
  });

export const conversationListQuery = (titleQuery: string) =>
  queryOptions({
    queryKey: [...chatKeys.conversations, titleQuery],
    queryFn: () => listConversationsFn({ data: { titleQuery: titleQuery || undefined } }),
  });

export const conversationQuery = (conversationId: string) =>
  queryOptions({
    queryKey: chatKeys.conversation(conversationId),
    queryFn: () => getConversationFn({ data: { conversationId } }),
  });

export type ConversationData = Awaited<ReturnType<typeof getConversationFn>>;

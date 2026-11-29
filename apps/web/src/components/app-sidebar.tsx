import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from '@tanstack/react-router';
import {
  Check,
  LogOut,
  MessageSquarePlus,
  MessagesSquare,
  Pencil,
  Search,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import { logout, viewerQuery } from '../features/auth/session';
import { chatKeys, conversationListQuery } from '../features/chat/queries';
import { deleteConversationFn, renameConversationFn } from '../server/functions/conversations';

/** 左側の会話一覧。最終更新の新しい順に並び、タイトルで絞り込める。 */
export function AppSidebar() {
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query.trim());
  const list = useQuery(conversationListQuery(deferredQuery));
  const viewer = useQuery(viewerQuery());
  const activeId = useParams({ strict: false }).conversationId;

  return (
    <aside className="sidebar" aria-label="チャット一覧">
      <Link to="/" className="brand">
        <MessagesSquare size={20} aria-hidden="true" />
        <span>General Chat AI</span>
      </Link>
      <Link to="/" className="new-chat">
        <MessageSquarePlus size={18} aria-hidden="true" />
        新しいチャット
      </Link>
      <label className="search">
        <Search size={14} aria-hidden="true" />
        <span className="sr-only">チャットを検索</span>
        <input
          type="search"
          placeholder="チャットを検索"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <section className="thread-list" aria-labelledby="thread-list-heading">
        <h2 id="thread-list-heading" className="section-label">
          最近のチャット
        </h2>
        {list.isError && <p className="empty-note">一覧を読み込めませんでした。</p>}
        {list.data?.length === 0 && (
          <p className="empty-note">
            {deferredQuery ? '見つかりませんでした。' : 'まだ会話はありません。'}
          </p>
        )}
        <ul>
          {list.data?.map((item) => (
            <ConversationItem
              key={item.id}
              id={item.id}
              title={item.title}
              active={item.id === activeId}
            />
          ))}
        </ul>
      </section>
      <div className="sidebar-footer">
        <User size={16} aria-hidden="true" />
        <span className="sidebar-user">
          {viewer.data?.user?.name ?? viewer.data?.user?.email ?? ''}
        </span>
        {viewer.data?.user?.isAdmin && <span className="admin-badge">管理者</span>}
        {viewer.data?.login && (
          <button
            type="button"
            className="icon-button"
            aria-label="ログアウト"
            title="ログアウト"
            onClick={() => void logout()}
          >
            <LogOut size={14} aria-hidden="true" />
          </button>
        )}
      </div>
    </aside>
  );
}

function ConversationItem({
  id,
  title,
  active,
}: {
  id: string;
  title: string | null;
  active: boolean;
}) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'view' | 'rename' | 'confirm-delete'>('view');
  const [draft, setDraft] = useState(title ?? '');
  const label = title ?? '新しいチャット';

  const refresh = () => queryClient.invalidateQueries({ queryKey: chatKeys.conversations });
  const rename = useMutation({
    mutationFn: (next: string) =>
      renameConversationFn({ data: { conversationId: id, title: next } }),
    onSuccess: async () => {
      setMode('view');
      await Promise.all([
        refresh(),
        queryClient.invalidateQueries({ queryKey: chatKeys.conversation(id) }),
      ]);
    },
  });
  const remove = useMutation({
    mutationFn: () => deleteConversationFn({ data: { conversationId: id } }),
    onSuccess: async () => {
      queryClient.removeQueries({ queryKey: chatKeys.conversation(id) });
      await refresh();
      if (active) await navigate({ to: '/' });
    },
  });

  if (mode === 'rename') {
    return (
      <li className="thread-item editing">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (draft.trim()) rename.mutate(draft);
          }}
        >
          <input
            aria-label="チャットの名前"
            value={draft}
            maxLength={100}
            ref={(element) => element?.focus()}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => event.key === 'Escape' && setMode('view')}
          />
          <button type="submit" aria-label="名前を保存" disabled={rename.isPending}>
            <Check size={14} aria-hidden="true" />
          </button>
          <button type="button" aria-label="名前の変更をやめる" onClick={() => setMode('view')}>
            <X size={14} aria-hidden="true" />
          </button>
        </form>
        {rename.isError && <p className="item-error">{rename.error.message}</p>}
      </li>
    );
  }

  if (mode === 'confirm-delete') {
    return (
      <li className="thread-item confirm">
        <span>「{label}」を削除します。元に戻せません。</span>
        <div>
          <button
            type="button"
            className="danger"
            onClick={() => remove.mutate()}
            disabled={remove.isPending}
          >
            削除
          </button>
          <button type="button" onClick={() => setMode('view')}>
            キャンセル
          </button>
        </div>
        {remove.isError && <p className="item-error">{remove.error.message}</p>}
      </li>
    );
  }

  return (
    <li className={`thread-item${active ? ' active' : ''}`}>
      <Link
        to="/c/$conversationId"
        params={{ conversationId: id }}
        aria-current={active ? 'page' : undefined}
      >
        {label}
      </Link>
      <span className="item-actions">
        <button
          type="button"
          aria-label={`「${label}」の名前を変更`}
          onClick={() => {
            setDraft(title ?? '');
            setMode('rename');
          }}
        >
          <Pencil size={14} aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label={`「${label}」を削除`}
          onClick={() => setMode('confirm-delete')}
        >
          <Trash2 size={14} aria-hidden="true" />
        </button>
      </span>
    </li>
  );
}

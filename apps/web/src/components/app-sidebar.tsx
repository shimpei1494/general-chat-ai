import { Link } from '@tanstack/react-router';
import { MessageSquarePlus, MessagesSquare, Settings } from 'lucide-react';

/**
 * 左側のスレッド一覧。フェーズ1でスレッドの取得・作成・名前変更・削除をつなぐ。
 */
export function AppSidebar() {
  return (
    <aside className="sidebar" aria-label="スレッド">
      <Link to="/" className="brand">
        <MessagesSquare size={20} aria-hidden="true" />
        <span>General Chat AI</span>
      </Link>
      <button type="button" className="new-chat" disabled title="フェーズ1で実装予定">
        <MessageSquarePlus size={18} aria-hidden="true" />
        新しいチャット
      </button>
      <section className="thread-list" aria-labelledby="thread-list-heading">
        <h2 id="thread-list-heading" className="section-label">
          最近のチャット
        </h2>
        <p className="empty-note">まだ会話はありません。</p>
      </section>
      <div className="sidebar-footer">
        <Settings size={16} aria-hidden="true" />
        <span>未ログイン（認証は次のステップで追加）</span>
      </div>
    </aside>
  );
}

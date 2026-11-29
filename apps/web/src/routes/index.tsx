import { createFileRoute } from '@tanstack/react-router';
import { ArrowUp } from 'lucide-react';

export const Route = createFileRoute('/')({
  component: ChatHome,
});

/** チャット画面の骨組み。送信と表示はフェーズ1でCopilotKitとOpenAIにつなぐ。 */
function ChatHome() {
  return (
    <div className="chat">
      <header className="chat-header">
        <span className="model-label">モデル未設定</span>
      </header>
      <div className="chat-body">
        <h1 className="welcome">何をお手伝いしましょうか？</h1>
      </div>
      <form className="composer" onSubmit={(event) => event.preventDefault()}>
        <label htmlFor="prompt" className="sr-only">
          メッセージ
        </label>
        <textarea
          id="prompt"
          rows={2}
          placeholder="メッセージを入力（チャット機能はフェーズ1で実装予定）"
          disabled
        />
        <button type="submit" aria-label="送信" disabled>
          <ArrowUp size={18} aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}

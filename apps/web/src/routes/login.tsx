import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { LogIn, MessagesSquare } from 'lucide-react';
import { useState } from 'react';
import { safeReturnPath, startLogin, viewerQuery } from '../features/auth/session';

export const Route = createFileRoute('/login')({
  validateSearch: (search: Record<string, unknown>) => ({
    redirect: typeof search.redirect === 'string' ? search.redirect : undefined,
    error: typeof search.error === 'string' ? search.error : undefined,
  }),
  beforeLoad: async ({ context, search }) => {
    const viewer = await context.queryClient.ensureQueryData(viewerQuery());
    // ログイン済み、またはログイン操作のない開発ユーザーなら、そのままチャットへ。
    if (viewer.user || !viewer.login) throw redirect({ href: safeReturnPath(search.redirect) });
  },
  head: () => ({ meta: [{ title: 'ログイン - General Chat AI' }] }),
  component: LoginPage,
});

function LoginPage() {
  const { data: viewer } = useSuspenseQuery(viewerQuery());
  const search = Route.useSearch();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(
    search.error ? 'ログインできませんでした。もう一度お試しください。' : null,
  );

  const login = async () => {
    setBusy(true);
    setError(null);
    try {
      await startLogin(safeReturnPath(search.redirect));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'ログインできませんでした。');
      setBusy(false);
    }
  };

  return (
    <main id="main-content" className="login-page">
      <div className="login-card">
        <p className="brand">
          <MessagesSquare size={20} aria-hidden="true" />
          <span>General Chat AI</span>
        </p>
        <h1>ログイン</h1>
        <p className="login-note">会社のアカウントでログインしてください。</p>
        {error && (
          <p className="chat-alert" role="alert">
            {error}
          </p>
        )}
        <button type="button" className="login-button" onClick={() => void login()} disabled={busy}>
          <LogIn size={16} aria-hidden="true" />
          {viewer.login?.providerName ?? '社内アカウント'}でログイン
        </button>
      </div>
    </main>
  );
}

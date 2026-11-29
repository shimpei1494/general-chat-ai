import type { QueryClient } from '@tanstack/react-query';
import {
  HeadContent,
  Link,
  Outlet,
  Scripts,
  createRootRouteWithContext,
  redirect,
  useRouterState,
} from '@tanstack/react-router';
import { CopilotKitProvider } from '@copilotkit/react-core/v2';
import '@copilotkit/react-core/v2/styles.css';
import { AppSidebar } from '../components/app-sidebar';
import { viewerQuery } from '../features/auth/session';
import '../styles.css';

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'General Chat AI' },
      { name: 'description', content: '社内向けAIチャットのテンプレート' },
    ],
  }),
  beforeLoad: async ({ context, location }) => {
    if (location.pathname === '/login') return;
    const viewer = await context.queryClient.ensureQueryData(viewerQuery());
    if (!viewer.user)
      throw redirect({ to: '/login', search: { redirect: location.href, error: undefined } });
  },
  component: RootLayout,
  notFoundComponent: () => (
    <div className="route-message">
      <h1>ページが見つかりません</h1>
      <Link to="/">チャットへ戻る</Link>
    </div>
  ),
  errorComponent: ({ reset }) => (
    <div className="route-message">
      <h1>ページを読み込めませんでした</h1>
      <p>接続を確認して、もう一度お試しください。</p>
      <button type="button" onClick={reset}>
        再試行
      </button>
    </div>
  ),
});

function RootLayout() {
  const isLoginPage = useRouterState({ select: (state) => state.location.pathname === '/login' });
  return (
    <html lang="ja">
      <head>
        <HeadContent />
      </head>
      <body>
        <a className="skip-link" href="#main-content">
          本文へ移動
        </a>
        {isLoginPage ? (
          <Outlet />
        ) : (
          /* 通信はAG-UI。CopilotKitのランタイムはserver/agent/runtime.ts */
          <CopilotKitProvider runtimeUrl="/api/copilotkit" enableInspector={false}>
            <div className="app-shell">
              <AppSidebar />
              <main id="main-content" className="main-pane">
                <Outlet />
              </main>
            </div>
          </CopilotKitProvider>
        )}
        <Scripts />
      </body>
    </html>
  );
}

import { queryOptions } from '@tanstack/react-query';
import { getViewerFn } from '../../server/functions/session';

export const viewerQuery = () =>
  queryOptions({
    queryKey: ['viewer'] as const,
    queryFn: () => getViewerFn(),
    staleTime: 5 * 60_000,
  });

export type Viewer = Awaited<ReturnType<typeof getViewerFn>>;

/** ログイン後に戻る先。同じサイト内のパスだけを許す（外部サイトへ飛ばされないように）。 */
export function safeReturnPath(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return '/';
  if (value.startsWith('/login') || value.startsWith('/api/')) return '/';
  return value;
}

/** Better Authの /api/auth/* を呼び、IdPなど返されたURLへ移る。 */
async function postAuth(path: string, body: Record<string, unknown>): Promise<string | null> {
  const response = await fetch(`/api/auth${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error('ログインの処理に失敗しました。');
  const data = (await response.json()) as { url?: unknown };
  return typeof data.url === 'string' ? data.url : null;
}

export async function startLogin(returnPath: string): Promise<void> {
  const url = await postAuth('/sign-in/social', {
    provider: 'oidc',
    callbackURL: returnPath,
    errorCallbackURL: '/login?error=signin',
  });
  if (!url) throw new Error('ログイン画面へ移れませんでした。');
  window.location.assign(url);
}

/** アプリのセッションを消し、IdPがログアウト画面を持っていればそこへ移る。 */
export async function logout(): Promise<void> {
  const url = await postAuth('/sign-out', { callbackURL: '/login' });
  window.location.assign(url ?? '/login');
}

import { createFileRoute } from '@tanstack/react-router';

/** 社内IdPへのログイン開始・IdPからの戻り・ログアウト（Better Auth）。開発ユーザーでは使わない。 */
async function handle({ request }: { request: Request }) {
  const { getApp } = await import('../../../server/dependencies');
  const { authenticator } = await getApp();
  if (!authenticator.login) return new Response('Not Found', { status: 404 });
  return authenticator.login.handle(request);
}

export const Route = createFileRoute('/api/auth/$')({
  server: { handlers: { GET: handle, POST: handle } },
});

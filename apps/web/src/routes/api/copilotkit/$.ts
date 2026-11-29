import { createFileRoute } from '@tanstack/react-router';
import { AuthError } from '../../../server/services/auth';

async function handle({ request }: { request: Request }) {
  try {
    // ランタイムのどの入口も、ログインしている人だけに使わせる。
    const { requireUser } = await import('../../../server/dependencies');
    await requireUser(request);
    const { handleCopilotRequest } = await import('../../../server/agent/runtime');
    return await handleCopilotRequest(request);
  } catch (error) {
    if (error instanceof AuthError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    console.error('CopilotKitのランタイムでエラーが起きました。', error);
    return Response.json({ error: 'チャットを開始できませんでした。' }, { status: 500 });
  }
}

export const Route = createFileRoute('/api/copilotkit/$')({
  server: { handlers: { GET: handle, POST: handle, PUT: handle, PATCH: handle, DELETE: handle } },
});

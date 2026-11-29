import { CopilotRuntime, createCopilotRuntimeHandler } from '@copilotkit/runtime/v2';
import { getApp, requireUser } from '../dependencies';
import { ConversationAgent } from './conversation-agent';

export const COPILOT_BASE_PATH = '/api/copilotkit';
/** 画面とランタイムで共有するエージェント名。 */
export const CHAT_AGENT_ID = 'chat';

let handler: Promise<(request: Request) => Promise<Response>> | undefined;

async function createHandler() {
  await getApp(); // テレメトリ設定などを先に反映する
  const runtime = new CopilotRuntime({
    // リクエストごとにログイン中のユーザーへ結びつけたエージェントを作る。
    agents: async ({ request }) => {
      const user = await requireUser(request);
      const app = await getApp();
      return { [CHAT_AGENT_ID]: new ConversationAgent({ chat: app.chat(), userId: user.id }) };
    },
    // CopilotKit側のスレッド（実行中の配信）も持ち主本人だけに見せる。
    identifyUser: async (request) => {
      const user = await requireUser(request);
      return { id: user.id, name: user.name ?? user.email ?? user.id };
    },
  });
  return createCopilotRuntimeHandler({ runtime, basePath: COPILOT_BASE_PATH });
}

/** CopilotKitのランタイム（AG-UIの配信）をStartのAPIルートから呼ぶ。 */
export async function handleCopilotRequest(request: Request): Promise<Response> {
  handler ??= createHandler().catch((error: unknown) => {
    handler = undefined;
    throw error;
  });
  return (await handler)(request);
}

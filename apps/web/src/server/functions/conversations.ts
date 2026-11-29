import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

/**
 * 会話の一覧・表示・変更のServer Functions。入力の検証と、利用者に見せる文言への変換だけを行い、
 * 処理はservices/conversationsに任せる。
 */

const id = z.uuid();

async function context() {
  const { getRequest } = await import('@tanstack/react-start/server');
  const { getApp, requireUser } = await import('../dependencies');
  const user = await requireUser(getRequest());
  return { user, app: await getApp() };
}

/** 例外を利用者に見せてよい文言だけにする（スタックや接続情報を返さない）。 */
async function guarded<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    const { AuthError, PublicError } = await import('../dependencies');
    if (error instanceof PublicError || error instanceof AuthError) throw new Error(error.message);
    console.error('Server Functionでエラーが起きました。', error);
    throw new Error('処理に失敗しました。時間をおいてもう一度お試しください。');
  }
}

function parse<T extends z.ZodType>(schema: T) {
  return (input: z.input<T>): z.output<T> => {
    const result = schema.safeParse(input);
    if (!result.success) throw new Error('入力内容を確認してください。');
    return result.data;
  };
}

export const listConversationsFn = createServerFn({ method: 'GET' })
  .validator(parse(z.object({ titleQuery: z.string().max(100).optional() })))
  .handler(({ data }) =>
    guarded(async () => {
      const { user, app } = await context();
      const items = await app.conversations.list(user.id, data.titleQuery);
      return items.map((item) => ({ ...item, updatedAt: item.updatedAt.toISOString() }));
    }),
  );

export const getConversationFn = createServerFn({ method: 'GET' })
  .validator(parse(z.object({ conversationId: id })))
  .handler(({ data }) =>
    guarded(async () => {
      const { user, app } = await context();
      const view = await app.conversations.get(user.id, data.conversationId);
      return {
        ...view,
        messages: view.messages.map((message) => ({
          id: message.id,
          parentId: message.parentId,
          role: message.role,
          content: message.content,
          model: message.model,
          status: message.status,
        })),
      };
    }),
  );

export const createConversationFn = createServerFn({ method: 'POST' })
  .validator(parse(z.object({ model: z.string().max(200).optional() })))
  .handler(({ data }) =>
    guarded(async () => {
      const { user, app } = await context();
      return app.conversations.create(user.id, data.model);
    }),
  );

export const renameConversationFn = createServerFn({ method: 'POST' })
  .validator(parse(z.object({ conversationId: id, title: z.string().max(200) })))
  .handler(({ data }) =>
    guarded(async () => {
      const { user, app } = await context();
      await app.conversations.rename(user.id, data.conversationId, data.title);
    }),
  );

export const setConversationModelFn = createServerFn({ method: 'POST' })
  .validator(parse(z.object({ conversationId: id, model: z.string().max(200) })))
  .handler(({ data }) =>
    guarded(async () => {
      const { user, app } = await context();
      await app.conversations.setModel(user.id, data.conversationId, data.model);
    }),
  );

export const deleteConversationFn = createServerFn({ method: 'POST' })
  .validator(parse(z.object({ conversationId: id })))
  .handler(({ data }) =>
    guarded(async () => {
      const { user, app } = await context();
      await app.conversations.delete(user.id, data.conversationId);
    }),
  );

/** 画面の初期表示に使う設定。秘密情報は含めない。 */
export const getChatSettingsFn = createServerFn({ method: 'GET' }).handler(() =>
  guarded(async () => {
    const { user, app } = await context();
    return {
      user: { name: user.name, email: user.email },
      models: app.models.allowed,
      defaultModel: app.models.defaultModel,
    };
  }),
);

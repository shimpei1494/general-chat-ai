import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createDatabase, migrateDatabase } from './client';
import { createConversationRepository } from './conversation-repository';
import { createUserRepository } from './user-repository';

// 実DBで確かめる。TEST_DATABASE_URLがなければ飛ばす（CIでは設定する）。
const url = process.env.TEST_DATABASE_URL;
const migrationsFolder = path.resolve(import.meta.dirname, '../../../drizzle');

describe.skipIf(!url)('PostgreSQLの会話リポジトリ', () => {
  const database = createDatabase(url ?? '');
  const conversations = createConversationRepository(database.db);
  const users = createUserRepository(database.db);
  let userId: string;
  let otherUserId: string;

  beforeAll(async () => {
    await migrateDatabase(database.pool, migrationsFolder);
  });

  beforeEach(async () => {
    await database.pool.query('truncate users cascade');
    userId = (await users.upsertByExternalId({ externalId: 'u1', email: null, name: null })).id;
    otherUserId = (await users.upsertByExternalId({ externalId: 'u2', email: null, name: null }))
      .id;
  });

  afterAll(async () => {
    await database.close();
  });

  it('初回ログインで作り、2回目は同じユーザーを更新する', async () => {
    const again = await users.upsertByExternalId({
      externalId: 'u1',
      email: 'a@example.com',
      name: 'A',
    });
    expect(again).toMatchObject({ id: userId, email: 'a@example.com', name: 'A' });
  });

  it('持ち主以外には会話を見せない', async () => {
    const conversation = await conversations.create({ userId, model: 'm1' });
    expect(await conversations.findForUser(userId, conversation.id)).not.toBeNull();
    expect(await conversations.findForUser(otherUserId, conversation.id)).toBeNull();
    expect(await conversations.delete(otherUserId, conversation.id)).toBe(false);
    expect(await conversations.rename(otherUserId, conversation.id, 'x')).toBe(false);
  });

  it('枝は最初のメッセージから末端まで古い順に返す', async () => {
    const { id } = await conversations.create({ userId, model: null });
    await conversations.appendMessage({
      id: 'u-1',
      conversationId: id,
      parentId: null,
      role: 'user',
      content: '最初',
    });
    await conversations.appendMessage({
      id: 'a-1',
      conversationId: id,
      parentId: 'u-1',
      role: 'assistant',
      content: '回答1',
      model: 'm1',
      status: 'completed',
    });
    // 再生成で同じ親の下に兄弟を作る
    await conversations.appendMessage({
      id: 'a-2',
      conversationId: id,
      parentId: 'u-1',
      role: 'assistant',
      content: '回答2',
      model: 'm2',
      status: 'stopped',
    });
    const branch = await conversations.getBranch(id, 'a-2');
    expect(branch.map((m) => m.id)).toEqual(['u-1', 'a-2']);
    expect(branch[1]).toMatchObject({ model: 'm2', status: 'stopped', parentId: 'u-1' });
    const conversation = await conversations.findForUser(userId, id);
    expect(conversation?.currentMessageId).toBe('a-2');
  });

  it('一覧は最終更新順で、タイトルの部分一致で絞れる', async () => {
    const older = await conversations.create({ userId, model: null });
    const newer = await conversations.create({ userId, model: null });
    await conversations.create({ userId: otherUserId, model: null });
    await conversations.setAutoTitle(older.id, '旅行の計画');
    await conversations.setAutoTitle(newer.id, '100%の請求書');
    for (const conversation of [newer, older]) {
      await conversations.appendMessage({
        id: `u-${conversation.id}`,
        conversationId: conversation.id,
        parentId: null,
        role: 'user',
        content: 'x',
      });
    }
    const all = await conversations.listForUser(userId, { limit: 10 });
    expect(all.map((c) => c.id)).toEqual([older.id, newer.id]);
    const found = await conversations.listForUser(userId, { titleQuery: '旅行', limit: 10 });
    expect(found.map((c) => c.id)).toEqual([older.id]);
    const percent = await conversations.listForUser(userId, { titleQuery: '%', limit: 10 });
    expect(percent.map((c) => c.id)).toEqual([newer.id]);
  });

  it('発言がまだない会話は一覧に出さない', async () => {
    const empty = await conversations.create({ userId, model: null });
    expect(await conversations.listForUser(userId, { limit: 10 })).toEqual([]);
    await conversations.appendMessage({
      id: 'u-first',
      conversationId: empty.id,
      parentId: null,
      role: 'user',
      content: 'x',
    });
    expect((await conversations.listForUser(userId, { limit: 10 })).map((c) => c.id)).toEqual([
      empty.id,
    ]);
  });

  it('利用者がタイトルを変えたら自動タイトルで上書きしない', async () => {
    const { id } = await conversations.create({ userId, model: null });
    await conversations.rename(userId, id, '自分で付けた名前');
    await conversations.setAutoTitle(id, '自動の名前');
    expect((await conversations.findForUser(userId, id))?.title).toBe('自分で付けた名前');
  });

  it('会話を消すとメッセージも消える', async () => {
    const { id } = await conversations.create({ userId, model: null });
    await conversations.appendMessage({
      id: 'u-del',
      conversationId: id,
      parentId: null,
      role: 'user',
      content: 'x',
    });
    expect(await conversations.delete(userId, id)).toBe(true);
    expect(await conversations.findMessage('u-del')).toBeNull();
  });
});

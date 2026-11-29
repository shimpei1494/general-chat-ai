import { expect, test } from '@playwright/test';

test('左にチャット一覧、右にチャット欄が表示される', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('complementary', { name: 'チャット一覧' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '最近のチャット' })).toBeVisible();
  await expect(page.getByText('何をお手伝いしましょうか？')).toBeVisible();
  await expect(page.getByPlaceholder('メッセージを入力')).toBeVisible();
  await expect(page.getByLabel('モデル')).toHaveValue('fake-large');
});

test('ヘルスチェックは秘密情報を返さない', async ({ request }) => {
  const response = await request.get('/api/health');
  expect(response.ok()).toBe(true);
  const body = await response.json();
  expect(body.status).toBe('ok');
  expect(body.llm).toMatchObject({ configured: true, models: 2 });
  expect(JSON.stringify(body)).not.toMatch(/sk-/);
});

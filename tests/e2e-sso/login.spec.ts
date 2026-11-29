import { expect, type Page, test } from '@playwright/test';

// ローカルのKeycloak（docker compose --profile auth up -d keycloak）でログインする。
async function loginAs(page: Page, username: string) {
  await page.goto('/');
  await expect(page).toHaveURL(/\/login/);
  await page.getByRole('button', { name: /でログイン/ }).click();
  await page.getByLabel(/Username or email/i).fill(username);
  await page.getByLabel('Password', { exact: true }).fill('password');
  await page.getByRole('button', { name: /Sign In/i }).click();
  await expect(page.getByRole('complementary', { name: 'チャット一覧' })).toBeVisible();
}

test('ログインしていなければログイン画面へ送り、APIも拒否する', async ({ page, request }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/login\?redirect=/);
  await expect(page.getByRole('heading', { name: 'ログイン' })).toBeVisible();
  const response = await request.get('/api/copilotkit/info');
  expect(response.status()).toBe(401);
});

test('管理者グループの社員はIdPでログインでき、管理者として表示される', async ({ page }) => {
  await loginAs(page, 'alice');
  const footer = page.locator('.sidebar-footer');
  await expect(footer).toContainText('Alice Admin');
  await expect(footer.getByText('管理者')).toBeVisible();

  await page.getByPlaceholder('メッセージを入力').fill('こんにちは');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/c\//);
  await expect(
    page.getByRole('main').getByText('fake-largeより: 「こんにちは」への回答です。'),
  ).toBeVisible();

  await footer.getByRole('button', { name: 'ログアウト' }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.goto('/');
  await expect(page).toHaveURL(/\/login/);
});

test('一般の社員は管理者にならず、他の人の会話は見えない', async ({ page }) => {
  await loginAs(page, 'bob');
  const footer = page.locator('.sidebar-footer');
  await expect(footer).toContainText('Bob Member');
  await expect(footer.getByText('管理者')).toHaveCount(0);
  await expect(page.getByText('まだ会話はありません。')).toBeVisible();
});

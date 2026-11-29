import { expect, test, type Page } from '@playwright/test';

/** 一覧や本文で他のテストと混ざらないよう、テストごとに固有の文言を使う。 */
const unique = (label: string) => `${label}-${Date.now().toString(36)}`;

async function send(page: Page, text: string) {
  const input = page.getByPlaceholder('メッセージを入力');
  await input.fill(text);
  await input.press('Enter');
}

async function startChat(page: Page, text: string) {
  await page.goto('/');
  await send(page, text);
  await expect(page).toHaveURL(/\/c\/[0-9a-f-]{36}$/);
}

test('送信すると回答がストリーミングで表示され、再読み込み後も残る', async ({ page }) => {
  const prompt = unique('旅行の相談');
  await startChat(page, prompt);
  await expect(
    page.getByRole('main').getByText(`fake-largeより: 「${prompt}」への回答です。`),
  ).toBeVisible();

  // タイトルは軽量モデルで自動で付き、一覧の先頭に出る
  const sidebar = page.getByRole('complementary', { name: 'チャット一覧' });
  await expect(sidebar.getByRole('link', { name: prompt.slice(0, 12) }).first()).toBeVisible();

  await send(page, '続きの質問');
  await expect(
    page.getByRole('main').getByText('fake-largeより: 「続きの質問」への回答です。'),
  ).toBeVisible();

  await page.reload();
  await expect(
    page.getByTestId('copilot-user-message').getByText(prompt, { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('main').getByText('fake-largeより: 「続きの質問」への回答です。'),
  ).toBeVisible();
});

test('モデルを切り替えて再生成すると、選んだモデルが答え直す', async ({ page }) => {
  const prompt = unique('再生成');
  await startChat(page, prompt);
  await expect(
    page.getByRole('main').getByText(`fake-largeより: 「${prompt}」への回答です。`),
  ).toBeVisible();

  await page.getByLabel('モデル').selectOption('fake-small');
  await page.getByRole('main').getByRole('button', { name: '再生成' }).click();
  await expect(
    page.getByRole('main').getByText(`fake-smallより: 「${prompt}」への回答です。`),
  ).toBeVisible();
  await expect(
    page.getByRole('main').getByText(`fake-largeより: 「${prompt}」への回答です。`),
  ).toHaveCount(0);

  // 再読み込みすると、選んでいる枝（再生成後）とモデルが復元される
  await page.reload();
  await expect(
    page.getByRole('main').getByText(`fake-smallより: 「${prompt}」への回答です。`),
  ).toBeVisible();
  await expect(page.getByLabel('モデル')).toHaveValue('fake-small');
});

test('発言を編集すると新しい枝で回答し直す', async ({ page }) => {
  const prompt = unique('編集前');
  await startChat(page, prompt);
  await expect(
    page.getByRole('main').getByText(`fake-largeより: 「${prompt}」への回答です。`),
  ).toBeVisible();

  await page.getByTestId('copilot-user-message').getByText(prompt, { exact: true }).hover();
  await page.getByRole('main').getByRole('button', { name: '編集' }).click();
  const edited = unique('編集後');
  await send(page, edited);
  await expect(
    page.getByRole('main').getByText(`fake-largeより: 「${edited}」への回答です。`),
  ).toBeVisible();
  await expect(
    page.getByTestId('copilot-user-message').getByText(prompt, { exact: true }),
  ).toHaveCount(0);

  await page.reload();
  await expect(
    page.getByTestId('copilot-user-message').getByText(edited, { exact: true }),
  ).toBeVisible();
});

test('停止すると途中までの回答を残し、停止したことを表示する', async ({ page }) => {
  await startChat(page, `${unique('長い回答')} [slow]`);
  await expect(page.getByRole('main').getByText(/^0 1 2/)).toBeVisible();
  await page.getByRole('button', { name: '停止' }).click();
  await expect(page.getByRole('main').getByText('回答を停止しました')).toBeVisible();

  await page.reload();
  await expect(page.getByRole('main').getByText(/^0 1 2/)).toBeVisible();
  await expect(page.getByRole('main').getByText('回答を停止しました')).toBeVisible();
});

test('LLMが失敗したら理由を表示し、失敗として残す', async ({ page }) => {
  await startChat(page, `${unique('失敗')} [error]`);
  await expect(page.getByRole('alert')).toContainText('AIの応答を取得できませんでした。');
  // 再読み込み後も会話は開ける（失敗した回答は状態付きで保存されている）
  await page.reload();
  await expect(page.getByRole('main').getByText('[error]')).toBeVisible();
});

test('一覧からタイトルで検索し、名前を変え、削除できる', async ({ page }) => {
  const prompt = unique('検索対象');
  await startChat(page, prompt);
  await expect(
    page.getByRole('main').getByText(`fake-largeより: 「${prompt}」への回答です。`),
  ).toBeVisible();
  const conversationUrl = page.url();

  const sidebar = page.getByRole('complementary', { name: 'チャット一覧' });
  const autoTitle = prompt.slice(0, 12);
  await sidebar.getByLabel('チャットを検索').fill(autoTitle);
  await expect(sidebar.getByRole('listitem')).toHaveCount(1);

  const renamed = unique('名前変更');
  await sidebar.getByRole('button', { name: `「${autoTitle}」の名前を変更` }).click();
  await sidebar.getByLabel('チャットの名前').fill(renamed);
  await sidebar.getByRole('button', { name: '名前を保存' }).click();
  await sidebar.getByLabel('チャットを検索').fill(renamed);
  await expect(sidebar.getByRole('link', { name: renamed })).toBeVisible();
  await expect(page.getByRole('heading', { name: renamed })).toBeVisible();

  await sidebar.getByRole('button', { name: `「${renamed}」を削除` }).click();
  await sidebar.getByRole('button', { name: '削除', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(sidebar.getByText('見つかりませんでした。')).toBeVisible();

  await page.goto(conversationUrl);
  await expect(page.getByRole('heading', { name: '会話を開けませんでした' })).toBeVisible();
});

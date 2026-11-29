import { createServerFn } from '@tanstack/react-start';

/**
 * 画面がログイン状態を知るためのServer Function。ログインしていなければuserはnull。
 * loginは社内IdPでログインする方式のときだけ返す（開発ユーザーではnull）。
 */
export const getViewerFn = createServerFn({ method: 'GET' }).handler(async () => {
  const { getRequest } = await import('@tanstack/react-start/server');
  const { findCurrentUser, getApp } = await import('../dependencies');
  try {
    const [user, { authenticator }] = await Promise.all([findCurrentUser(getRequest()), getApp()]);
    return {
      user: user && { name: user.name, email: user.email, isAdmin: user.isAdmin },
      login: authenticator.login && { providerName: authenticator.login.providerName },
    };
  } catch (error) {
    const { AuthError } = await import('../dependencies');
    if (error instanceof AuthError) throw new Error(error.message);
    // 接続情報などを画面へ出さない。
    console.error('ログイン状態を確認できませんでした。', error);
    throw new Error('ログイン状態を確認できませんでした。時間をおいてもう一度お試しください。');
  }
});

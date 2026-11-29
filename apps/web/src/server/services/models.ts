import type { ModelSettings } from '../env';
import { PublicError } from './errors';

/**
 * 会話で使うモデルを決める。希望が利用可能モデルになければ既定モデルへ切り替える。
 * replacedは「選んでいたモデルが外されたので既定にした」ことを画面で知らせるための値。
 */
export function resolveModel(
  settings: ModelSettings,
  requested: string | null | undefined,
): { model: string; replaced: string | null } {
  if (!settings.defaultModel) {
    throw new PublicError(
      '利用できるモデルが設定されていません。管理者に連絡してください。',
      'unavailable',
    );
  }
  if (!requested) return { model: settings.defaultModel, replaced: null };
  if (settings.allowed.includes(requested)) return { model: requested, replaced: null };
  return { model: settings.defaultModel, replaced: requested };
}

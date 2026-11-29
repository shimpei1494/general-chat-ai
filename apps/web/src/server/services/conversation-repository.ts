/**
 * 会話とメッセージの保存先（port）。具体実装はserver/dbにあり、server/dependenciesで組み立てる。
 * 用語はCONTEXT.md、メッセージの木構造はdocs/adr/0001を参照。
 */

export type MessageRole = 'user' | 'assistant';

/** AIの回答がどう終わったか。ユーザーの発言には付かない。 */
export type ResponseStatus = 'completed' | 'stopped' | 'failed';

export type MessageRecord = {
  id: string;
  conversationId: string;
  /** 直前のメッセージ。会話の最初のメッセージだけnull。 */
  parentId: string | null;
  role: MessageRole;
  content: string;
  /** 回答したモデル。ユーザーの発言ではnull。 */
  model: string | null;
  status: ResponseStatus | null;
  createdAt: Date;
};

export type ConversationRecord = {
  id: string;
  userId: string;
  title: string | null;
  /** 利用者がタイトルを変えたらtrue。以後は自動で付け直さない。 */
  titleSetByUser: boolean;
  /** 会話で選んでいるモデル。未選択ならnull（既定モデルを使う）。 */
  model: string | null;
  /** 選んでいる枝の末端のメッセージ。 */
  currentMessageId: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type ConversationSummary = Pick<ConversationRecord, 'id' | 'title' | 'updatedAt'>;

export type NewMessage = {
  id: string;
  conversationId: string;
  parentId: string | null;
  role: MessageRole;
  content: string;
  model?: string | null;
  status?: ResponseStatus | null;
};

export interface ConversationRepository {
  create(input: { userId: string; model: string | null }): Promise<ConversationRecord>;
  /** 持ち主本人の会話だけを返す。他人の会話はnull。 */
  findForUser(userId: string, conversationId: string): Promise<ConversationRecord | null>;
  /** 最終更新の新しい順。titleQueryはタイトルの部分一致（大文字小文字は区別しない）。 */
  listForUser(
    userId: string,
    options: { titleQuery?: string; limit: number },
  ): Promise<ConversationSummary[]>;
  /** 利用者によるタイトル変更。以後の自動タイトルを止める。 */
  rename(userId: string, conversationId: string, title: string): Promise<boolean>;
  /** 自動タイトル。利用者が変更済みか、すでにタイトルがあれば何もしない。 */
  setAutoTitle(conversationId: string, title: string): Promise<void>;
  setModel(userId: string, conversationId: string, model: string): Promise<boolean>;
  /** 会話とメッセージをその場で完全に消す。 */
  delete(userId: string, conversationId: string): Promise<boolean>;
  /** IDでメッセージを探す（会話をまたいだIDの衝突を確かめるため、会話で絞らない）。 */
  findMessage(messageId: string): Promise<MessageRecord | null>;
  /** 最初のメッセージからleafまでの枝を、古い順に返す。 */
  getBranch(conversationId: string, leafMessageId: string): Promise<MessageRecord[]>;
  /** メッセージを追加し、会話の選択中の枝をそのメッセージへ進め、最終更新を更新する。 */
  appendMessage(message: NewMessage): Promise<MessageRecord>;
}

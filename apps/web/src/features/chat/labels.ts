import type { CopilotChatLabels } from '@copilotkit/react-core/v2';

/** CopilotKitの画面文言の日本語化。 */
export const chatLabels: Partial<CopilotChatLabels> = {
  chatInputPlaceholder: 'メッセージを入力',
  chatInputToolbarSendButtonLabel: '送信',
  chatInputToolbarStopButtonLabel: '停止',
  chatInputToolbarAddButtonLabel: '追加',
  chatInputToolbarToolsButtonLabel: 'ツール',
  chatInputToolbarStartTranscribeButtonLabel: '音声入力',
  chatInputToolbarCancelTranscribeButtonLabel: '音声入力をやめる',
  chatInputToolbarFinishTranscribeButtonLabel: '音声入力を終える',
  assistantMessageToolbarCopyCodeLabel: 'コードをコピー',
  assistantMessageToolbarCopyCodeCopiedLabel: 'コピーしました',
  assistantMessageToolbarCopyMessageLabel: 'コピー',
  assistantMessageToolbarThumbsUpLabel: '良い回答',
  assistantMessageToolbarThumbsDownLabel: '良くない回答',
  assistantMessageToolbarReadAloudLabel: '読み上げ',
  assistantMessageToolbarRegenerateLabel: '再生成',
  userMessageToolbarCopyMessageLabel: 'コピー',
  userMessageToolbarEditMessageLabel: '編集',
  userMessageToolbarPreviousBranchLabel: '前の版',
  userMessageToolbarNextBranchLabel: '次の版',
  chatDisclaimerText: 'AIの回答は誤っていることがあります。重要な内容は確認してください。',
  chatScrollToBottomLabel: '最新へ移動',
  chatConnectingLabel: '接続しています…',
  welcomeMessageText: '何をお手伝いしましょうか？',
  reasoningMessageThinkingLabel: '考えています…',
};

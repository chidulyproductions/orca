// The one door to Orca. Every Orca name simple/ uses comes through here, so an Orca update that
// renames something breaks this file, not twenty. orca-boundary.test.ts enforces it.
import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'

export { useBots } from '@/lib/bot-catalog'
export { botRefKey, callBotRpc } from '@/lib/bot-hosts'
export { cn } from '@/lib/class-names'
export {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
export { RecoverableRenderErrorBoundary } from '@/components/error-boundaries/RecoverableRenderErrorBoundary'
export { agentJournalItemSubagentId } from '../../../shared/agent-session/journal/agent-session-journal-producer'
export type {
  AgentJournalRenderItem,
  AgentJournalSubmission
} from '../../../shared/agent-session/journal/agent-session-journal-types'
export { isStructuredAgentSessionCommandEntry } from '../../../shared/agent-session/requests/structured-agent-session-command-entry'
export { readAgentJournalTurn } from '../../../shared/agent-session/lifecycle/records/agent-session-turn-record'
export { structuredAgentTurnAnchors } from '../../../shared/native-chat/transcript/turns/native-chat-turn-membership'
export type { NativeChatMessage } from '../../../shared/native-chat/native-chat-types'
export type { StructuredPromptItem } from '../../../shared/agent-session/view/structured-agent-session-message-projection'
export { sortBotsBySidebarOrder } from '../../../shared/bots/bot-homes'
export { nativeChatBotCardsOf } from '../../../shared/native-chat/bot-cards/native-chat-bot-card-kind'
export type {
  NativeChatBlockBotCard,
  NativeChatBotCardBlock
} from '../../../shared/native-chat/bot-cards/native-chat-bot-card-kind'
export { agentSessionLatestFailureLine } from '../../../shared/agent-session/failures/agent-session-visible-failures'
export type { Bot } from '../../../shared/bot-types'
export type { BotItem } from '../../../shared/bots/bot-items'
export type { QueuedMessageCard } from '../../../shared/agent-session/view/structured-agent-session-queued-cards'
export { agentJournalSubmissionKey } from '../../../shared/agent-session/journal/agent-session-journal-item-key'
export { useStructuredAgentSession } from '@/components/native-chat/session/structured/use-structured-agent-session'
export { openBotChat } from '@/lib/bot-home-open'
export { botTarget } from '@/lib/bot-hosts'
export { BotItemMarkdown } from '@/components/bots/items/BotItemMarkdown'
export { useListedBotItemsNeedingOwner } from '@/lib/bot-catalog'
export { getStructuredAgentSessionStatusFeed } from '@/runtime/native-chat/status/structured-agent-session-status-feed'
export type { AgentSessionStatusSummary } from '../../../shared/agent-session/agent-session-wire'
export { createBot, updateBot, useHasBot, refreshBots } from '@/lib/bot-catalog'
export { subscribeToBotCatalog } from '@/lib/bot-catalog'
export { useStructuredPromptResponseHold } from '@/components/native-chat/prompts/use-structured-prompt-response-hold'
export { readBotHostListFailed } from '@/lib/bot-catalog-snapshot'
export {
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '../../../shared/execution-host/execution-host'
export { botCreateHosts, type BotCreateHost } from '@/components/bots/bot-create-hosts'
export { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
export { useAppStore } from '@/store'
export { useRuntimeStatusByEnvironmentId } from '@/store/slices/runtime-status/views/use-runtime-status-view'
export { useNativeChatHostOutage } from '@/components/native-chat/host-access/use-native-chat-host-outage'
export { connectRuntimeHostAndReloadProjects } from '@/components/status-bar/host-connections/runtime-environment-explicit-connect'
export { selectExecutionHostDisplayLabel } from '@/runtime/hosts/display/execution-host-display-label'
export { useDetectedAgents } from '@/lib/agent-session/launch/inventory/useDetectedAgents'
export {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
export type { AgentChatPermissionMode } from '../../../shared/agent-launch/permissions/agent-chat-permission-mode'
export {
  BotHostedAddProjectDialog,
  useBotHostProjects,
  useNewBotProjectField
} from '@/components/bots/BotProjectPicker'
export {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
export { DialogCancel } from '@/components/ui/dialog-parts'
export { Button } from '@/components/ui/button'
export { useBotHome } from '@/components/settings/bots/use-bot-home-file'
export {
  createRuntimePath,
  deleteRuntimePath
} from '@/runtime/files/mutations/runtime-file-mutation-client'
export { folderWorkspaceKey } from '../../../shared/workspace/identity/workspace-scope'
export {
  botHomeKey,
  botHomePath,
  readBotHomeDir,
  readBotHomeFile,
  writeBotHomeFile,
  type BotHome
} from '@/components/settings/bots/bot-home-files'
export { getDiskBaselineSignature } from '../../../shared/file-write/disk-baseline-signature'
export { isConfirmedFileNotFoundError } from '../../../shared/file-write/file-write-disk-precondition'
export { ImeInput, ImeTextarea } from '@/lib/text-input/ime/ime-text-field'
export type { BotCreateOfferRecord } from '../../../shared/bots/bot-proposal'
export {
  describeAutomationSchedule,
  formatAutomationSchedule
} from '../../../shared/automations/scheduling/automation-schedules'
export { WAIT_MAX_DEADLINE_MS } from '../../../shared/automation-once'
export { buildAutomationRrule } from '../../../shared/automations/scheduling/automation-schedule-occurrences'
export { deleteBot } from '@/lib/bot-catalog'
export { botCreateOfferState, proposalCreateParams } from '../../../shared/bots/bot-proposal'
export { useNativeChatOffer } from '@/components/native-chat/NativeChatOfferActions'
export {
  NativeChatBotKickoffContext,
  type NativeChatBotKickoffView
} from '@/components/native-chat/native-chat-bot-kickoff-view'
export {
  deleteAutomationForTarget,
  getAutomationTargetFromHostId,
  listAutomationsForTarget,
  runAutomationNowForTarget,
  updateAutomationForTarget
} from '@/components/automations/hosts/automation-host-client'
export type { Automation } from '../../../shared/automations/automation-definition'
export { onBotsChanged } from '@/lib/bots-changed-window-event'
export { BOT_CREATED_STATUS_LABEL, isBotCreatedKickoff } from '../../../shared/bot-created-kickoff'
export { readBots } from '@/lib/bot-catalog'
export { botRequestCardText } from '../../../shared/bots/bot-request-card'
export {
  botMemoryUpdatedRows,
  type BotMemoryUpdatedNote
} from '../../../shared/bots/bot-memory-updated-note'
export {
  botImportAnswer,
  botImportDoneText,
  type BotImportDone,
  type BotImportPlan
} from '../../../shared/bots/bot-import-cards'
export { NativeChatVisualOwnerContext } from '@/components/native-chat/media/visuals/native-chat-visual-owner'
export { isQuietBotResult, stripQuietBotMarker } from '../../../shared/bot-quiet-result'
export { NativeChatBotBlockCardSurface } from '@/components/native-chat/NativeChatBotCardSurface'
export { useGoogleSetupRun } from '@/components/bots/google/setup-cards/google-setup-run-store'
export { NativeChatViewTabContext } from '@/components/native-chat/pane/ownership/native-chat-view-memory'
export { isNewestGoogleSetupCard } from '../../../shared/google/google-setup-card'
export { useDeleteBot } from '@/components/bots/use-delete-bot'
export { useConfirmationDialog } from '@/components/dismiss/confirmation/confirmation-dialog-context'
export { hasAutomationSchedule } from '../../../shared/automation-event-triggers'
export { callStructuredAgentSession } from '@/runtime/native-chat/requests/structured-agent-session-call'
export { projectStructuredAgentSessionMessages } from '@/components/native-chat/conversation/projection/structured-agent-session-message-projection'
export {
  useNativeChatFind,
  type NativeChatFind
} from '@/components/native-chat/viewport/find/use-native-chat-find'
export { NativeChatFindBar } from '@/components/native-chat/viewport/find/NativeChatFindBar'
export {
  nativeChatFindGeometry,
  nativeChatFindScrollDelta
} from '@/components/native-chat/viewport/find/native-chat-find-visibility'
export { attachConvertingImages } from '@/components/native-chat/attachments/intake/native-chat-image-conversion'
export { formatNativeChatFileReference } from '../../../shared/native-chat/input/composer/agent-image-paste'
export { isAgentInlineImagePath } from '../../../shared/native-chat/input/composer/agent-inline-image-types'
export { nativeChatAttachmentDisplay } from '../../../shared/native-chat/attachments/native-chat-text-attachment-references'
export { saveNativeChatClipboardImage } from '@/components/native-chat/paste/native-chat-clipboard-image-save'
export {
  createOsFileDropSequence,
  useOsFileDropOwner
} from '@/lib/files/drop/use-os-file-drop-owner'
export { NativeChatImageAttachments } from '@/components/native-chat/media/images/NativeChatImageAttachments'
export { clipboardEventCopiedFilePaths } from '@/components/native-chat/paste/native-chat-clipboard-payload'
export { parseBotAvatar } from '../../../shared/bot-avatar'
export { useBotAvatarLook } from '@/components/bots/bot-avatar-image'
export {
  BOT_AVATAR_ACCEPT,
  BotAvatarIntakeFailure,
  avatarPngFromBlob
} from '@/components/bots/bot-avatar-intake'
export { uploadBotAvatar } from '@/lib/bot-catalog'
export {
  AGENT_SESSION_RESTART_CONTINUATION_MESSAGE,
  AGENT_SESSION_RESTART_WORK_CONTINUATION_MESSAGE
} from '../../../shared/agent-session/lifecycle/stopping/agent-session-restart-continuation'
export { validResetAt } from '../../../shared/agent-usage/rate-limits/rate-limit-reset-format'
export type {
  ProviderRateLimits,
  RateLimitWindow
} from '../../../shared/agent-usage/rate-limits/rate-limit-types'
export { useResetCountdownClock } from '@/components/status-bar/usage/useResetCountdownClock'
export { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
export type { DirEntry } from '../../../shared/file-listing/directory-entry'
export { readRuntimeFilePreview } from '@/runtime/files/reads/runtime-file-read-client'
export { openRuntimeFileWithDefaultApp } from '@/runtime/files/reads/runtime-file-default-app-open'
export {
  botMentionLabel,
  botMentionToken,
  splitBotMentions
} from '../../../shared/bots/bot-mention-context'
export { createNonSecureContextUuid } from '../../../shared/identifiers/non-secure-context-uuid'
export type { BotRequestCard, BotRequestCardReading } from '../../../shared/bots/bot-request-card'
export {
  captureInsertionTarget,
  insertText as insertDictatedText,
  registerDictationComposerTarget,
  registerDictationInputOwner
} from '@/components/dictation/dictation-insertion-target'
export {
  DICTATION_CONTROL_EVENT,
  dispatchDictationControl
} from '@/components/dictation/dictation-control-events'
export { useSendAfterDictation } from '@/components/dictation/use-dictation-queued-send'
export { loadSpeechCatalog } from '@/components/dictation/speech-model-update-check'
export {
  isSpeechModelDownloading,
  isSpeechModelReady
} from '@/components/dictation/speech-model-update-target'
export { dictationSeparators } from '../../../shared/speech/dictation/dictation-transcript-spacing'
export {
  favorsAccurateSpeechModel,
  suggestSpeechModel
} from '../../../shared/speech/models/speech-model-suggestion'
export type { SpeechModelManifest } from '../../../shared/speech/speech-types'
export { startSpeechModelDownload } from '@/components/settings/voice/speech-model-download'
export {
  handleVoiceDictationToggle,
  voiceDictationPermissionToasts
} from '@/components/settings/voice/voice-dictation-toggle'
export { getDefaultVoiceSettings } from '../../../shared/orca-profiles/constants'
export { PortalContainerContext } from '@/components/ui/portal-container-context'
export { useBotGroups } from '@/lib/bot-group-list'
export { refreshBotGroups } from '@/lib/bot-group-list'
export { callBotGroupRpc } from '@/lib/bot-group-rpc'
export { useBotGroupTranscript } from '@/components/bots/use-bot-group-transcript'
export { useBotGroupDelete } from '@/components/bots/use-bot-group-delete'
export { botErrorText } from '@/components/bots/bot-presentation'
export { chatPaneKey } from '../../../shared/agent-session/view/chat-pane-address'
export {
  botGroupCompletedReply,
  botGroupSavedTurnNoReplyKind,
  botGroupTurnHasSavedEnd,
  botGroupTurnReplyText,
  type BotGroup,
  type BotGroupMember,
  type BotGroupMessage,
  type BotGroupTurn
} from '../../../shared/bots/bot-group'
export {
  botGroupRoomTimeline,
  type BotGroupRoomRow
} from '../../../shared/bots/bot-group-room-order'
// Orca's browser page with its bar, for what a bot has open.
export const BrowserPane = lazyWithRetry(
  () => import('@/components/browser-pane/assemble-chrome/browser-workspace-pane')
)
export { DeferredBrowserContent } from '@/components/browser-pane/assemble-chrome/DeferredBrowserContent'
export { registerBrowserOverlaySlotViewport } from '@/components/browser-pane/host-guest/viewport/browser-page-viewport'
export { useBrowserGuestPaintRetention } from '@/components/browser-pane/host-guest/retention/browser-guest-paint-retention'
export { useAnyBrowserPageMountAdmission } from '@/components/browser-pane/host-guest/retention/browser-page-mount-admission'
export { closeWorkspaceBrowserTab } from '@/lib/browser/workspace/workspace-browser-tab-close'
export type {
  BrowserPage,
  BrowserWorkspace
} from '../../../shared/browser/workspaces/browser-workspace-types'
export { useTerminalBrowserRetention } from '@/components/terminal/workspace-mounting/use-terminal-browser-retention'
export type { AgentJournalQuestion } from '../../../shared/agent-session/journal/agent-session-journal-types'
export {
  agentSessionPromptQuestions,
  isValidAgentSessionQuestionAnswers,
  type AgentSessionPromptResponse,
  type AgentSessionQuestionAnswer
} from '../../../shared/agent-session/requests/prompts/agent-session-question-answer'
export { nativeChatQuestionOptionLabel } from '../../../shared/native-chat/input/questions/native-chat-question-option-label'
export { commentOnBotItem, useBotItems } from '@/components/bots/items/use-bot-items'
export { botItemPicksText } from '../../../shared/bots/bot-item-ask'
export { botItemAnswersText } from '../../../shared/bots/bot-item-answer-lines'
export { botHostTakes } from '@/components/bots/bot-host-capability'
export {
  BOTS_ITEM_COMMENT_QUESTION_ID_RUNTIME_CAPABILITY,
  BOTS_ITEM_COMMENT_REQUEST_ID_RUNTIME_CAPABILITY
} from '../../../shared/bot-runtime-capabilities'
export { BOT_IMPORT_REPLY_FILE, BOT_IMPORT_REPLY_MAX } from '../../../shared/bots/bot-import'
export { BOT_NAME_MAX_LENGTH } from '../../../shared/bot-types'

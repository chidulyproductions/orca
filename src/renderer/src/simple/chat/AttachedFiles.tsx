import {
  LOCAL_EXECUTION_HOST_ID,
  NativeChatImageAttachments,
  folderWorkspaceKey,
  useBotHome,
  type Bot
} from '../orca'
import type { AttachedFile } from './attached'

export const fileName = (path: string): string => path.split('/').findLast(Boolean) ?? path

// What Orca calls a pasted picture's file says nothing to Chi.
const label = (path: string): string =>
  /^orca-paste-.*\.png$/i.test(fileName(path)) ? 'Pasted picture' : fileName(path)

const CHIP = 'flex max-w-[240px] items-center gap-2 rounded-xl border bg-card px-3 py-1.5 text-xs'

/** What will go with the message being written. */
export function AttachedFiles({
  files,
  onRemove
}: {
  files: readonly AttachedFile[]
  onRemove: (path: string) => void
}): React.JSX.Element | null {
  return files.length === 0 ? null : (
    <div className="mb-2 flex flex-wrap gap-2" data-simple-attached>
      {files.map(({ path }) => (
        <span key={path} className={CHIP} title={path}>
          <span className="truncate">{label(path)}</span>
          <button
            type="button"
            onClick={() => onRemove(path)}
            aria-label={`Remove ${label(path)}`}
            className="shrink-0 rounded-full px-1 text-muted-foreground hover:text-foreground"
          >
            ✕
          </button>
        </span>
      ))}
    </div>
  )
}

/** What went with a message of Chi's: its pictures, and its other files by name. */
export function SentFiles({
  bot,
  pictures,
  files
}: {
  bot: Bot
  pictures: readonly string[]
  files: readonly string[]
}): React.JSX.Element {
  const home = useBotHome(bot)
  // Only this Mac's files can be read here; undefined draws a picture's name instead of the picture.
  const from =
    home && bot.hostId === LOCAL_EXECUTION_HOST_ID
      ? {
          target: { kind: 'local' as const },
          worktreeId: folderWorkspaceKey(bot.folderWorkspaceId),
          worktreePath: home.folderPath,
          expectedExecutionHostId: 'local' as const
        }
      : undefined
  return (
    <div className="mb-1 flex flex-col items-end gap-1" data-simple-sent-files>
      {pictures.length > 0 && (
        <NativeChatImageAttachments
          blocks={pictures.map((path) => ({ type: 'image-ref' as const, path }))}
          runtimeContext={from}
        />
      )}
      {files.map((path) => (
        <span key={path} className={CHIP} title={path}>
          <span className="truncate">{label(path)}</span>
        </span>
      ))}
    </div>
  )
}

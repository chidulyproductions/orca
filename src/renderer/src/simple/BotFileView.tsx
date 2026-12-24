import { useEffect, useState } from 'react'
import { fileShown, opensInApp, type FileShown } from './bot-files'
import { fileName } from './chat/AttachedFiles'
import {
  BotItemMarkdown,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  LOCAL_EXECUTION_HOST_ID,
  botHomePath,
  botTarget,
  folderWorkspaceKey,
  openRuntimeFileWithDefaultApp,
  readRuntimeFilePreview,
  type BotHome
} from './orca'
import { reportSimpleError } from './report-error'

/** One of a bot's files, read on the bot's own computer. */
export function BotFileView({
  home,
  path,
  onClose
}: {
  home: BotHome
  path: string
  onClose: () => void
}): React.JSX.Element {
  const name = fileName(path)
  const here = home.bot.hostId === LOCAL_EXECUTION_HOST_ID
  const [shown, setShown] = useState<FileShown | 'failed' | null>(null)
  const target = botTarget(home.bot)
  const worktreeId = folderWorkspaceKey(home.bot.folderWorkspaceId)
  const filePath = botHomePath(home, path)
  useEffect(() => {
    let current = true
    readRuntimeFilePreview(
      {
        target: botTarget(home.bot),
        worktreeId: folderWorkspaceKey(home.bot.folderWorkspaceId),
        worktreePath: home.folderPath
      },
      botHomePath(home, path)
    ).then(
      (read) => current && setShown(fileShown(name, read)),
      (error: unknown) => {
        console.error('[simple] show the file failed', error)
        if (current) {
          setShown('failed')
        }
      }
    )
    return () => {
      current = false
    }
  }, [home, path, name])
  const openInApp = (): void => {
    openRuntimeFileWithDefaultApp({ target, worktreeId, filePath, relativePath: path })
      .then((opened) => {
        if (!opened) {
          throw new Error('no app opened it')
        }
      })
      .catch(reportSimpleError('open the file'))
  }
  const showInFinder = (): void => {
    window.api.shell
      .openPath(filePath, LOCAL_EXECUTION_HOST_ID)
      .catch(reportSimpleError('show the file in Finder'))
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent scrollable className="max-w-[720px]">
        <DialogHeader>
          <DialogTitle>{name}</DialogTitle>
          <DialogDescription className="sr-only">A file from the bot’s folder.</DialogDescription>
        </DialogHeader>
        <div className="min-w-0" data-simple-file-view>
          <Shown name={name} shown={shown} onBroken={() => setShown('failed')} />
        </div>
        <DialogFooter>
          {here && (
            <Button size="sm" variant="outline" onClick={showInFinder}>
              Show in Finder
            </Button>
          )}
          {opensInApp(name) && (
            <Button size="sm" variant="outline" onClick={openInApp}>
              {here ? 'Open in its app' : 'Save a copy and open it…'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Shown({
  name,
  shown,
  onBroken
}: {
  name: string
  shown: FileShown | 'failed' | null
  onBroken: () => void
}): React.JSX.Element {
  if (shown === null || shown === 'failed' || shown.kind === 'other') {
    return (
      <div className="text-sm text-muted-foreground">
        {shown === null
          ? 'Looking…'
          : shown === 'failed'
            ? 'This file couldn’t be read.'
            : 'This kind of file can’t be shown here.'}
      </div>
    )
  }
  if (shown.kind === 'picture') {
    return (
      <img
        src={shown.src}
        alt={name}
        onError={onBroken}
        className="max-h-[60vh] max-w-full object-contain"
      />
    )
  }
  if (shown.kind === 'notes') {
    return <BotItemMarkdown text={shown.text} renderImages={false} />
  }
  return (
    <>
      <pre className="whitespace-pre-wrap break-words text-xs">{shown.text}</pre>
      {shown.cut && (
        <div className="mt-2 text-xs text-muted-foreground">Only the first part is shown.</div>
      )}
    </>
  )
}

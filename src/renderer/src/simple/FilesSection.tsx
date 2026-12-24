import { useEffect, useState } from 'react'
import { BotFileView } from './BotFileView'
import { listedFiles } from './bot-files'
import { readBotHomeDir, useBotHome, type Bot, type BotHome, type DirEntry } from './orca'
import { useOffline } from './use-computers'

const COULDNT_LOOK = "Couldn't look in this folder."

/** What a bot has in its own folder. */
export function FilesSection({ bot }: { bot: Bot }): React.JSX.Element {
  const home = useBotHome(bot)
  const offline = useOffline(bot) !== null
  const [open, setOpen] = useState(false)
  const [viewing, setViewing] = useState<string | null>(null)
  return (
    <details
      className="mt-2"
      data-simple-files
      // A folder's own open and close arrives here too.
      onToggle={(e) => e.target === e.currentTarget && setOpen(e.currentTarget.open)}
    >
      <summary className="cursor-pointer text-xs text-muted-foreground">Files</summary>
      {open &&
        (home && !offline ? (
          <Folder home={home} path="" onView={setViewing} />
        ) : (
          <div className="mt-1 text-sm text-muted-foreground">
            {offline ? 'Its computer can’t be reached right now.' : 'Looking…'}
          </div>
        ))}
      {home && viewing !== null && (
        <BotFileView key={viewing} home={home} path={viewing} onClose={() => setViewing(null)} />
      )}
    </details>
  )
}

function Folder({
  home,
  path,
  onView
}: {
  home: BotHome
  path: string
  onView: (path: string) => void
}): React.JSX.Element {
  const [entries, setEntries] = useState<DirEntry[] | 'failed' | null>(null)
  useEffect(() => {
    let current = true
    readBotHomeDir(home, path === '' ? '.' : path).then(
      (all) => current && setEntries(listedFiles(all)),
      (error: unknown) => {
        console.error('[simple] list the files failed', error)
        if (current) {
          setEntries('failed')
        }
      }
    )
    return () => {
      current = false
    }
  }, [home, path])
  if (entries === null || entries === 'failed' || entries.length === 0) {
    return (
      <div className="mt-1 text-sm text-muted-foreground">
        {entries === null ? 'Looking…' : entries === 'failed' ? COULDNT_LOOK : 'Nothing here yet.'}
      </div>
    )
  }
  return (
    <div className="mt-1 flex flex-col">
      {entries.map(({ name, isDirectory }) => {
        const inside = path === '' ? name : `${path}/${name}`
        return isDirectory ? (
          <SubFolder key={name} home={home} name={name} path={inside} onView={onView} />
        ) : (
          <button
            key={name}
            type="button"
            onClick={() => onView(inside)}
            className="truncate rounded-lg px-2 py-1 text-left text-sm hover:bg-accent"
          >
            {name}
          </button>
        )
      })}
    </div>
  )
}

function SubFolder({
  home,
  name,
  path,
  onView
}: {
  home: BotHome
  name: string
  path: string
  onView: (path: string) => void
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="w-full truncate rounded-lg px-2 py-1 text-left text-sm font-medium hover:bg-accent"
      >
        {open ? '▾' : '▸'} {name}
      </button>
      {open && (
        <div className="ml-4">
          <Folder home={home} path={path} onView={onView} />
        </div>
      )}
    </div>
  )
}

import { BotIcon } from './BotIcon'
import { LiveFace } from './LiveFace'
import { NewBotButton } from './NewBotButton'
import { offlineText, type Computer } from './computers'
import type { RosterBot } from './roster'
import { useOffline, useServerName } from './use-computers'
import { useBotStatus } from './use-bot-status'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
  botRefKey,
  cn,
  useDeleteBot,
  type Bot,
  type ExecutionHostId
} from './orca'

type Props = {
  bots: readonly Bot[]
  pinned: RosterBot[]
  main: RosterBot[]
  hidden: RosterBot[]
  selectedKey: string | null
  onSelect: (key: string) => void
  isPinned: (key: string) => boolean
  isHidden: (key: string) => boolean
  onTogglePin: (key: string) => void
  onToggleHide: (key: string) => void
  query: string
  onQuery: (q: string) => void
  computers: readonly Computer[]
  onAdd: (hostId: ExecutionHostId) => void
  onRename: (key: string) => void
}

function Face({ bot, color, size }: { bot: Bot | undefined; color: string; size: number }) {
  return bot ? (
    <LiveFace bot={bot} color={color} size={size} />
  ) : (
    <BotIcon color={color} size={size} />
  )
}

function Preview({ bot }: { bot: Bot }) {
  const { preview } = useBotStatus(bot)
  const offline = useOffline(bot)
  const serverName = useServerName(bot)
  const line = offline && serverName ? offlineText(offline.kind, serverName) : preview
  return line ? <span className="block truncate text-xs text-muted-foreground">{line}</span> : null
}

/** Orca's own delete: it asks first, and the bot's folder stays on the disk. */
function DeleteItem({ bot }: { bot: Bot }): React.JSX.Element {
  const askAndDelete = useDeleteBot(bot)
  return (
    <ContextMenuItem variant="destructive" onSelect={() => void askAndDelete()}>
      Delete…
    </ContextMenuItem>
  )
}

export function SimpleRoster(p: Props): React.JSX.Element {
  const orca = (key: string) => p.bots.find((b) => botRefKey(b) === key)
  const menu = (b: RosterBot, child: React.ReactNode) => {
    const ob = orca(b.key)
    return (
      <ContextMenu key={b.key}>
        <ContextMenuTrigger asChild>{child}</ContextMenuTrigger>
        <ContextMenuContent>
          <ContextMenuItem onSelect={() => p.onTogglePin(b.key)}>
            {p.isPinned(b.key) ? 'Unpin' : 'Pin'}
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => p.onToggleHide(b.key)}>
            {p.isHidden(b.key) ? 'Unhide' : 'Hide'}
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => p.onRename(b.key)}>Rename</ContextMenuItem>
          {ob && <DeleteItem bot={ob} />}
        </ContextMenuContent>
      </ContextMenu>
    )
  }
  const row = (b: RosterBot) => {
    const ob = orca(b.key)
    return menu(
      b,
      <button
        type="button"
        onClick={() => p.onSelect(b.key)}
        className={cn(
          'flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left',
          p.selectedKey === b.key ? 'bg-accent' : 'hover:bg-accent/60'
        )}
      >
        <Face bot={ob} color={b.color} size={36} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-medium">{b.name}</span>
          {ob && <Preview bot={ob} />}
        </span>
      </button>
    )
  }
  return (
    <nav className="bot-sidebar-scrollbar flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3 pb-3">
      <div className="sticky top-0 z-10 flex items-center gap-2 bg-sidebar pb-2">
        <input
          data-simple-search
          value={p.query}
          onChange={(e) => p.onQuery(e.target.value)}
          placeholder="Search"
          aria-label="Search bots"
          className="h-9 min-w-0 flex-1 rounded-full border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring"
        />
        <NewBotButton computers={p.computers} onAdd={p.onAdd} />
      </div>
      {p.pinned.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-2">
          {p.pinned.map((b) =>
            menu(
              b,
              <button
                type="button"
                onClick={() => p.onSelect(b.key)}
                className={cn(
                  'flex w-[104px] flex-col items-center gap-1.5 rounded-2xl p-2 text-xs',
                  p.selectedKey === b.key ? 'bg-accent' : 'hover:bg-accent/60'
                )}
              >
                <Face bot={orca(b.key)} color={b.color} size={64} />
                <span className="w-full truncate text-center">{b.name}</span>
              </button>
            )
          )}
        </div>
      )}
      {p.main.map(row)}
      {p.query.trim() && p.pinned.length === 0 && p.main.length === 0 && p.hidden.length === 0 && (
        <div className="px-2 py-3 text-sm text-muted-foreground">
          No bot called “{p.query.trim()}”
        </div>
      )}
      {p.hidden.length > 0 && (
        <>
          <div className="mt-4 px-2 text-xs text-muted-foreground">Hidden Bots</div>
          {p.hidden.map(row)}
        </>
      )}
    </nav>
  )
}

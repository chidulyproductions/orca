import { BotIcon } from './BotIcon'
import type { RosterBot } from './roster'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import { cn } from '@/lib/class-names'

type Props = {
  pinned: RosterBot[]
  main: RosterBot[]
  hidden: RosterBot[]
  selectedKey: string | null
  onSelect: (key: string) => void
  isPinned: (key: string) => boolean
  isHidden: (key: string) => boolean
  onTogglePin: (key: string) => void
  onToggleHide: (key: string) => void
}

export function SimpleRoster(p: Props): React.JSX.Element {
  const menu = (b: RosterBot, child: React.ReactNode) => (
    <ContextMenu key={b.key}>
      <ContextMenuTrigger asChild>{child}</ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem onSelect={() => p.onTogglePin(b.key)}>
          {p.isPinned(b.key) ? 'Unpin' : 'Pin'}
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => p.onToggleHide(b.key)}>
          {p.isHidden(b.key) ? 'Unhide' : 'Hide'}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
  const row = (b: RosterBot) =>
    menu(
      b,
      <button
        type="button"
        onClick={() => p.onSelect(b.key)}
        className={cn(
          'flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left',
          p.selectedKey === b.key ? 'bg-accent' : 'hover:bg-accent/60'
        )}
      >
        <BotIcon color={b.color} size={36} />
        <span className="truncate text-[15px] font-medium">{b.name}</span>
      </button>
    )
  return (
    <nav className="bot-sidebar-scrollbar flex h-full flex-col gap-1 overflow-y-auto px-3 pb-3">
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
                <BotIcon color={b.color} size={64} />
                <span className="w-full truncate text-center">{b.name}</span>
              </button>
            )
          )}
        </div>
      )}
      {p.main.map(row)}
      {p.hidden.length > 0 && (
        <>
          <div className="mt-4 px-2 text-xs text-muted-foreground">Hidden Bots</div>
          {p.hidden.map(row)}
        </>
      )}
    </nav>
  )
}

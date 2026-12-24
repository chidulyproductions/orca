import { Fragment, useRef, useState } from 'react'
import { BotIcon } from './BotIcon'
import { LiveFace } from './LiveFace'
import { NewBotButton } from './NewBotButton'
import type { ChatHits } from './use-chat-search'
import { offlineText, type Computer } from './computers'
import type { RosterBot } from './roster'
import { SectionHeading } from './SectionHeading'
import { moveToSection, newSection } from './sections'
import { updateSimplePrefs, useSimplePrefsState } from './simple-prefs-store'
import { useOffline, useServerName } from './use-computers'
import { useBotStatus } from './use-bot-status'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
  botRefKey,
  cn,
  createNonSecureContextUuid,
  useDeleteBot,
  type Bot,
  type ExecutionHostId
} from './orca'

type Props = {
  /** Only the bots' faces. */
  narrow: boolean
  bots: readonly Bot[]
  pinned: RosterBot[]
  main: RosterBot[]
  hidden: RosterBot[]
  selectedKey: string | null
  onSelect: (key: string) => void
  /** Found chats can be of bots the search leaves out of the list. */
  colorOf: (key: string) => string
  isPinned: (key: string) => boolean
  isHidden: (key: string) => boolean
  onTogglePin: (key: string) => void
  onToggleHide: (key: string) => void
  query: string
  onQuery: (q: string) => void
  /** Chats that hold the words searched for. */
  chatHits: ChatHits | null
  onOpenHit: (key: string) => void
  computers: readonly Computer[]
  onAdd: (hostId: ExecutionHostId) => void
  /** A new bot is being made. */
  making: boolean
  onRename: (key: string) => void
  /** The groups, drawn between the bots and the hidden ones. */
  groups: React.ReactNode
}

function Face({
  bot,
  color,
  size,
  named,
  bubble
}: {
  bot: Bot | undefined
  color: string
  size: number
  named?: boolean
  bubble?: boolean
}) {
  return bot ? (
    <LiveFace bot={bot} color={color} size={size} named={named} bubble={bubble} />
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

function FoundInChats({
  bots,
  pinned,
  main,
  hidden,
  colorOf,
  query,
  chatHits,
  onOpenHit
}: Props): React.JSX.Element | null {
  const words = query.trim()
  if (!words) {
    return null
  }
  const noBot = pinned.length === 0 && main.length === 0 && hidden.length === 0
  const looking = chatHits !== null && !chatHits.done
  const hits = (chatHits?.hits ?? []).flatMap((hit) => {
    const bot = bots.find((b) => botRefKey(b) === hit.key)
    return bot ? [{ ...hit, bot }] : []
  })
  const note = looking
    ? 'Looking in your chats…'
    : hits.length === 0 && noBot
      ? `Nothing found for “${words}”`
      : null
  return (
    <div data-simple-found>
      {hits.length > 0 && (
        <div className="mt-4 px-2 pb-1 text-xs text-muted-foreground">In your chats</div>
      )}
      {hits.map(({ key, snippet, bot }) => (
        <button
          key={key}
          type="button"
          onClick={() => onOpenHit(key)}
          className="flex w-full items-start gap-3 rounded-xl px-2 py-2 text-left hover:bg-accent/60"
        >
          <Face bot={bot} color={colorOf(key)} size={28} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{bot.name}</span>
            <span className="line-clamp-2 text-xs text-muted-foreground">
              <Snippet text={snippet} words={words} />
            </span>
          </span>
        </button>
      ))}
      {note && <div className="px-2 py-3 text-sm text-muted-foreground">{note}</div>}
      {chatHits?.missed && (
        <div className="px-2 py-1 text-xs text-muted-foreground">
          Some chats couldn’t be searched.
        </div>
      )}
    </div>
  )
}

function Snippet({ text, words }: { text: string; words: string }): React.JSX.Element {
  const at = text.toLowerCase().indexOf(words.toLowerCase())
  return at === -1 ? (
    <>{text}</>
  ) : (
    <>
      {text.slice(0, at)}
      <b className="font-semibold text-foreground">{text.slice(at, at + words.length)}</b>
      {text.slice(at + words.length)}
    </>
  )
}

export function SimpleRoster(p: Props): React.JSX.Element {
  const { sections } = useSimplePrefsState()
  // The face the Tab key is on, among the faces only.
  const [onKey, setOnKey] = useState<string | null>(null)
  const [naming, setNaming] = useState<string | null>(null)
  // A section just made, named once the menu has let go of the keyboard.
  const made = useRef<string | null>(null)
  const orca = (key: string) => p.bots.find((b) => botRefKey(b) === key)
  const menu = (b: RosterBot, child: React.ReactNode) => {
    const ob = orca(b.key)
    const own = sections.find((s) => s.bots.includes(b.key))
    return (
      <ContextMenu key={b.key}>
        <ContextMenuTrigger asChild>{child}</ContextMenuTrigger>
        <ContextMenuContent
          onCloseAutoFocus={(e) => {
            if (made.current !== null) {
              e.preventDefault()
              setNaming(made.current)
              made.current = null
            }
          }}
        >
          <ContextMenuItem onSelect={() => p.onTogglePin(b.key)}>
            {p.isPinned(b.key) ? 'Unpin' : 'Pin'}
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => p.onToggleHide(b.key)}>
            {p.isHidden(b.key) ? 'Unhide' : 'Hide'}
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => p.onRename(b.key)}>Rename</ContextMenuItem>
          {sections
            .filter((s) => s !== own)
            .map((s) => (
              <ContextMenuItem
                key={s.id}
                onSelect={() => updateSimplePrefs((prefs) => moveToSection(prefs, b.key, s.id))}
              >
                Move to {s.name}
              </ContextMenuItem>
            ))}
          {own && (
            <ContextMenuItem
              onSelect={() => updateSimplePrefs((prefs) => moveToSection(prefs, b.key, null))}
            >
              Take out of {own.name}
            </ContextMenuItem>
          )}
          {!p.narrow && (
            <ContextMenuItem
              onSelect={() => {
                const id = createNonSecureContextUuid()
                made.current = id
                updateSimplePrefs((prefs) => newSection(prefs, b.key, id))
              }}
            >
              New section…
            </ContextMenuItem>
          )}
          {ob && <DeleteItem bot={ob} />}
        </ContextMenuContent>
      </ContextMenu>
    )
  }
  const inSection = (id: string | undefined): RosterBot[] => p.main.filter((b) => b.section === id)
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
  if (p.narrow) {
    const face = (b: RosterBot) =>
      menu(
        b,
        <button
          type="button"
          onClick={() => p.onSelect(b.key)}
          onFocus={(e) => setOnKey(e.currentTarget.matches(':focus-visible') ? b.key : null)}
          onBlur={() => setOnKey(null)}
          className={cn(
            'flex shrink-0 rounded-xl p-2',
            p.selectedKey === b.key ? 'bg-accent' : 'hover:bg-accent/60'
          )}
        >
          {/* Not a label: that would hide what the face says of its status. */}
          <span className="sr-only">{b.name}</span>
          <Face bot={orca(b.key)} color={b.color} size={36} named bubble={onKey === b.key} />
        </button>
      )
    return (
      <nav className="bot-sidebar-scrollbar flex min-h-0 flex-1 flex-col items-center gap-1 overflow-y-auto pb-3">
        <div className="sticky top-0 z-10 bg-sidebar pb-2">
          <NewBotButton computers={p.computers} onAdd={p.onAdd} making={p.making} />
        </div>
        {[...p.pinned, ...inSection(undefined)].map(face)}
        {sections.map((s) =>
          inSection(s.id).length === 0 ? null : (
            <Fragment key={s.id}>
              <hr className="my-2 w-8" aria-label={s.name} title={s.name} />
              {inSection(s.id).map(face)}
            </Fragment>
          )
        )}
        {p.groups}
        {p.hidden.length > 0 && <hr className="my-2 w-8" aria-label="Hidden Bots" />}
        {p.hidden.map(face)}
      </nav>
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
        <NewBotButton computers={p.computers} onAdd={p.onAdd} making={p.making} />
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
      {inSection(undefined).map(row)}
      {sections.map((s) =>
        // A search shows only the headings it found something under.
        p.query.trim() && inSection(s.id).length === 0 ? null : (
          <Fragment key={s.id}>
            <SectionHeading section={s} editing={naming === s.id} onEdit={setNaming} />
            {inSection(s.id).map(row)}
          </Fragment>
        )
      )}
      {p.groups}
      {p.hidden.length > 0 && (
        <>
          <div className="mt-4 px-2 text-xs text-muted-foreground">Hidden Bots</div>
          {p.hidden.map(row)}
        </>
      )}
      <FoundInChats {...p} />
    </nav>
  )
}

import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import {
  LOCAL_EXECUTION_HOST_ID,
  botRefKey,
  cn,
  readBotHostListFailed,
  refreshBots,
  subscribeToBotCatalog,
  useBots,
  useHasBot,
  type ExecutionHostId
} from './orca'
import { BackgroundOk } from './BackgroundOk'
import { BotCard } from './BotCard'
import { BotIcon } from './BotIcon'
import { ProfileRow } from './ProfileRow'
import { SimpleChat } from './chat/SimpleChat'
import { SimpleRoster } from './SimpleRoster'
import { SmileWatcher } from './SmileWatcher'
import { makeBot } from './create-bot'
import { reportSimpleError } from './report-error'
import { arrangeRoster } from './roster'
import { filterRoster, nextBotName } from './roster-tools'
import { setNarrow, toggleHidden, togglePinned } from './simple-prefs'
import { coloursBeingMade } from './chat/make-bot-runs'
import { startRoutineBaseline } from './use-bot-routines'
import { useShortcuts } from './shortcuts'
import { useNotificationPress } from './use-notification-press'
import { useSaveShownColours } from './use-save-shown-colours'
import { useComputers } from './use-computers'
import { useSimpleBots } from './use-simple-bots'
import { useChatSearch } from './use-chat-search'
import type { FindRequest } from './chat/find-in-chat'
import type { SimplePrefs } from './simple-prefs'

type Props = { prefs: SimplePrefs; updatePrefs: (fn: (p: SimplePrefs) => SimplePrefs) => void }

// Constants, not inline JSX text: the apostrophe trips react/no-unescaped-entities.
const COULDNT_LOAD = "Couldn't load your bots."

export function SimpleShell({ prefs, updatePrefs }: Props): React.JSX.Element {
  const bots = useBots()
  const inputs = useSimpleBots()
  const roster = useMemo(() => arrangeRoster(inputs, prefs), [inputs, prefs])
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [card, setCard] = useState<{ open: boolean; focusName: boolean }>({
    open: false,
    focusName: false
  })
  // The full Orca bot; when it's deleted this finds nothing and the pane falls back to the prompt.
  const selected = bots.find((b) => botRefKey(b) === selectedKey) ?? null
  const shown = useMemo(() => [...roster.pinned, ...roster.main, ...roster.hidden], [roster])
  const color = shown.find((b) => b.key === selectedKey)?.color ?? '#3b82f6'
  const refOf = useCallback((key: string) => bots.find((b) => botRefKey(b) === key) ?? null, [bots])
  useSaveShownColours(inputs, shown, refOf)
  // There is no search box beside the faces, so nothing may stay filtered by one.
  const searched = prefs.narrow ? '' : query
  const visible = useMemo(() => filterRoster(roster, searched), [roster, searched])
  const chatHits = useChatSearch(bots, searched)
  // A find belongs to the bot it was asked for: opening another chat leaves it behind.
  const [find, setFind] = useState<(FindRequest & { key: string }) | null>(null)
  const askFind = (key: string, words: string | null): void => setFind({ key, query: words })
  const findAnswered = useCallback(() => setFind(null), [])
  // One create at a time: a double-click must not make two bots.
  const adding = useRef(false)
  // Chained, not try/finally: the React Compiler skips a component that has a finally clause.
  const add = (hostId: ExecutionHostId, name: string, pin: boolean): void => {
    if (adding.current) {
      return
    }
    adding.current = true
    // Colours a make-bot offer is giving out right now count too, so two new bots never match.
    makeBot(hostId, name, [...shown.map((b) => b.color), ...coloursBeingMade()])
      .then((bot) => {
        const key = botRefKey(bot)
        // Anything it sets up before Chi first opens it is new: it gets a routine card.
        startRoutineBaseline(bot)
        if (pin) {
          updatePrefs((p) => (p.pinned.includes(key) ? p : togglePinned(p, key)))
        }
        setQuery('')
        setSelectedKey(key)
        setCard({ open: false, focusName: false })
      })
      .catch(reportSimpleError('make the bot'))
      .finally(() => {
        adding.current = false
      })
  }
  const select = (key: string): void => {
    setSelectedKey(key)
    setFind(null)
    // A card left open for the old bot must not pop up for the next one.
    setCard({ open: false, focusName: false })
  }
  useNotificationPress(bots, select)
  const computers = useComputers()
  const onAdd = (hostId: ExecutionHostId): void => {
    add(
      hostId,
      nextBotName(
        'New Bot',
        bots.map((b) => b.name)
      ),
      false
    )
  }
  useShortcuts((shortcut) => {
    if (shortcut.does === 'open') {
      // The list as it is on screen, a search included.
      const bot = [...visible.pinned, ...visible.main, ...visible.hidden][shortcut.index]
      if (bot) {
        select(bot.key)
      }
    } else if (shortcut.does === 'new') {
      onAdd(LOCAL_EXECUTION_HOST_ID)
    } else if (shortcut.does === 'find') {
      if (selectedKey !== null) {
        askFind(selectedKey, null)
      }
    } else {
      updatePrefs((p) => setNarrow(p, false))
      // The box is drawn first when the list was narrow.
      requestAnimationFrame(() =>
        document.querySelector<HTMLInputElement>('[data-simple-search]')?.select()
      )
    }
  })
  // Orca's own answer: null until every host has listed, false when listed with no bots.
  const hasBot = useHasBot(true)
  // The catalog's failed flag is mutated in place; a plain read would be cached by the compiler.
  const listFailed = useSyncExternalStore(subscribeToBotCatalog, () =>
    readBotHostListFailed(LOCAL_EXECUTION_HOST_ID)
  )
  return (
    <div className="flex h-full w-full" data-simple-shell>
      <aside
        className={cn(
          'flex shrink-0 flex-col border-r bg-sidebar',
          // Room for the Mac's three window buttons above.
          prefs.narrow ? 'w-[80px]' : 'w-[300px]'
        )}
      >
        {/* macOS traffic lights sit in this strip (--window-controls-height is 0 there); it also drags the window. */}
        <div className="h-[var(--app-header-height,36px)] shrink-0 [-webkit-app-region:drag]" />
        <SimpleRoster
          {...visible}
          narrow={prefs.narrow}
          bots={bots}
          selectedKey={selected ? selectedKey : null}
          onSelect={select}
          colorOf={(k) => shown.find((b) => b.key === k)?.color ?? '#3b82f6'}
          isPinned={(k) => prefs.pinned.includes(k)}
          isHidden={(k) => prefs.hidden.includes(k)}
          onTogglePin={(k) => updatePrefs((p) => togglePinned(p, k))}
          onToggleHide={(k) => updatePrefs((p) => toggleHidden(p, k))}
          query={query}
          onQuery={setQuery}
          chatHits={chatHits}
          onOpenHit={(key) => {
            select(key)
            askFind(key, query.trim())
          }}
          computers={computers}
          onAdd={onAdd}
          onRename={(k) => {
            setSelectedKey(k)
            setCard({ open: true, focusName: true })
          }}
        />
        <ProfileRow />
      </aside>
      {selected ? (
        <SimpleChat
          key={selectedKey}
          bot={selected}
          color={color}
          onOpenCard={() => setCard({ open: true, focusName: false })}
          onSelectBot={select}
          find={find?.key === selectedKey ? find : null}
          onFindAnswered={findAnswered}
        />
      ) : listFailed ? (
        <main className="flex flex-1 flex-col items-center justify-center gap-3 text-muted-foreground">
          {COULDNT_LOAD}
          <button
            type="button"
            onClick={() => void refreshBots().catch(reportSimpleError('load your bots'))}
            className="rounded-full border px-4 py-1.5 text-sm font-medium hover:bg-accent"
          >
            Try again
          </button>
        </main>
      ) : hasBot === false ? (
        <main className="flex flex-1 flex-col items-center justify-center gap-4">
          <BotIcon color="#ef4444" size={96} />
          <button
            type="button"
            onClick={() => add(LOCAL_EXECUTION_HOST_ID, 'Chief of Staff', true)}
            className="rounded-full bg-primary px-6 py-3 text-[16px] font-semibold text-primary-foreground"
          >
            Meet your Chief of Staff
          </button>
        </main>
      ) : hasBot === null ? (
        <main className="flex-1" />
      ) : (
        <main className="flex flex-1 items-center justify-center text-muted-foreground">
          Pick a bot to start chatting.
        </main>
      )}
      {/* The open chat answers for its own bot; mounting both would answer one card twice. */}
      {bots
        .filter((b) => botRefKey(b) !== selectedKey)
        .map((b) => (
          <BackgroundOk key={botRefKey(b)} bot={b} />
        ))}
      {bots.map((b) => (
        <SmileWatcher key={botRefKey(b)} bot={b} open={botRefKey(b) === selectedKey} />
      ))}
      {selected && card.open && (
        <BotCard
          bot={selected}
          color={color}
          open={card.open}
          focusName={card.focusName}
          onOpenChange={(open) => setCard({ open, focusName: false })}
        />
      )}
    </div>
  )
}

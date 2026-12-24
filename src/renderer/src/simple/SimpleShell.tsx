import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import {
  LOCAL_EXECUTION_HOST_ID,
  botRefKey,
  cn,
  readBotHostListFailed,
  refreshBots,
  subscribeToBotCatalog,
  useBotGroups,
  useBots,
  useHasBot,
  useTerminalBrowserRetention,
  type BotGroup,
  type ExecutionHostId
} from './orca'
import { BackgroundOk } from './BackgroundOk'
import { BotCard } from './BotCard'
import { BotIcon } from './BotIcon'
import { BotPages, BotScreen } from './BotScreens'
import { ImportBotDialog, forgetImport } from './ImportBotDialog'
import { OwnWindow } from './OwnWindow'
import {
  closeOwnWindow,
  closeOwnWindows,
  openOwnWindow,
  showMainWindow,
  useOwnWindows
} from './own-windows'
import { ProfileRow } from './ProfileRow'
import { SimpleChat } from './chat/SimpleChat'
import { GroupChat } from './groups/GroupChat'
import { GroupDialog } from './groups/GroupDialog'
import { GroupList } from './groups/GroupList'
import { groupKey, isGroupKey } from './groups/group-rows'
import { SimpleRoster } from './SimpleRoster'
import { SmileWatcher } from './SmileWatcher'
import { makeBot } from './create-bot'
import { reportSimpleError } from './report-error'
import { arrangeRoster } from './roster'
import { filterRoster, nextBotName } from './roster-tools'
import { lastOpen, rememberOpen } from './last-open'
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
  const [selectedKey, setSelectedKey] = useState(lastOpen)
  useEffect(() => rememberOpen(selectedKey), [selectedKey])
  const [query, setQuery] = useState('')
  const [card, setCard] = useState<{ open: boolean; focusName: boolean }>({
    open: false,
    focusName: false
  })
  // The full Orca bot; when it's deleted this finds nothing and the pane falls back to the prompt.
  const selected = bots.find((b) => botRefKey(b) === selectedKey) ?? null
  const shown = useMemo(() => [...roster.pinned, ...roster.main, ...roster.hidden], [roster])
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
  const [making, setMaking] = useState(false)
  const [importing, setImporting] = useState(false)
  // Chained, not try/finally: the React Compiler skips a component that has a finally clause.
  const add = (hostId: ExecutionHostId, name: string, pin: boolean, oldBotSaid?: string): void => {
    if (adding.current) {
      return
    }
    adding.current = true
    setMaking(true)
    // Colours a make-bot offer is giving out right now count too, so two new bots never match.
    makeBot(hostId, name, [...shown.map((b) => b.color), ...coloursBeingMade()], oldBotSaid)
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
        if (oldBotSaid !== undefined) {
          forgetImport()
          setImporting(false)
        }
      })
      .catch(reportSimpleError('make the bot'))
      .finally(() => {
        adding.current = false
        setMaking(false)
      })
  }
  const select = (key: string): void => {
    setSelectedKey(key)
    setFind(null)
    // A card left open for the old bot must not pop up for the next one.
    setCard({ open: false, focusName: false })
  }
  // Chats in a window of their own are still drawn from here, so they go when this does (Advanced).
  const ownWindows = useOwnWindows()
  useEffect(() => closeOwnWindows, [])
  // A deleted bot has nothing left to draw.
  useEffect(() => {
    for (const key of ownWindows.keys()) {
      if (refOf(key) === null) {
        closeOwnWindow(key)
      }
    }
  }, [ownWindows, refOf])
  const colorOf = (key: string): string => shown.find((b) => b.key === key)?.color ?? '#3b82f6'
  const colorOfId = (id: string): string =>
    colorOf(botRefKey({ hostId: LOCAL_EXECUTION_HOST_ID, id }))
  const groups = useBotGroups()
  const group = groups.find((g) => groupKey(g) === selectedKey) ?? null
  // The group being made (null) or changed.
  const [groupCard, setGroupCard] = useState<{ group: BotGroup | null } | null>(null)
  const moveOut = (key: string): void => {
    if (!openOwnWindow(key)) {
      reportSimpleError('open a window for this chat')(new Error('window refused'))
    }
  }
  /** For what only the main window shows, asked for from a chat's own. */
  const selectHere = (key: string): void => {
    select(key)
    showMainWindow()
  }
  useNotificationPress(bots, select, groups)
  // Frees web pages the bots left open and nobody uses, as Orca's own window does.
  useTerminalBrowserRetention()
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
      if (selectedKey !== null && !isGroupKey(selectedKey) && !ownWindows.has(selectedKey)) {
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
    <div className="relative flex h-full w-full overflow-clip" data-simple-shell>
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
          colorOf={colorOf}
          isPinned={(k) => prefs.pinned.includes(k)}
          isHidden={(k) => prefs.hidden.includes(k)}
          onTogglePin={(k) => updatePrefs((p) => togglePinned(p, k))}
          onToggleHide={(k) => updatePrefs((p) => toggleHidden(p, k))}
          query={query}
          onQuery={setQuery}
          chatHits={chatHits}
          onOpenHit={(key) => {
            // Finding works in the main window only.
            closeOwnWindow(key)
            select(key)
            askFind(key, query.trim())
          }}
          computers={computers}
          onAdd={onAdd}
          making={making}
          groups={
            <GroupList
              narrow={prefs.narrow}
              query={searched}
              selectedKey={selectedKey}
              colorOf={colorOfId}
              onSelect={select}
              onNew={() => setGroupCard({ group: null })}
            />
          }
          onRename={(k) => {
            setSelectedKey(k)
            setCard({ open: true, focusName: true })
          }}
        />
        <ProfileRow onImport={() => setImporting(true)} />
      </aside>
      {group ? (
        <GroupChat
          key={selectedKey}
          group={group}
          colorOf={colorOfId}
          onEdit={() => setGroupCard({ group })}
        />
      ) : selected && selectedKey !== null && ownWindows.has(selectedKey) ? (
        <main
          className="flex flex-1 flex-col items-center justify-center gap-3 text-muted-foreground"
          data-simple-moved-out
        >
          {selected.name} is open in its own window.
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => moveOut(selectedKey)}
              className="rounded-full border px-4 py-1.5 text-sm font-medium hover:bg-accent"
            >
              Show it
            </button>
            <button
              type="button"
              onClick={() => closeOwnWindow(selectedKey)}
              className="rounded-full border px-4 py-1.5 text-sm font-medium hover:bg-accent"
            >
              Put it back here
            </button>
          </div>
        </main>
      ) : selected && selectedKey !== null ? (
        <>
          <SimpleChat
            key={selectedKey}
            bot={selected}
            color={colorOf(selectedKey)}
            onOpenCard={() => setCard({ open: true, focusName: false })}
            onSelectBot={select}
            find={find?.key === selectedKey ? find : null}
            onFindAnswered={findAnswered}
            ownWindow={false}
            moveWindow={() => moveOut(selectedKey)}
          />
          <BotScreen bot={selected} />
        </>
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
            disabled={making}
            onClick={() => add(LOCAL_EXECUTION_HOST_ID, 'Chief of Staff', true)}
            className="disabled:opacity-60 rounded-full bg-primary px-6 py-3 text-[16px] font-semibold text-primary-foreground"
          >
            {making ? 'Making your Chief of Staff…' : 'Meet your Chief of Staff'}
          </button>
        </main>
      ) : hasBot === null ? (
        <main className="flex-1" />
      ) : (
        <main className="flex flex-1 items-center justify-center text-muted-foreground">
          Pick a bot to start chatting.
        </main>
      )}
      {bots.map((b) => {
        const key = botRefKey(b)
        const into = ownWindows.get(key)
        return (
          into && (
            <OwnWindow key={key} into={into} title={b.name}>
              <SimpleChat
                bot={b}
                color={colorOf(key)}
                onOpenCard={() => {
                  selectHere(key)
                  setCard({ open: true, focusName: false })
                }}
                onSelectBot={selectHere}
                find={null}
                onFindAnswered={findAnswered}
                ownWindow
                moveWindow={() => {
                  closeOwnWindow(key)
                  selectHere(key)
                }}
              />
            </OwnWindow>
          )
        )
      })}
      {bots.map((b) => {
        const key = botRefKey(b)
        return <BotPages key={key} bot={b} onScreen={key === selectedKey && !ownWindows.has(key)} />
      })}
      {/* The open chat answers for its own bot; mounting both would answer one card twice. */}
      {bots
        .filter((b) => botRefKey(b) !== selectedKey && !ownWindows.has(botRefKey(b)))
        .map((b) => (
          <BackgroundOk key={botRefKey(b)} bot={b} />
        ))}
      {bots.map((b) => (
        <SmileWatcher
          key={botRefKey(b)}
          bot={b}
          shownIn={ownWindows.get(botRefKey(b)) ?? (botRefKey(b) === selectedKey ? window : null)}
        />
      ))}
      {importing && (
        <ImportBotDialog
          taken={bots.map((b) => b.name)}
          onClose={() => setImporting(false)}
          onMake={(name, said) => add(LOCAL_EXECUTION_HOST_ID, name, false, said)}
        />
      )}
      {groupCard && (
        <GroupDialog {...groupCard} onClose={() => setGroupCard(null)} onMade={select} />
      )}
      {selected && card.open && (
        <BotCard
          // Another bot's card starts afresh: a skill half written for one must not be saved for another.
          key={botRefKey(selected)}
          bot={selected}
          color={colorOf(botRefKey(selected))}
          open={card.open}
          focusName={card.focusName}
          onOpenChange={(open) => setCard({ open, focusName: false })}
        />
      )}
    </div>
  )
}

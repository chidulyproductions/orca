import { LiveFace } from '../LiveFace'
import { cn, useBotGroups, useBots, type BotGroup } from '../orca'
import { groupKey, mayJoin, membersOf, type Member } from './group-rows'

/** The groups, under their own heading in the list; the + makes one. */
export function GroupList({
  narrow,
  query,
  selectedKey,
  colorOf,
  onSelect,
  onNew
}: {
  narrow: boolean
  query: string
  selectedKey: string | null
  colorOf: (botId: string) => string
  onSelect: (key: string) => void
  onNew: () => void
}): React.JSX.Element | null {
  const bots = useBots()
  const words = query.trim().toLowerCase()
  const groups = useBotGroups().filter(
    (g) => g.hostId === 'local' && g.name.toLowerCase().includes(words)
  )
  const canMake = !words && bots.filter(mayJoin).length > 1
  if (groups.length === 0 && (narrow || !canMake)) {
    return null
  }
  const row = (group: BotGroup): React.JSX.Element => {
    const key = groupKey(group)
    const faces = <Faces members={membersOf(group, bots)} colorOf={colorOf} />
    return (
      <button
        key={key}
        type="button"
        onClick={() => onSelect(key)}
        title={narrow ? group.name : undefined}
        className={cn(
          'flex items-center gap-3 rounded-xl px-2 py-2 text-left',
          !narrow && 'w-full',
          selectedKey === key ? 'bg-accent' : 'hover:bg-accent/60'
        )}
        data-simple-group={group.id}
      >
        {faces}
        <span className={narrow ? 'sr-only' : 'min-w-0 flex-1'}>
          <span className="block truncate text-[15px] font-medium">{group.name}</span>
          {!narrow && group.latest && (
            <span className="block truncate text-xs text-muted-foreground">
              {/* No name: Chi, or a routine a bot wrote. Orca doesn't say which. */}
              {group.latest.authorName ? `${group.latest.authorName}: ` : ''}
              {group.latest.text}
            </span>
          )}
        </span>
      </button>
    )
  }
  if (narrow) {
    return (
      <>
        <hr className="my-2 w-8" aria-label="Groups" />
        {groups.map(row)}
      </>
    )
  }
  return (
    <>
      <div className="mt-4 flex items-center justify-between px-2 text-xs text-muted-foreground">
        Groups
        {canMake && (
          <button
            type="button"
            onClick={onNew}
            aria-label="New group"
            title="New group"
            className="flex size-5 items-center justify-center rounded-full text-base leading-none hover:bg-accent hover:text-foreground"
          >
            +
          </button>
        )}
      </div>
      {groups.map(row)}
    </>
  )
}

/** Every bot with its live face: the dot of one that needs Chi must show here. */
export function Faces({
  members,
  colorOf
}: {
  members: readonly Member[]
  colorOf: (botId: string) => string
}): React.JSX.Element {
  return (
    <span className="flex w-9 shrink-0 flex-wrap justify-center gap-0.5">
      {members.map(({ bot }) => (
        <LiveFace
          key={bot.id}
          bot={bot}
          color={colorOf(bot.id)}
          size={members.length > 4 ? 11 : 17}
        />
      ))}
    </span>
  )
}

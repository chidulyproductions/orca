import { useRef, useState } from 'react'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  ImeInput,
  LOCAL_EXECUTION_HOST_ID,
  botErrorText,
  callBotGroupRpc,
  refreshBotGroups,
  useBotGroupDelete,
  useBots,
  type BotGroup,
  type ExecutionHostId
} from '../orca'
import { groupKey, mayJoin } from './group-rows'

const HERE: { hostId: ExecutionHostId } = { hostId: LOCAL_EXECUTION_HOST_ID }

/** Makes a group, or changes the one given: its name, its bots, and who answers. */
export function GroupDialog({
  group,
  onClose,
  onMade
}: {
  group: BotGroup | null
  onClose: () => void
  onMade: (key: string) => void
}): React.JSX.Element {
  const bots = useBots().filter(mayJoin)
  const askAndDelete = useBotGroupDelete()
  const [name, setName] = useState(group?.name ?? '')
  const [chosen, setChosen] = useState<readonly string[]>(
    () => group?.members.map((m) => m.botId) ?? []
  )
  const [everyone, setEveryone] = useState(group?.replyMode.kind !== 'mentions')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  // Only bots still in the list: one deleted, or moved off Claude, can't be kept.
  const botIds = chosen.filter((id) => bots.some((b) => b.id === id))
  // Made, but not yet set up: trying again must not make a second one.
  const half = useRef<BotGroup | null>(null)
  const save = (): void => {
    const replyMode = { kind: everyone ? 'all' : 'mentions' }
    const title = name.trim()
    setBusy(true)
    setProblem(null)
    const there = group ?? half.current
    const saved =
      there === null
        ? callBotGroupRpc<{ group: BotGroup }>(HERE, 'bots.groups.create', { name: title, botIds })
        : Promise.resolve({ group: there })
    saved
      .then(({ group: made }) => {
        half.current = made
        // Orca lets the first bot answer unless told otherwise.
        return callBotGroupRpc<{ group: BotGroup }>(HERE, 'bots.groups.update', {
          groupId: made.id,
          revision: made.revision,
          name: title,
          botIds,
          replyMode
        })
      })
      .then(async ({ group: made }) => {
        await refreshBotGroups()
        onMade(groupKey(made))
        onClose()
      })
      .catch((error: unknown) => {
        setProblem(botErrorText(error))
        setBusy(false)
      })
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent scrollable className="max-w-[420px]" data-simple-group-dialog>
        <DialogHeader>
          <DialogTitle>{group ? 'This group' : 'New group'}</DialogTitle>
          <DialogDescription>
            Several bots in one chat. Bots on a free brain can’t join, nor ones set to act without
            asking. In a group every OK card is yours to press.
          </DialogDescription>
        </DialogHeader>
        <ImeInput
          autoFocus
          value={name}
          placeholder="Name, such as Weddings"
          onChange={(e) => setName(e.target.value)}
          aria-label="Group name"
          className="h-9 w-full rounded-xl border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring"
        />
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-xs text-muted-foreground">Who is in it</legend>
          {bots.map((bot) => (
            <label key={bot.id} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={chosen.includes(bot.id)}
                onChange={(e) =>
                  setChosen(
                    e.target.checked
                      ? [...chosen, bot.id]
                      : chosen.filter((other) => other !== bot.id)
                  )
                }
              />
              {bot.name}
            </label>
          ))}
        </fieldset>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-xs text-muted-foreground">Who answers you</legend>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              name="answers"
              checked={everyone}
              onChange={() => setEveryone(true)}
            />
            Everyone, unless I name one with @
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              name="answers"
              checked={!everyone}
              onChange={() => setEveryone(false)}
            />
            Only the ones I name with @
          </label>
        </fieldset>
        {problem && (
          <p role="alert" className="text-sm text-destructive">
            {problem}
          </p>
        )}
        <DialogFooter>
          {group && (
            <Button
              variant="ghost"
              className="mr-auto"
              disabled={busy}
              onClick={() => void askAndDelete(group).then((gone) => gone && onClose())}
            >
              Delete group…
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={busy || !name.trim() || botIds.length < 2} onClick={save}>
            {group ? 'Save' : 'Make the group'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

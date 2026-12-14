import { useEffect, useRef, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  BotHostedAddProjectDialog,
  ImeInput,
  cn,
  openBotChat,
  updateBot,
  useBotHostProjects,
  useNewBotProjectField,
  type Bot
} from './orca'
import { BotIcon } from './BotIcon'
import { permissionFor } from './brains'
import { RAINBOW } from './rainbow'
import { reportSimpleError } from './report-error'

// Design §3: exactly these three brains. The free two arrive in Plan 3 (they need Chi's free keys).
const BRAINS = [
  { label: 'Claude', agent: 'claude', ready: true },
  { label: 'Gemini · free', agent: null, ready: false },
  { label: 'Kimi · free', agent: null, ready: false }
] as const

type Props = {
  bot: Bot
  color: string
  open: boolean
  onOpenChange: (open: boolean) => void
  focusName?: boolean
}

export function BotCard({ bot, color, open, onOpenChange, focusName }: Props): React.JSX.Element {
  const [name, setName] = useState(bot.name)
  const nameRef = useRef<HTMLInputElement>(null)
  const sentName = useRef<string | null>(null)
  const projects = useBotHostProjects(bot.hostId)
  const folderNameRef = useRef<HTMLInputElement>(null)
  const field = useNewBotProjectField(
    bot.hostId,
    bot.projectId ?? undefined,
    undefined,
    folderNameRef
  )
  // Set only when "Add a folder…" is chosen: the bot and folder it was on. Orca's add dialog picks
  // the project it made through `field`; that is the only change we save. `bot` stays out of the
  // effect's dependencies so a rename or colour change elsewhere is never overwritten by it.
  const addingFolder = useRef<{ bot: Bot; from: string | undefined } | null>(null)
  useEffect(() => {
    const pending = addingFolder.current
    if (pending && field.projectId && field.projectId !== pending.from) {
      addingFolder.current = null
      // Secret grants belong to the old project, so they are cleared with the folder.
      void updateBot(pending.bot, { projectId: field.projectId, projectSecretGrants: [] }).catch(
        reportSimpleError('save the new folder')
      )
    }
  }, [field.projectId])
  useEffect(() => {
    sentName.current = null
    setName(bot.name)
  }, [bot.name, open])
  useEffect(() => {
    if (open && focusName) {
      // The dialog mounts its content a tick after `open` flips, so wait a frame before selecting.
      const id = requestAnimationFrame(() => nameRef.current?.select())
      return () => cancelAnimationFrame(id)
    }
    return undefined
  }, [open, focusName])
  const saveName = (): void => {
    const next = name.trim()
    // Escape saves and a blur may follow; the second call must not send the same rename again.
    if (next && next !== bot.name && next !== sentName.current) {
      sentName.current = next
      updateBot(bot, { name: next }).catch((error: unknown) => {
        sentName.current = null
        setName(bot.name)
        reportSimpleError('rename the bot')(error)
      })
    } else {
      setName(bot.name)
    }
  }
  const switchBrain = async (agent: 'claude'): Promise<void> => {
    await updateBot(bot, { agent, launch: null, permissionMode: permissionFor(agent) })
    // updateBot doesn't move chatSessionId; open the new brain's fresh chat, as Orca's own switch does.
    await openBotChat(bot).catch(reportSimpleError('open the new chat'))
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // Escape and click-outside unmount the card before the name field blurs, so save here.
        if (!next) {
          saveName()
        }
        onOpenChange(next)
      }}
    >
      <DialogContent className="max-w-[420px]">
        <DialogHeader className="flex-row items-center">
          <span className="mr-3 flex">
            <BotIcon color={color} size={48} />
          </span>
          <DialogTitle className="sr-only">{bot.name}</DialogTitle>
          <DialogDescription className="sr-only">
            Name, colour, brain and folder for this bot.
          </DialogDescription>
          <ImeInput
            ref={nameRef}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={saveName}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur()
              }
            }}
            aria-label="Name"
            className="min-w-0 flex-1 rounded-lg bg-transparent px-2 py-1 text-xl font-semibold outline-none focus:bg-accent"
          />
        </DialogHeader>

        <div className="text-xs text-muted-foreground">Colour</div>
        <div className="flex gap-2">
          {RAINBOW.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Colour ${c}`}
              onClick={() =>
                void updateBot(bot, { avatarColor: c }).catch(
                  reportSimpleError('change the colour')
                )
              }
              className={cn(
                'h-8 w-8 rounded-full',
                c === color && 'ring-2 ring-ring ring-offset-2'
              )}
              style={{ background: c }}
            />
          ))}
        </div>

        <div className="mt-2 text-xs text-muted-foreground">Brain</div>
        <div className="flex flex-col gap-1">
          {BRAINS.map((b) => {
            const current = b.agent !== null && bot.agent === b.agent
            return (
              <button
                key={b.label}
                type="button"
                disabled={!b.ready || current}
                onClick={() => {
                  if (b.agent) {
                    void switchBrain(b.agent).catch(reportSimpleError('change the brain'))
                  }
                }}
                className={cn(
                  'flex items-center justify-between rounded-xl border px-3 py-2 text-left text-sm',
                  current && 'border-ring bg-accent',
                  !b.ready && 'opacity-50'
                )}
              >
                <span>{b.label}</span>
                <span className="text-xs text-muted-foreground">
                  {current ? 'In use' : b.ready ? 'Starts a fresh chat' : 'Needs your free key'}
                </span>
              </button>
            )
          })}
        </div>

        <div className="mt-2 text-xs text-muted-foreground">Works in</div>
        <select
          value={bot.projectId ?? ''}
          onChange={(e) => {
            if (e.target.value === '__add__') {
              addingFolder.current = { bot, from: field.projectId }
              field.addProject.handleOpenAddProject()
              return
            }
            addingFolder.current = null
            field.setProjectId(e.target.value || null)
            // Secret grants belong to the old project; carrying them over would hand the new one
            // secrets it was never given. Orca's own picker clears them too.
            void updateBot(bot, {
              projectId: e.target.value || null,
              projectSecretGrants: []
            }).catch(reportSimpleError('change the folder'))
          }}
          aria-label="Works in"
          className="h-9 rounded-xl border bg-background px-2 text-sm"
        >
          <option value="">Its own folder</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.displayName}
            </option>
          ))}
          <option value="__add__">Add a folder…</option>
        </select>
        <BotHostedAddProjectDialog field={field} />
      </DialogContent>
    </Dialog>
  )
}

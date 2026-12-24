import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import {
  Button,
  Dialog,
  DialogCancel,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  BotHostedAddProjectDialog,
  ImeInput,
  botRefKey,
  cn,
  openBotChat,
  botTarget,
  updateBot,
  useBotHome,
  useBotHostProjects,
  useDetectedAgents,
  useNewBotProjectField,
  type Bot
} from './orca'
import { BotIcon } from './BotIcon'
import { BotLookSection } from './BotLookSection'
import { BotRulesSection } from './BotRulesSection'
import { BRAINS, brainChoice, currentBrain, type Brain } from './brains'
import { OpenCodeAskBlocked } from './ensure-opencode-asks'
import { FilesSection } from './FilesSection'
import { RAINBOW } from './rainbow'
import { RoutinesSection } from './RoutinesSection'
import { SkillsSection } from './SkillsSection'
import { reportSimpleError } from './report-error'
import { dropRecap, queueSwitchRecap } from './chat/switch-recap'
import { switchBrain } from './switch-brain'
import { useBotFace } from './use-bot-face'
import { useServerName } from './use-computers'

function reportBrainSwitchError(error: unknown): void {
  if (error instanceof OpenCodeAskBlocked) {
    console.error('[simple] change the brain refused', error)
    toast.error(error.message)
    return
  }
  reportSimpleError('change the brain')(error)
}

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
  const face = useBotFace(bot)
  const home = useBotHome(bot)
  const serverName = useServerName(bot)
  const target = botTarget(bot)
  const found = useDetectedAgents(
    target.kind === 'environment'
      ? { kind: 'runtime', environmentId: target.environmentId }
      : undefined,
    'all'
  )
  const server =
    serverName === null
      ? null
      : { name: serverName, installed: found.detectedIds, checkFailed: found.detectionFailed }
  // The brain waiting on "Switch … ? This starts a fresh chat."; null when no confirm is showing.
  const [confirming, setConfirming] = useState<Brain | null>(null)
  // switchBrain writes OpenCode's ask rules first, or refuses; a failed open of the new chat is
  // shown but doesn't undo the switch. Opening it is what Orca's own switch does.
  const inUse = currentBrain(bot)
  const switchTo = (brain: Brain): void => {
    // The new chat opens with "here's where we were" (design §4, "A recap on every brain switch").
    const key = botRefKey(bot)
    if (inUse && inUse.id !== brain.id) {
      queueSwitchRecap(key, { botName: bot.name, fromBrain: inUse.label, toBrain: brain.label })
    }
    switchBrain(bot, brain, home)
      .then(
        () => openBotChat(bot).catch(reportSimpleError('open the new chat')),
        (error: unknown) => {
          dropRecap(key)
          reportBrainSwitchError(error)
        }
      )
      .catch(reportSimpleError('change the brain'))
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
      <DialogContent
        scrollable
        className="max-w-[420px]"
        onOpenAutoFocus={(event) => {
          // Opened from the header, nothing is focused: the first key Chi types must not replace
          // the bot's name. Only Rename (focusName) selects it, in the effect above.
          if (!focusName) {
            event.preventDefault()
            if (event.currentTarget instanceof HTMLElement) {
              event.currentTarget.focus()
            }
          }
        }}
      >
        <DialogHeader className="flex-row items-center">
          <span className="mr-3 flex">
            <BotIcon color={color} size={48} {...face} />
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

        {serverName && (
          <div className="text-sm text-muted-foreground" data-simple-lives-on>
            Lives on {serverName}. It keeps working when this Mac is closed.
          </div>
        )}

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

        <BotLookSection bot={bot} color={color} />

        <div className="mt-2 text-xs text-muted-foreground">Brain</div>
        <div className="flex flex-col gap-1">
          {BRAINS.map((b) => {
            const current = inUse?.id === b.id
            const choice = brainChoice(b, { current, server })
            return (
              <button
                key={b.id}
                type="button"
                disabled={!choice.pickable}
                onClick={() => setConfirming(b)}
                className={cn(
                  'flex items-center justify-between rounded-xl border px-3 py-2 text-left text-sm',
                  current && 'border-ring bg-accent',
                  !choice.pickable && !current && 'opacity-50'
                )}
              >
                <span>{b.label}</span>
                <span className="text-xs text-muted-foreground">{choice.note}</span>
              </button>
            )
          })}
        </div>
        <Dialog
          open={confirming !== null}
          onOpenChange={(next) => {
            if (!next) {
              setConfirming(null)
            }
          }}
        >
          <DialogContent size="confirm" initialFocus="cancel">
            <DialogHeader>
              <DialogTitle>
                Switch {bot.name} to {confirming?.label}?
              </DialogTitle>
              <DialogDescription>
                This starts a fresh chat and brings the last few messages along.
                {confirming?.warning && (
                  <span className="mt-2 block text-foreground" data-simple-brain-warning>
                    {confirming.warning}
                  </span>
                )}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogCancel>Cancel</DialogCancel>
              <Button
                size="sm"
                onClick={() => {
                  const brain = confirming
                  setConfirming(null)
                  if (brain) {
                    switchTo(brain)
                  }
                }}
              >
                Switch
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <div className="mt-2 text-xs text-muted-foreground">Works in</div>
        <select
          value={bot.projectId ?? ''}
          onChange={(e) => {
            if (e.target.value === '__add__') {
              // The bot's own folder, not `field.projectId`, which is undefined until the host's
              // project list loads: comparing with that would save the current folder (and clear
              // its secret grants) when Chi cancels.
              addingFolder.current = { bot, from: bot.projectId ?? undefined }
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
        <FilesSection bot={bot} />
        <SkillsSection bot={bot} />
        <RoutinesSection bot={bot} />
        <BotRulesSection bot={bot} />
      </DialogContent>
    </Dialog>
  )
}

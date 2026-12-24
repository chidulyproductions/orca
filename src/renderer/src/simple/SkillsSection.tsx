import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { BotFileView } from './BotFileView'
import { newSkill, type BotSkill, type SkillDraft } from './bot-skills'
import {
  LOCAL_EXECUTION_HOST_ID,
  botRefKey,
  useBotHome,
  useConfirmationDialog,
  type Bot
} from './orca'
import { reportSimpleError } from './report-error'
import {
  ChangedMeanwhile,
  NameTaken,
  changeSkill,
  fileOf,
  removeSkill,
  same,
  saveSkill,
  skillsOf
} from './skill-files'
import { useOffline } from './use-computers'

const FIELD =
  'w-full rounded-lg border bg-background px-2 py-1.5 text-sm outline-none focus:ring-2 focus:ring-ring'
const BUTTON = 'rounded-full border px-3 py-1 text-xs hover:bg-accent disabled:opacity-50'
const COULDNT_LOOK = "Couldn't look at the skills."
const EMPTY: SkillDraft = { name: '', when: '', how: '' }
/** `of`: the skill being changed, as it was then; none for a new one. */
type Editing = SkillDraft & { of?: BotSkill }
// Outside the card: Esc or a click beside it closes the card with a skill half written.
const unsaved = new Map<string, Editing>()

/** What a bot has been taught: its own skills, and a new one in Chi's words. */
export function SkillsSection({ bot }: { bot: Bot }): React.JSX.Element {
  const home = useBotHome(bot)
  const offline = useOffline(bot) !== null
  const [open, setOpen] = useState(false)
  const [skills, setSkills] = useState<BotSkill[] | 'failed' | null>(null)
  const [viewing, setViewing] = useState<string | null>(null)
  const key = botRefKey(bot)
  const [draft, setShown] = useState<Editing | null>(() => unsaved.get(key) ?? null)
  const setDraft = (next: Editing | null): void => {
    if (next) {
      unsaved.set(key, next)
    } else {
      unsaved.delete(key)
    }
    setShown(next)
  }
  const [saving, setSaving] = useState(false)
  const look = useCallback((): void => {
    if (home) {
      skillsOf(home).then(setSkills, (error: unknown) => {
        console.error('[simple] list the skills failed', error)
        setSkills('failed')
      })
    }
  }, [home])
  useEffect(() => {
    if (open && !offline) {
      look()
    }
  }, [open, offline, look])
  const made = draft && newSkill(draft)
  const taken =
    made && !draft.of && Array.isArray(skills) && skills.some((s) => same(s.folder, made.folder))
  const save = (): void => {
    if (!home || !made) {
      return
    }
    setSaving(true)
    ;(draft.of ? changeSkill(home, draft.of, made.text) : saveSkill(home, made))
      .then(() => {
        setDraft(null)
        look()
      })
      .catch((error: unknown) => {
        if (error instanceof NameTaken) {
          toast.error('Something of that name is there already. Pick another name.')
        } else if (error instanceof ChangedMeanwhile) {
          toast.error('This skill was changed meanwhile. Press Cancel to see it as it is now.')
        } else {
          reportSimpleError('save the skill')(error)
        }
      })
      .finally(() => setSaving(false))
  }
  const confirm = useConfirmationDialog()
  const remove = async (skill: BotSkill): Promise<void> => {
    const sure = await confirm({
      title: `Remove “${skill.title}”?`,
      description: `${bot.name} won’t use this skill any more. It goes to your Mac’s Trash.`,
      confirmLabel: 'Remove',
      confirmVariant: 'destructive'
    })
    if (!sure || !home) {
      return
    }
    await removeSkill(home, skill.folder)
    if (unsaved.get(key)?.of?.folder === skill.folder) {
      setDraft(null)
    }
    look()
  }
  return (
    <details
      className="mt-2"
      data-simple-skills
      onToggle={(e) => e.target === e.currentTarget && setOpen(e.currentTarget.open)}
    >
      <summary className="cursor-pointer text-xs text-muted-foreground">Skills</summary>
      {offline ? (
        <Note>Its computer can’t be reached right now.</Note>
      ) : skills === null ? (
        <Note>Looking…</Note>
      ) : skills === 'failed' ? (
        <Note>{COULDNT_LOOK}</Note>
      ) : skills.length === 0 ? (
        <Note>None yet. A skill tells {bot.name} how you want one kind of job done.</Note>
      ) : (
        skills.map((skill) => (
          <SkillRow
            key={skill.folder}
            skill={skill}
            botName={bot.name}
            open={() => setViewing(fileOf(skill.folder))}
            change={
              skill.said && draft === null
                ? () => skill.said && setDraft({ ...skill.said, of: skill })
                : null
            }
            remove={
              bot.hostId === LOCAL_EXECUTION_HOST_ID && !saving
                ? () =>
                    void remove(skill).catch((error: unknown) =>
                      error instanceof ChangedMeanwhile
                        ? toast.error(
                            'This skill’s folder was changed meanwhile, so it was left alone.'
                          )
                        : reportSimpleError('remove the skill')(error)
                    )
                : null
            }
          />
        ))
      )}
      {!offline && home && Array.isArray(skills) && draft === null && (
        <button type="button" onClick={() => setDraft(EMPTY)} className={`mt-2 ${BUTTON}`}>
          Add a skill…
        </button>
      )}
      {draft && (
        <fieldset
          // Nothing typed while it is being saved could be kept.
          disabled={saving}
          className="mt-2 flex min-w-0 flex-col gap-2 rounded-xl border p-3"
        >
          <input
            aria-label="Name of the skill"
            placeholder="Name, such as Wedding timeline"
            value={draft.name}
            // Its folder has this name; what the bot wrote about it elsewhere would miss it.
            disabled={draft.of !== undefined}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            className={FIELD}
          />
          <input
            aria-label="When to use it"
            placeholder="When, such as: I ask for a timeline"
            value={draft.when}
            onChange={(e) => setDraft({ ...draft, when: e.target.value })}
            className={FIELD}
          />
          <textarea
            aria-label="How to do it"
            placeholder="How you want it done, step by step"
            value={draft.how}
            onChange={(e) => setDraft({ ...draft, how: e.target.value })}
            rows={5}
            className={`resize-y ${FIELD}`}
          />
          {taken && <Note>There is a skill of that name already.</Note>}
          <div className="flex gap-2">
            <button
              type="button"
              disabled={!made || taken === true || saving}
              onClick={save}
              className={BUTTON}
            >
              Save
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                setDraft(null)
                look()
              }}
              className={BUTTON}
            >
              Cancel
            </button>
          </div>
        </fieldset>
      )}
      {home && viewing !== null && (
        <BotFileView key={viewing} home={home} path={viewing} onClose={() => setViewing(null)} />
      )}
    </details>
  )
}

function Note({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <div className="mt-1 text-sm text-muted-foreground">{children}</div>
}

function SkillRow({
  skill,
  botName,
  open,
  change,
  remove
}: {
  skill: BotSkill
  botName: string
  open: () => void
  /** Null when it isn't in the three fields' words, or another is being written. */
  change: (() => void) | null
  remove: (() => void) | null
}): React.JSX.Element {
  return (
    <div className="mt-1 rounded-xl border">
      <button
        type="button"
        onClick={open}
        className="block w-full rounded-xl px-3 py-2 text-left hover:bg-accent"
      >
        <span className="block truncate text-sm font-medium">{skill.title}</span>
        <span className="line-clamp-2 text-xs text-muted-foreground">{skill.when}</span>
        {skill.mayAct && (
          <span className="block text-xs text-destructive">
            Says {botName} may use some tools without asking.
          </span>
        )}
      </button>
      {(change || remove) && (
        <div className="flex gap-3 px-3 pb-2 text-xs text-muted-foreground">
          {change && (
            <button
              type="button"
              onClick={change}
              aria-label={`Change ${skill.title}`}
              className="hover:text-foreground"
            >
              Change…
            </button>
          )}
          {remove && (
            <button
              type="button"
              onClick={remove}
              aria-label={`Remove ${skill.title}`}
              className="hover:text-destructive"
            >
              Remove…
            </button>
          )}
        </div>
      )}
    </div>
  )
}

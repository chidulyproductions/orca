import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { BotFileView } from './BotFileView'
import { newSkill, readSkill, type BotSkill, type SkillDraft } from './bot-skills'
import {
  botHomePath,
  botRefKey,
  botTarget,
  createRuntimePath,
  folderWorkspaceKey,
  getDiskBaselineSignature,
  readBotHomeDir,
  readBotHomeFile,
  useBotHome,
  writeBotHomeFile,
  type Bot,
  type BotHome
} from './orca'
import { reportSimpleError } from './report-error'
import { useOffline } from './use-computers'

const FIELD =
  'w-full rounded-lg border bg-background px-2 py-1.5 text-sm outline-none focus:ring-2 focus:ring-ring'
const BUTTON = 'rounded-full border px-3 py-1 text-xs hover:bg-accent disabled:opacity-50'
const COULDNT_LOOK = "Couldn't look at the skills."
const EMPTY: SkillDraft = { name: '', when: '', how: '' }
const FOLDER = 'skills'
// Outside the card: Esc or a click beside it closes the card with a skill half written.
const unsaved = new Map<string, SkillDraft>()
const FILE = 'SKILL.md'

const fileOf = (folder: string): string => `${FOLDER}/${folder}/${FILE}`

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase()

/** The real things in one place; links can lead anywhere, so they don't count. */
async function realIn(home: BotHome, path: string, kind: 'file' | 'folder'): Promise<string[]> {
  const entries = await readBotHomeDir(home, path)
  return entries
    .filter((e) => !e.isSymlink && e.isDirectory === (kind === 'folder'))
    .map((e) => e.name)
}

async function skillsOf(home: BotHome): Promise<BotSkill[]> {
  // A link or a file by that name is a failure to look, not a bot without skills.
  if (!(await folderThere(home, '.', FOLDER))) {
    return []
  }
  const folders = await realIn(home, FOLDER, 'folder')
  const read = await Promise.all(
    folders.map(async (folder) =>
      // A folder without the file is no skill; one that can't be read is a failure, said as one.
      (await realIn(home, `${FOLDER}/${folder}`, 'file')).includes(FILE)
        ? [readSkill(folder, await readBotHomeFile(home, fileOf(folder)))]
        : []
    )
  )
  return read.flat().toSorted((a, b) => (a.title < b.title ? -1 : 1))
}

class NameTaken extends Error {}

/** Whether `name` is a real folder already in `path`. Anything else there by that name, whatever its
 *  capitals (the Mac's disk takes them as one), is in the way. */
async function folderThere(home: BotHome, path: string, name: string): Promise<boolean> {
  const there = (await readBotHomeDir(home, path)).find((e) => same(e.name, name))
  if (there && (there.name !== name || !there.isDirectory || there.isSymlink)) {
    throw new NameTaken()
  }
  return there !== undefined
}

async function saveSkill(
  home: BotHome,
  { folder, text }: { folder: string; text: string }
): Promise<void> {
  const make = (path: string): Promise<void> =>
    createRuntimePath(
      {
        target: botTarget(home.bot),
        worktreeId: folderWorkspaceKey(home.bot.folderWorkspaceId),
        worktreePath: home.folderPath
      },
      botHomePath(home, path),
      'directory'
    )
  if (!(await folderThere(home, '.', FOLDER))) {
    await make(FOLDER)
  }
  const own = `${FOLDER}/${folder}`
  if (!(await folderThere(home, FOLDER, folder))) {
    await make(own)
  } else if ((await readBotHomeDir(home, own)).length > 0) {
    throw new NameTaken()
  }
  // Else an empty folder, left by a save that broke off: carry on with it.
  const saved = await writeBotHomeFile(home, fileOf(folder), text, {
    expectedSignature: getDiskBaselineSignature(''),
    allowMissing: true
  })
  if (!saved.ok) {
    throw new NameTaken()
  }
}

/** What a bot has been taught: its own skills, and a new one in Chi's words. */
export function SkillsSection({ bot }: { bot: Bot }): React.JSX.Element {
  const home = useBotHome(bot)
  const offline = useOffline(bot) !== null
  const [open, setOpen] = useState(false)
  const [skills, setSkills] = useState<BotSkill[] | 'failed' | null>(null)
  const [viewing, setViewing] = useState<string | null>(null)
  const key = botRefKey(bot)
  const [draft, setShown] = useState<SkillDraft | null>(() => unsaved.get(key) ?? null)
  const setDraft = (next: SkillDraft | null): void => {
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
  const taken = made && Array.isArray(skills) && skills.some((s) => same(s.folder, made.folder))
  const save = (): void => {
    if (!home || !made) {
      return
    }
    setSaving(true)
    saveSkill(home, made)
      .then(() => {
        setDraft(null)
        look()
      })
      .catch((error: unknown) => {
        if (error instanceof NameTaken) {
          toast.error('Something of that name is there already. Pick another name.')
        } else {
          reportSimpleError('save the skill')(error)
        }
      })
      .finally(() => setSaving(false))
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
          <button
            key={skill.folder}
            type="button"
            onClick={() => setViewing(fileOf(skill.folder))}
            className="mt-1 block w-full rounded-xl border px-3 py-2 text-left hover:bg-accent"
          >
            <span className="block truncate text-sm font-medium">{skill.title}</span>
            <span className="line-clamp-2 text-xs text-muted-foreground">{skill.when}</span>
            {skill.mayAct && (
              <span className="block text-xs text-destructive">
                Says {bot.name} may use some tools without asking.
              </span>
            )}
          </button>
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
              onClick={() => setDraft(null)}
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

import { readSkill, type BotSkill } from './bot-skills'
import {
  botHomePath,
  botTarget,
  createRuntimePath,
  deleteRuntimePath,
  folderWorkspaceKey,
  getDiskBaselineSignature,
  readBotHomeDir,
  readBotHomeFile,
  writeBotHomeFile,
  type BotHome
} from './orca'

const FOLDER = 'skills'
const FILE = 'SKILL.md'

const contextOf = (home: BotHome) => ({
  target: botTarget(home.bot),
  worktreeId: folderWorkspaceKey(home.bot.folderWorkspaceId),
  worktreePath: home.folderPath
})

export const fileOf = (folder: string): string => `${FOLDER}/${folder}/${FILE}`

export const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase()

/** The real things in one place; links can lead anywhere, so they don't count. */
async function realIn(home: BotHome, path: string, kind: 'file' | 'folder'): Promise<string[]> {
  const entries = await readBotHomeDir(home, path)
  return entries
    .filter((e) => !e.isSymlink && e.isDirectory === (kind === 'folder'))
    .map((e) => e.name)
}

export async function skillsOf(home: BotHome): Promise<BotSkill[]> {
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

/** Something else stands where the skill belongs. */
export class NameTaken extends Error {}

/** Whether `name` is a real folder already in `path`. Anything else there by that name, whatever its
 *  capitals (the Mac's disk takes them as one), is in the way. */
async function folderThere(home: BotHome, path: string, name: string): Promise<boolean> {
  const there = (await readBotHomeDir(home, path)).find((e) => same(e.name, name))
  if (there && (there.name !== name || !there.isDirectory || there.isSymlink)) {
    throw new NameTaken()
  }
  return there !== undefined
}

export async function saveSkill(
  home: BotHome,
  { folder, text }: { folder: string; text: string }
): Promise<void> {
  const make = (path: string): Promise<void> =>
    createRuntimePath(contextOf(home), botHomePath(home, path), 'directory')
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

/** The skill isn't as it was when Chi opened it: the bot changed it, or it is gone. */
export class ChangedMeanwhile extends Error {}

/** Whether the skill's own folder is still a real one: a link there could lead anywhere. */
async function stillThere(home: BotHome, folder: string): Promise<boolean> {
  try {
    return (await folderThere(home, '.', FOLDER)) && (await folderThere(home, FOLDER, folder))
  } catch (error) {
    throw error instanceof NameTaken ? new ChangedMeanwhile() : error
  }
}

/** Puts `text` in the place of what the skill said when Chi opened it, never of anything newer. */
export async function changeSkill(home: BotHome, skill: BotSkill, text: string): Promise<void> {
  const { folder } = skill
  if (
    !(await stillThere(home, folder)) ||
    !(await realIn(home, `${FOLDER}/${folder}`, 'file')).includes(FILE)
  ) {
    throw new ChangedMeanwhile()
  }
  const saved = await writeBotHomeFile(home, fileOf(folder), text, {
    expectedSignature: getDiskBaselineSignature(skill.text),
    requireLosslessUtf8: true
  })
  if (!saved.ok) {
    throw new ChangedMeanwhile()
  }
}

/** Moves the skill's folder to the Mac's Trash. Only for a bot on this Mac: a server has none. */
export async function removeSkill(home: BotHome, folder: string): Promise<void> {
  if (await stillThere(home, folder)) {
    await deleteRuntimePath(contextOf(home), botHomePath(home, `${FOLDER}/${folder}`), true)
  }
}

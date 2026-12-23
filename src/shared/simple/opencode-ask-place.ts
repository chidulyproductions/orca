import {
  OPENCODE_ASK_CONTENT,
  OPENCODE_ASK_CONTENT_BEFORE,
  OPENCODE_ASK_FILE,
  OPENCODE_ASK_FOLDER,
  openCodeAskPlan
} from './opencode-ask'

type Entry = { name: string; isDirectory: boolean; isSymlink: boolean }

const isSettingsFile = (entry: Entry): boolean => /^opencode\.jsonc?$/i.test(entry.name)

/** A bot's folder, as the window or the engine reaches it. Paths are relative to it. */
export type AskRulesHome = {
  /** Rejects when the folder can't be read. */
  list: (folder: '' | typeof OPENCODE_ASK_FOLDER) => Promise<readonly Entry[]>
  /** Null only when the file is missing; rejects when it can't be read. */
  read: (path: string) => Promise<string | null>
  makeFolder: () => Promise<void>
  /** Rejects unless the file is still as read (`existing`; null: missing). */
  write: (text: string, existing: string | null) => Promise<void>
}

/** OpenCode notices a new settings file by itself, within a second when measured on 2.5.1. Nothing
 *  may start sooner than this after the rules were written. */
export const NOTICED_AFTER_MS = 2_000

/** A hand-written opencode.json(c) can't loosen the bot's own rules, but it can add a helper or a
 *  plugin that has none. A linked one can change from outside the folder. */
async function hasOwnSettings(home: AskRulesHome, root: readonly Entry[]): Promise<boolean> {
  const own = root.filter(isSettingsFile)
  if (own.some((entry) => entry.isSymlink)) {
    return true
  }
  const texts = await Promise.all(own.map((entry) => home.read(entry.name)))
  return texts.some(
    (text) => text === null || (text.trim() !== '' && text !== OPENCODE_ASK_CONTENT_BEFORE)
  )
}

/** Finds the ask-first rules in the bot's folder ('ready'), or puts them there ('written').
 *  'blocked': other OpenCode settings are there that could get round them, so nothing was changed. */
export async function placeAskRules(home: AskRulesHome): Promise<'ready' | 'written' | 'blocked'> {
  const root = await home.list('')
  if (await hasOwnSettings(home, root)) {
    return 'blocked'
  }
  const folder = root.find((entry) => entry.name.toLowerCase() === OPENCODE_ASK_FOLDER)
  if (folder && (folder.isSymlink || !folder.isDirectory)) {
    return 'blocked'
  }
  const beside = folder ? await home.list(OPENCODE_ASK_FOLDER) : []
  // Writing through a link would land outside the bot's folder.
  if (beside.some((entry) => entry.isSymlink && isSettingsFile(entry))) {
    return 'blocked'
  }
  const existing = folder ? await home.read(OPENCODE_ASK_FILE) : null
  const plan = openCodeAskPlan(
    existing,
    beside.map((entry) => entry.name)
  )
  if (plan !== 'write') {
    return plan
  }
  if (!folder) {
    await home.makeFolder()
  }
  await home.write(OPENCODE_ASK_CONTENT, existing)
  return 'written'
}

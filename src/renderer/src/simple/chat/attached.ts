import { useSyncExternalStore } from 'react'
import {
  attachConvertingImages,
  formatNativeChatFileReference,
  isAgentInlineImagePath,
  nativeChatAttachmentDisplay
} from '../orca'

export type AttachedFile = { path: string; picture: boolean }
export type Attached = {
  files: readonly AttachedFile[]
  /** A picture is still being saved or converted. */
  busy: boolean
  problem: string | null
}

const NONE: Attached = { files: [], busy: false, problem: null }
const COULDNT = 'Couldn’t attach that. Try again.'

// Outside the chat view, as the drafts are: a chat's files wait for it while Chi looks elsewhere.
const attached = new Map<string, Attached>()
const working = new Map<string, number>()
const listeners = new Set<() => void>()

export const attachedTo = (key: string): Attached => attached.get(key) ?? NONE

function publish(key: string, change: Partial<Attached>): void {
  attached.set(key, { ...attachedTo(key), ...change })
  for (const listener of listeners) {
    listener()
  }
}

const unique = (files: readonly AttachedFile[]): AttachedFile[] => [
  ...new Map(files.map((file) => [file.path, file])).values()
]

const add = (key: string, paths: readonly string[]): void =>
  publish(key, {
    files: unique([
      ...attachedTo(key).files,
      ...paths.map((path) => ({ path, picture: isAgentInlineImagePath(path) }))
    ])
  })

export async function whileBusy(key: string, work: () => Promise<void>): Promise<void> {
  working.set(key, (working.get(key) ?? 0) + 1)
  publish(key, { busy: true, problem: null })
  try {
    await work()
  } catch {
    publish(key, { problem: COULDNT })
  } finally {
    const left = (working.get(key) ?? 1) - 1
    working.set(key, left)
    publish(key, { busy: left > 0 })
  }
}

/** Files picked, dropped or copied. A phone's photo (HEIC) first becomes one the bot can see. */
export function attachPaths(key: string, paths: readonly string[]): Promise<void> {
  return paths.length === 0
    ? Promise.resolve()
    : whileBusy(key, () =>
        attachConvertingImages(
          paths.map((path) => ({ path, chipId: path })),
          {
            destination: 'chat-store',
            isAbandoned: () => false,
            attach: async (ready) =>
              add(
                key,
                ready.map((file) => file.path)
              ),
            setNotice: (problem) => publish(key, { problem })
          }
        )
      )
}

/** A picture with no file behind it; `save` writes it to one. */
export function attachPicture(key: string, save: () => Promise<string | null>): Promise<void> {
  return whileBusy(key, async () => {
    const path = await save()
    if (path === null) {
      publish(key, { problem: COULDNT })
      return
    }
    add(key, [path])
  })
}

export const detach = (key: string, path: string): void =>
  publish(key, { files: attachedTo(key).files.filter((file) => file.path !== path), problem: null })

/** Empties the box's files into a message. */
export function takeAttached(key: string): readonly AttachedFile[] {
  const { files } = attachedTo(key)
  if (files.length > 0) {
    publish(key, { files: [], problem: null })
  }
  return files
}

export const putBack = (
  key: string,
  files: readonly AttachedFile[],
  problem: string | null = null
): void => publish(key, { files: unique([...files, ...attachedTo(key).files]), problem })

/** The message as Orca sends one: pictures beside the words, other files named at their end. */
export function messageWith(
  text: string,
  files: readonly AttachedFile[],
  /** A brain that can't look at pictures is given their names instead. */
  seesPictures = true
): { text: string; pictures: { path: string; previewUri: string }[] } {
  const named = files.filter((file) => !(file.picture && seesPictures))
  const names = named.map((file) => formatNativeChatFileReference(file.path)).join(' ')
  return {
    text: names ? [text, names].filter((part) => part.trim()).join('\n\n') : text,
    pictures: files
      .filter((file) => file.picture && seesPictures)
      .map(({ path }) => ({ path, previewUri: path }))
  }
}

const NAME = String.raw`@(?:"/(?:\\"|[^"])*"|'/[^']*'|/\S+)`
const NAMES_AT_END = new RegExp(`(?:^|\\n\\n)(${NAME}(?: ${NAME})*)$`)

/** A sent message taken apart again, to show it. Orca's own reading misses folders and names with no
 *  ending, so the line `messageWith` adds is read first. Not for deciding what Chi asked for. */
export function readAttached(text: string): { text: string; paths: string[] } {
  const end = NAMES_AT_END.exec(text)
  if (!end?.[1]) {
    return nativeChatAttachmentDisplay(text)
  }
  const paths = (end[1].match(new RegExp(NAME, 'g')) ?? []).map((name) =>
    /^@["']/.test(name) ? name.slice(2, -1).replace(/\\"/g, '"') : name.slice(1)
  )
  return { text: text.slice(0, end.index), paths: [...new Set(paths)] }
}

export function useAttached(key: string): Attached {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    () => attachedTo(key)
  )
}

export function forgetAttachedForTests(): void {
  attached.clear()
  working.clear()
}

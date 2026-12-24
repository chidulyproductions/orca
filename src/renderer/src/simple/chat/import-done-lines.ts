import type { BotImportDone } from '../orca'

/** The bot writes these, so a line break in one could pass for a line of the window's own. */
const flat = (value: string): string => value.replace(/\s+/g, ' ')
export const onOneLine = (done: BotImportDone): BotImportDone => ({
  ...done,
  app: flat(done.app),
  name: flat(done.name),
  created: done.created.map((c) => ({
    ...c,
    what: flat(c.what),
    ...(c.detail === undefined ? {} : { detail: flat(c.detail) })
  })),
  stayed: done.stayed.map(flat)
})

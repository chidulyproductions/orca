import {
  AGENT_SESSION_RESTART_CONTINUATION_MESSAGE,
  AGENT_SESSION_RESTART_WORK_CONTINUATION_MESSAGE
} from '../orca'

const NOTES = [
  AGENT_SESSION_RESTART_CONTINUATION_MESSAGE,
  AGENT_SESSION_RESTART_WORK_CONTINUATION_MESSAGE
]
// What Orca adds when the bot was stopped on a question of its own.
const ADDED = /^\s+Your question to the user was still waiting for an answer when Orca stopped\./

/** What Orca tells a bot to carry on with after a restart. It is sent as a user's message without a
 *  mark of its own, but Chi never typed it. Only the whole note, with nothing of his after it. For
 *  showing only: nothing is allowed by it. */
export const isRestartNote = (text: string): boolean =>
  NOTES.some((note) => {
    const rest = text.trim().startsWith(note) ? text.trim().slice(note.length) : null
    return rest === '' || (rest !== null && ADDED.test(rest))
  })

/** The same for the list's line, which may be cut short. */
export const isRestartLine = (line: string): boolean => {
  const kept = line.replace(/(?:…|\.{3})$/, '').trimEnd()
  return isRestartNote(line) || (kept.length >= 50 && NOTES.some((note) => note.startsWith(kept)))
}

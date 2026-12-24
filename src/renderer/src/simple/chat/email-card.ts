import { readEmailCommand, type Email } from './email-command'
import type { SavedDraft } from './email-drafts'
import type { OkButton } from './ok-buttons'
import type { OkCard } from './ok-cards'

const WHOM = {
  new: 'nobody yet',
  forward: 'nobody yet',
  // Gmail picks: often the sender, but an email can ask for answers to go elsewhere.
  answer: 'the address it takes answers at, shown before you send',
  'answer-all': 'everyone on it, shown before you send'
}

function shown(email: Email, to: string | null): string {
  const lines = [
    ['From', email.from ?? 'the usual Google account'],
    ['To', email.to && to ? `${to}, ${email.to}` : (email.to ?? to)],
    ['Cc', email.cc],
    ['Bcc', email.bcc],
    ['Subject', email.subject],
    ['Attached', email.attached]
  ].flatMap(([name, value]) => (value ? [`${name}: ${value}`] : []))
  const words = email.body === '' ? '(no words)' : email.body
  return [lines.join('\n'), words].filter(Boolean).join('\n\n')
}

const named = (buttons: readonly OkButton[], yes: string, no: string): OkButton[] =>
  buttons.map((b) => ({
    ...b,
    label: b.label === 'OK' ? yes : b.label === 'Dismiss' ? no : b.label
  }))

/** The card for saving, changing or sending an email, with the email in view; null for any other
 *  command. `draft`: what this chat last saved under a ref. */
export function emailCard(
  command: string,
  buttons: readonly OkButton[],
  draft: (ref: string) => SavedDraft | null
): Pick<OkCard, 'text' | 'summary' | 'warning' | 'note' | 'buttons'> | null {
  const read = readEmailCommand(command)
  if (read === null) {
    return null
  }
  if (read.does === 'save') {
    const answers = read.kind === 'answer' || read.kind === 'answer-all'
    const what = { new: 'an email', forward: 'an email it passes on' }
    return {
      text: `Wants to save ${answers ? 'an answer to an email' : what[read.kind === 'forward' ? 'forward' : 'new']} as a draft. Nothing is sent.`,
      summary: shown(read.email, answers || !read.email.to ? WHOM[read.kind] : null),
      buttons: named(buttons, 'Save draft', 'Discard')
    }
  }
  if (read.does === 'change') {
    const { email } = read
    // Said apart: the new words could be written to look like people and a subject.
    const people = [email.to, email.cc, email.bcc, email.subject].some((each) => each !== null)
    return {
      text: 'Wants to change an email draft. Nothing is sent.',
      summary: [
        shown({ ...email, body: null }, null),
        people ? null : 'People and subject stay as they are.',
        email.body === null
          ? 'The words stay as they are.'
          : `New words:\n${email.body || '(no words)'}`
      ]
        .filter(Boolean)
        .join('\n\n'),
      buttons: named(buttons, 'Change draft', 'Leave it')
    }
  }
  const saved = draft(read.ref)
  const words = saved?.body ?? null
  return {
    text: 'Send this email?',
    summary: saved
      ? shown(saved, saved.to ? null : 'nobody yet')
      : `From: ${read.from ?? 'the usual Google account'}`,
    ...(words === null
      ? {
          warning:
            'CrockBot can’t show all this email says. Read it in Gmail’s drafts before you send it.'
        }
      : saved?.quotes
        ? { warning: 'The email it answers or passes on goes along below these words.' }
        : {}),
    ...(words === null
      ? {}
      : {
          note: 'As saved in this chat. If the draft was changed anywhere else since, the changed one goes out.'
        }),
    buttons: named(buttons, 'Send', 'Don’t send')
  }
}

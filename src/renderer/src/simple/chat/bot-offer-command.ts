import { flagPairs, orcaCommandWords } from './orca-command'

/** A new bot a bot suggests to Chi, read from the exact shell command an approval is for. */
export type BotOfferCommand = { name: string; purpose: string }

// Left out on purpose, so a command using them still asks: --on / --environment / --pairing-code
// (another computer), --worktree (hands the new bot projects), --agent / --model / --effort
// (another brain), --template (words the command doesn't show).
const OFFER_FLAGS: ReadonlySet<string> = new Set(['--name', '--purpose'])

/** The bot a command suggests, when the whole command is one plain `bot create --offer` with a name
 *  and a purpose, as Orca teaches it. It only puts a card in the bot's own chat; whether that bot is
 *  then made is decided there (make-bot-mode.ts). Null for everything else. */
export function readBotOfferCommand(full: string): BotOfferCommand | null {
  const [group, verb, offer, ...rest] = orcaCommandWords(full) ?? []
  if (group !== 'bot' || verb !== 'create' || offer !== '--offer') {
    return null
  }
  const given = flagPairs(rest, OFFER_FLAGS)
  const name = given?.get('--name')?.trim()
  const purpose = given?.get('--purpose')?.trim()
  return name && purpose ? { name, purpose } : null
}

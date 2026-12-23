import { botRefKey, type Bot } from './orca'
import { ASK_KINDS, forgetAlways, rulesFor, setAskFirst, type AskKind } from './simple-prefs'
import { useSimplePrefs } from './use-simple-prefs'

const WORDS: Record<AskKind, string> = {
  files: 'Saving files in its own folder',
  folders: 'Making folders in its own folder',
  todos: 'Changing its own to-do list',
  notes: 'Searching its own notes',
  routines: 'Setting a routine or reminder you asked for',
  mail: 'Messages between it and your other bots',
  bots: 'Suggesting a new bot you asked for',
  lists: 'Looking at your lists of bots, chats, routines and projects'
}

/** What a bot does without an OK card, and Chi's two lists over it: "Ask first" and "Never ask"
 *  (docs/designs/always-allow.md). */
export function BotRulesSection({ bot }: { bot: Bot }): React.JSX.Element {
  const [prefs, update] = useSimplePrefs()
  const key = botRefKey(bot)
  const rules = rulesFor(prefs, key)
  if (bot.agent !== 'claude') {
    return (
      <div className="mt-2 text-xs text-muted-foreground">
        This brain shows an OK card for everything it does.
      </div>
    )
  }
  return (
    <details className="mt-2" data-simple-bot-rules>
      <summary className="cursor-pointer text-xs text-muted-foreground">
        What it does without asking
      </summary>
      <div className="mt-2 text-xs text-muted-foreground">Ask first (tick to get a card)</div>
      {ASK_KINDS.map((kind) => (
        <label key={kind} className="mt-1 flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 size-4 shrink-0"
            checked={rules.ask.includes(kind)}
            onChange={(event) => {
              const ask = event.target.checked
              update((p) => setAskFirst(p, key, kind, ask))
            }}
          />
          {WORDS[kind]}
        </label>
      ))}
      <div className="mt-3 text-xs text-muted-foreground">Never ask</div>
      {rules.never.length === 0 ? (
        <div className="mt-1 text-sm text-muted-foreground">
          Nothing yet. Some OK cards have an “Always allow” button.
        </div>
      ) : (
        rules.never.map((command) => (
          <div key={command} className="mt-1 flex items-start gap-2">
            <code className="min-w-0 flex-1 break-all rounded bg-muted px-2 py-1 text-xs">
              {command}
            </code>
            <button
              type="button"
              aria-label={`Remove ${command}`}
              onClick={() => update((p) => forgetAlways(p, key, command))}
              className="shrink-0 rounded-full border px-3 py-1 text-xs hover:bg-accent"
            >
              Remove
            </button>
          </div>
        ))
      )}
    </details>
  )
}

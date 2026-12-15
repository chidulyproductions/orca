import type { AgentChatPermissionMode } from './orca'

// OpenCode's own keyless free model (docs/research/2026-12-14-free-brains.md, route a). Listed by
// `opencode models` on 2026-12-14 (opencode v2.5.1); keyless promo models can be withdrawn.
const DEEPSEEK_FREE_MODEL = 'opencode/deepseek-v4.1-flash-free'
// From the research note (Google's free Flash-Lite tier). Not verified on 2026-12-14: OpenCode lists
// no google/ models until a key is added, and there is no key on this Mac.
const GEMINI_FREE_MODEL = 'google/gemini-3.5-flash-lite'

export type Brain = {
  id: 'claude' | 'deepseek-free' | 'gemini-free'
  label: string
  agent: 'claude' | 'opencode'
  model: string | null
  free: boolean
  /** False while the brain can't run here yet (Gemini needs Chi's free key); shown greyed. */
  pickable: boolean
}

// No free Kimi exists today (research note), so there is no Kimi brain.
export const BRAINS: readonly Brain[] = [
  { id: 'claude', label: 'Claude', agent: 'claude', model: null, free: false, pickable: true },
  {
    id: 'deepseek-free',
    label: 'DeepSeek · free',
    agent: 'opencode',
    model: DEEPSEEK_FREE_MODEL,
    free: true,
    pickable: true
  },
  {
    id: 'gemini-free',
    label: 'Gemini · free',
    agent: 'opencode',
    model: GEMINI_FREE_MODEL,
    free: true,
    pickable: false
  }
]

/** The brain a bot runs on, or null when it runs on something this list doesn't offer. */
export function currentBrain(bot: {
  agent: string
  launch?: { model?: string } | null
}): Brain | null {
  // Any Claude model is the Claude brain.
  if (bot.agent === 'claude') {
    return BRAINS.find((b) => b.id === 'claude') ?? null
  }
  return (
    BRAINS.find(
      (b) => b.agent === bot.agent && b.model !== null && b.model === bot.launch?.model
    ) ?? null
  )
}

/** Whether a bot can be moved to this brain, and the words beside it. `server`: the one the bot
 *  lives on, with the agent programs found there (null until it has answered). */
export function brainChoice(
  brain: Brain,
  at: {
    current: boolean
    server: { name: string; installed: readonly string[] | null; checkFailed?: boolean } | null
  }
): { pickable: boolean; note: string } {
  if (at.current) {
    return { pickable: false, note: 'In use' }
  }
  if (!brain.pickable) {
    return { pickable: false, note: 'Needs your free key' }
  }
  if (at.server && at.server.installed === null) {
    const note = at.server.checkFailed ? 'Couldn’t check' : 'Checking'
    return { pickable: false, note: `${note} ${at.server.name}${at.server.checkFailed ? '' : '…'}` }
  }
  return at.server && !at.server.installed?.includes(brain.agent)
    ? { pickable: false, note: `Not set up on ${at.server.name}` }
    : { pickable: true, note: 'Starts a fresh chat' }
}

/** The bot update that moves it to this brain. */
export function brainUpdate(brain: Brain): {
  agent: Brain['agent']
  launch: { model: string } | null
} {
  return { agent: brain.agent, launch: brain.model ? { model: brain.model } : null }
}

/** Step 0 (docs/research/2026-12-13-claude-quiet-mode.md): `auto` wrote outside the bot's folder
 *  without asking, and `accept-edits` deleted files without asking, so no quiet mode passed.
 *  Claude therefore asks like every other brain. */
const CLAUDE_MODE: AgentChatPermissionMode = 'ask'

/** The permission mode a new bot of this brain starts with. Never Orca's Full access default. */
export function permissionFor(agent: string): AgentChatPermissionMode {
  return agent === 'claude' ? CLAUDE_MODE : 'ask'
}

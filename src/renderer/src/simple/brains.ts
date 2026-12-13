import type { AgentChatPermissionMode } from './orca'

/** Step 0 (docs/research/2026-12-13-claude-quiet-mode.md): `auto` wrote outside the bot's folder
 *  without asking, and `accept-edits` deleted files without asking, so no quiet mode passed.
 *  Claude therefore asks like every other brain. */
const CLAUDE_MODE: AgentChatPermissionMode = 'ask'

/** The permission mode a new bot of this brain starts with. Never Orca's Full access default. */
export function permissionFor(agent: string): AgentChatPermissionMode {
  return agent === 'claude' ? CLAUDE_MODE : 'ask'
}

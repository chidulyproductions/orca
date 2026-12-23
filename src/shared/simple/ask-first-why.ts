/** Why the engine refused to start a free bot, in words for Chi. The chat window shows these alone,
 *  without Orca's own sentence around them. */
export const ASK_FIRST_WHY = {
  mode: 'This bot isn’t set to ask first. Free brains only run when they ask before acting.',
  folder: 'This chat doesn’t run in the bot’s own folder, where its ask-first rules are.',
  settings:
    'This bot’s folder has its own OpenCode settings, which could let it act without asking. Check opencode.json and the .opencode folder.',
  unknown: 'Orca couldn’t check that this bot asks before it acts.'
}

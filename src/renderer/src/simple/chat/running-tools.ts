import { agentJournalItemSubagentId, type AgentJournalRenderItem } from '../orca'
import type { RunningTool } from './ok-cards'

/** The bot's own running tool calls (sub-agents' left out): what an OpenCode approval is for. */
export const runningTools = (journal: readonly AgentJournalRenderItem[]): RunningTool[] =>
  journal.flatMap((item) =>
    item.body.kind === 'tool-call' &&
    item.body.state === 'running' &&
    agentJournalItemSubagentId(item) === null
      ? [{ name: item.body.name, input: item.body.input }]
      : []
  )

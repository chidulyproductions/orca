import { useState } from 'react'
import {
  BotItemMarkdown,
  botGroupCompletedReply,
  callBotRpc,
  type AgentJournalRenderItem,
  type BotGroup
} from '../orca'
import { reportSimpleError } from '../report-error'

// Orca sends a group's long answers cut to this many letters, with … at the end.
const CUT_AT = 4000

/** What a bot said in a group; the rest of a long answer comes on asking. */
export function SaidText({
  group,
  turnId,
  text
}: {
  group: BotGroup
  turnId: string
  text: string
}): React.JSX.Element {
  const [whole, setWhole] = useState<string | null>(null)
  const cut = whole === null && text.length > CUT_AT && text.includes('…', CUT_AT - 2)
  const readOn = (): void => {
    callBotRpc<{ items: AgentJournalRenderItem[] }>(group, 'bots.groups.turnRows', {
      groupId: group.id,
      operationId: turnId
    })
      .then(({ items }) => {
        const full = botGroupCompletedReply(items)?.full
        if (!full) {
          throw new Error('the rest is gone')
        }
        setWhole(full)
      })
      .catch(reportSimpleError('get the rest of this answer'))
  }
  return (
    <>
      <BotItemMarkdown text={whole ?? text} className="text-[15px] leading-[22px]" />
      {cut && (
        <button
          type="button"
          onClick={readOn}
          className="mt-1 rounded-full border px-3 py-1 text-xs hover:bg-accent"
        >
          Read the rest
        </button>
      )}
    </>
  )
}

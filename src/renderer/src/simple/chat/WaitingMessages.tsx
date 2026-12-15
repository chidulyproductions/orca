import { MyMessage } from './MyMessage'
import { OpenAdvancedButton } from './OpenAdvancedButton'
import type { WaitingMessage } from './waiting-messages'

export function WaitingMessages({
  waiting,
  botName
}: {
  waiting: readonly WaitingMessage[]
  botName: string
}): React.JSX.Element {
  return (
    <>
      {waiting.map((w) => (
        <MyMessage
          key={w.id}
          text={w.text}
          note={
            w.held
              ? `Not given to ${botName} yet, and it won’t go by itself. Send it from Advanced.`
              : `Waiting for ${botName} to finish`
          }
        />
      ))}
      {waiting.some((w) => w.held) && <OpenAdvancedButton />}
    </>
  )
}

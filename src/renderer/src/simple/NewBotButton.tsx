import type { Computer } from './computers'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from './orca'

const LOOK =
  'flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-xl leading-none text-primary-foreground disabled:opacity-60'

const about = (c: Computer): string =>
  c.problem ??
  (c.hostId === LOCAL_EXECUTION_HOST_ID
    ? 'Works while this Mac is awake'
    : 'Keeps working when this Mac is closed')

/** Makes a bot straight away while this Mac is the only computer; asks where once there is a server. */
export function NewBotButton({
  computers,
  onAdd,
  making
}: {
  computers: readonly Computer[]
  onAdd: (hostId: ExecutionHostId) => void
  /** One is on its way: another press would do nothing. */
  making: boolean
}): React.JSX.Element {
  const label = making ? 'Making a bot…' : 'New bot'
  const sign = making ? '…' : '+'
  if (computers.length < 2) {
    return (
      <button
        type="button"
        onClick={() => onAdd(LOCAL_EXECUTION_HOST_ID)}
        disabled={making}
        aria-label={label}
        title={making ? label : undefined}
        className={LOOK}
      >
        {sign}
      </button>
    )
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" disabled={making} aria-label={label} className={LOOK}>
          {sign}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64" data-simple-new-bot-menu>
        {computers.map((c) => (
          <DropdownMenuItem
            key={c.hostId}
            disabled={c.problem !== null}
            onSelect={() => onAdd(c.hostId)}
          >
            <span className="flex flex-col">
              <span className="text-sm font-medium">New bot on {placeWords(c)}</span>
              <span className="text-xs text-muted-foreground">{about(c)}</span>
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const placeWords = (c: Computer): string =>
  c.hostId === LOCAL_EXECUTION_HOST_ID ? 'this Mac' : c.name

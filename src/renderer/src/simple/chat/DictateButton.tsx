import { useEffect, useState, type RefObject } from 'react'
import { Mic } from 'lucide-react'
import {
  cn,
  dispatchDictationControl,
  isSpeechModelReady,
  registerDictationComposerTarget,
  registerDictationInputOwner,
  useAppStore
} from '../orca'
import { DictationSetup } from './DictationSetup'
import { landSpoken } from './spoken-words'

const TYPES_INTO = 'input, textarea, select, [contenteditable="true"], [role="dialog"] *'

/** At the end of what is written, unless he is already in it. */
function goToBox(box: HTMLTextAreaElement | null): void {
  if (box && box.ownerDocument.activeElement !== box) {
    box.setSelectionRange(box.value.length, box.value.length)
    box.focus()
  }
}

/** The Mac's own switch, which Chi can turn off long after the setup. */
const microphoneIsOff = (): Promise<boolean> =>
  window.api.developerPermissions.getStatus().then(
    (all) => {
      const status = all.find((each) => each.id === 'microphone')?.status
      return status === 'denied' || status === 'restricted' || status === 'not-determined'
    },
    // Not known: trying to listen says so if it is.
    () => false
  )

/** Speak instead of typing. The words land in the box; sending them stays Chi's press. */
export function DictateButton({
  rootRef,
  boxRef,
  draftKey,
  besideStop
}: {
  /** What holds the message box: words spoken while the caret is inside it go to this bot. */
  rootRef: RefObject<HTMLElement | null>
  boxRef: RefObject<HTMLTextAreaElement | null>
  draftKey: string
  besideStop: boolean
}): React.JSX.Element {
  const speaking = useAppStore((s) => s.dictationState)
  const [setup, setSetup] = useState<{ microphoneOff: boolean } | null>(null)
  // Not a layout effect: those run before the room around this button is known.
  useEffect(() => {
    const root = rootRef.current
    const box = boxRef.current
    if (!root) {
      return undefined
    }
    const stopLanding = registerDictationComposerTarget(root, (words) => {
      landSpoken(draftKey, words, box)
      return true
    })
    // ⌘E with nothing to type in, such as right after opening a chat, means this box.
    const stopOwning = registerDictationInputOwner(root, {
      focusInput: () => goToBox(box),
      ownsOutsideFocus: (active) => !active?.matches(TYPES_INTO)
    })
    return () => {
      stopLanding()
      stopOwning()
    }
  }, [rootRef, boxRef, draftKey])
  const on = speaking === 'starting' || speaking === 'listening' || speaking === 'stopping'
  const press = async (): Promise<void> => {
    if (on) {
      dispatchDictationControl('stop')
      return
    }
    const box = boxRef.current
    goToBox(box)
    // Read now, not kept: a download may have finished, or been deleted in Advanced.
    await useAppStore.getState().refreshModelStates()
    const { settings, modelStates } = useAppStore.getState()
    const model = modelStates.find((m) => m.id === settings?.voice?.sttModel)
    const microphoneOff = await microphoneIsOff()
    // He opened another chat meanwhile: listening now would put his words there.
    if (!box?.isConnected || boxRef.current !== box) {
      return
    }
    if (settings?.voice?.enabled && isSpeechModelReady(model) && !microphoneOff) {
      goToBox(box)
      dispatchDictationControl('toggle')
    } else {
      setSetup({ microphoneOff })
    }
  }
  return (
    <>
      <button
        type="button"
        // Keeps the typing place in the message box.
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => void press()}
        aria-label={on ? 'Stop listening' : 'Speak'}
        aria-pressed={on}
        title={on ? 'Stop listening' : 'Speak instead of typing (⌘E)'}
        className={cn(
          'absolute bottom-3 flex size-8 items-center justify-center rounded-full border hover:bg-accent',
          besideStop ? 'right-13' : 'right-3',
          on && 'border-destructive text-destructive'
        )}
        data-simple-dictate
      >
        <Mic className="size-4" />
      </button>
      {setup && <DictationSetup {...setup} onClose={() => setSetup(null)} />}
    </>
  )
}

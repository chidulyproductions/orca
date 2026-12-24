import { useCallback, useState, type RefObject } from 'react'
import {
  LOCAL_EXECUTION_HOST_ID,
  clipboardEventCopiedFilePaths,
  createOsFileDropSequence,
  saveNativeChatClipboardImage,
  useOsFileDropOwner,
  type Bot
} from '../orca'
import { reportSimpleError } from '../report-error'
import {
  attachPaths,
  attachPicture,
  detach,
  useAttached,
  whileBusy,
  type Attached
} from './attached'

export type AttachControl = Attached & {
  pick: () => void
  onPaste: (event: React.ClipboardEvent) => void
  remove: (path: string) => void
}

const savePicture = (picture: File, sessionId: string): Promise<string | null> =>
  saveNativeChatClipboardImage(
    { kind: 'local', structuredSessionId: sessionId },
    { eventImage: picture, setNotice: () => undefined }
  ).then((saved) => (saved.status === 'saved' ? saved.tempPath : null))

/** Files and pictures for this chat's next message: from the Mac's own picker, pasted, or dropped on
 *  the chat (`dropRef` goes on what takes the drop). `attach` is null for a bot on a server, which
 *  can't read this Mac's files. */
export function useAttach(
  bot: Bot,
  key: string,
  sessionId: string,
  roomRef: RefObject<HTMLElement | null>
): { attach: AttachControl | null; dropRef: (root: HTMLElement | null) => void } {
  const attached = useAttached(key)
  const here = bot.hostId === LOCAL_EXECUTION_HOST_ID
  const [sequence] = useState(createOsFileDropSequence)
  const dropRef = useOsFileDropOwner(roomRef, {
    canAccept: here,
    consumer: 'local-chat',
    sequence,
    // From the drop on: a message sent before the file is ready would leave it behind.
    captureDestination: () => {
      let ready: () => void = () => undefined
      void whileBusy(key, () => new Promise((resolve) => (ready = resolve)))
      return ready
    },
    // The file is for the bot it was dropped on, also when Chi has gone to another chat since.
    isDestinationLive: () => true,
    onDrop: ({ paths, failures }, { destination: ready }) => {
      if (failures.length > 0) {
        reportSimpleError('attach that')(new Error('drop refused'))
      }
      return attachPaths(key, paths).finally(ready)
    }
  })
  const pick = useCallback((): void => {
    window.api.shell
      .pickAttachments()
      .then((paths) => attachPaths(key, paths))
      .catch(reportSimpleError('open the file picker'))
  }, [key])
  const onPaste = useCallback(
    (event: React.ClipboardEvent): void => {
      const paths = clipboardEventCopiedFilePaths(event.nativeEvent)
      if (paths.length > 0) {
        event.preventDefault()
        void attachPaths(key, paths)
        return
      }
      // Words copied from a page or a document can carry a picture of themselves: the words are meant.
      if (event.clipboardData.getData('text/plain')) {
        return
      }
      const picture = [...event.clipboardData.files].find((file) => file.type.startsWith('image/'))
      if (picture) {
        event.preventDefault()
        void attachPicture(key, () => savePicture(picture, sessionId))
      }
    },
    [key, sessionId]
  )
  return {
    attach: here ? { ...attached, pick, onPaste, remove: (path) => detach(key, path) } : null,
    dropRef
  }
}

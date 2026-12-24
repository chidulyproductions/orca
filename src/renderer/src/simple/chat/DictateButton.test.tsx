// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  DICTATION_CONTROL_EVENT,
  captureInsertionTarget,
  insertDictatedText as insertText
} from '../orca'
import { DictateButton } from './DictateButton'
import { draftOf, forgetDraftsForTests, setDraft, useDraft } from './drafts'

const MODEL = { id: 'm1', provider: 'local', sizeBytes: 731_000_000, languages: ['en'] }
const store = vi.hoisted((): { now: object } => ({ now: {} }))
const download = vi.hoisted(() => vi.fn())
vi.mock('../orca', async (original) => ({
  ...(await original<object>()),
  useAppStore: Object.assign((pick: (s: object) => unknown) => pick(store.now), {
    getState: () => store.now
  }),
  loadSpeechCatalog: async () => [MODEL],
  suggestSpeechModel: () => MODEL,
  startSpeechModelDownload: download
}))

const askMicrophone = vi.fn(async () => ({ status: 'granted' }))
const microphone = { now: [{ id: 'microphone', status: 'granted' }] }
const updateSettings = vi.fn(async () => undefined)
const control = vi.fn()
const onControl = (event: Event): void =>
  control(event instanceof CustomEvent ? event.detail : null)

const set = (enabled: boolean, status: string, dictationState = 'idle'): void => {
  store.now = {
    dictationState,
    modelStates: [{ id: 'm1', status, progress: 0.42 }],
    settings: { voice: { enabled, sttModel: 'm1', dictationMode: 'toggle' } },
    refreshModelStates: async () => undefined,
    markFeatureTipsSeen: vi.fn(),
    updateSettings
  }
}

beforeEach(() => {
  microphone.now = [{ id: 'microphone', status: 'granted' }]
  vi.stubGlobal('api', {
    speech: { onDownloadProgress: () => () => undefined },
    developerPermissions: { request: askMicrophone, getStatus: async () => microphone.now }
  })
  document.addEventListener(DICTATION_CONTROL_EVENT, onControl)
})
afterEach(() => {
  cleanup()
  document.removeEventListener(DICTATION_CONTROL_EVENT, onControl)
  vi.clearAllMocks()
  vi.unstubAllGlobals()
  forgetDraftsForTests()
})

function Room(): React.JSX.Element {
  const root = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  return (
    <div ref={root}>
      <textarea
        ref={box}
        aria-label="box"
        value={useDraft('b1').text}
        onChange={(e) => setDraft('b1', e.target.value)}
      />
      <DictateButton rootRef={root} boxRef={box} draftKey="b1" besideStop={false} />
    </div>
  )
}
const box = (): HTMLTextAreaElement => screen.getByLabelText('box')
const press = async (name: string): Promise<void> => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }))
  })
}
const speak = async (target: ReturnType<typeof captureInsertionTarget>, words: string) => {
  if (!target) {
    throw new Error('nowhere to put the words')
  }
  await act(async () => {
    await insertText(words, target)
  })
}

it('starts and stops listening once it is set up', async () => {
  set(true, 'ready')
  render(<Room />)
  await press('Speak')
  expect(control).toHaveBeenLastCalledWith('toggle')
  expect(document.activeElement).toBe(box())
  cleanup()
  set(true, 'ready', 'listening')
  render(<Room />)
  await press('Stop listening')
  expect(control).toHaveBeenLastCalledWith('stop')
})

it('downloads nothing and asks for no microphone before “Set it up”', async () => {
  set(false, 'not-downloaded')
  render(<Room />)
  await press('Speak')
  expect(screen.getByText(/one download \(about 730 MB\)/)).toBeTruthy()
  expect(control).not.toHaveBeenCalled()
  expect(download).not.toHaveBeenCalled()
  expect(askMicrophone).not.toHaveBeenCalled()
  await press('Set it up')
  expect(download).toHaveBeenCalledTimes(1)
  expect(askMicrophone).toHaveBeenCalledTimes(1)
  expect(updateSettings).toHaveBeenLastCalledWith({
    voice: expect.objectContaining({ enabled: true, sttModel: 'm1' })
  })
})

it('leaves speaking off when the Mac says no', async () => {
  askMicrophone.mockResolvedValueOnce({ status: 'denied' })
  set(false, 'ready')
  render(<Room />)
  await press('Speak')
  await press('Allow the microphone')
  expect(download).not.toHaveBeenCalled()
  expect(updateSettings).not.toHaveBeenCalled()
})

it('shows how far the download is instead of listening', async () => {
  set(true, 'downloading')
  render(<Room />)
  await press('Speak')
  expect(screen.getByText('Downloading… 42%')).toBeTruthy()
  expect(control).not.toHaveBeenCalled()
})

it('puts the words where the caret is, one after the other', async () => {
  set(true, 'ready')
  setDraft('b1', 'Hello there')
  render(<Room />)
  box().focus()
  box().setSelectionRange(5, 5)
  const target = captureInsertionTarget()
  await speak(target, 'my')
  await speak(target, 'good friend')
  expect(box().value).toBe('Hello my good friend there')
})

it('never writes over words he has marked, and starts at the end after opening a chat', async () => {
  set(true, 'ready')
  setDraft('b1', 'Ask Rosa')
  render(<Room />)
  // As a chat opens: nothing has the keyboard, and the caret stands at the front.
  box().setSelectionRange(0, 0)
  const target = captureInsertionTarget()
  expect(document.activeElement).toBe(box())
  await speak(target, 'today')
  expect(box().value).toBe('Ask Rosa today')
  box().setSelectionRange(4, 8)
  await speak(target, 'Lopez')
  expect(box().value).toBe('Ask Rosa Lopez today')
})

it('offers the way back when the microphone was switched off after the setup', async () => {
  set(true, 'ready')
  microphone.now = [{ id: 'microphone', status: 'denied' }]
  render(<Room />)
  await press('Speak')
  expect(control).not.toHaveBeenCalled()
  await press('Allow the microphone')
  expect(askMicrophone).toHaveBeenCalledTimes(1)
  expect(screen.getByText(/^Ready\./)).toBeTruthy()
})

it('keeps late words for the bot they were spoken to', async () => {
  set(true, 'ready')
  setDraft('b1', 'Ask')
  render(<Room />)
  box().focus()
  const target = captureInsertionTarget()
  cleanup()
  await speak(target, 'about Saturday.')
  expect(draftOf('b1').text).toBe('Ask about Saturday.')
})

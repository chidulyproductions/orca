// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { Composer } from './Composer'
import { setDraft } from './drafts'
import type { AttachControl } from './use-attach'

vi.mock('../orca', () => ({
  cn: (...names: unknown[]) => names.filter(Boolean).join(' '),
  connectRuntimeHostAndReloadProjects: vi.fn(),
  botRefKey: (bot: { id: string }) => bot.id,
  useBots: () => bots,
  // Nobody is speaking.
  useSendAfterDictation: (_room: unknown, send: () => void) => send
}))
vi.mock('./DictateButton', () => ({ DictateButton: () => null }))
vi.mock('../use-bot-face', () => ({ useBotFace: () => ({ shape: 'square', picture: null }) }))

const bots = vi.hoisted(() => [
  { id: 'b1', name: 'Maker', hostId: 'local' },
  { id: 'b2', name: 'Gig Bot', hostId: 'local' },
  { id: 'b3', name: 'Gig Bot Two', hostId: 'local' },
  { id: 'b4', name: 'Gig Bot Far', hostId: 'server' }
])

const send = vi.fn(() => true)
const stop = vi.fn()

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  setDraft('b1', '')
})

const files = {
  files: [{ path: '/x/set list.pdf', picture: false }],
  busy: false,
  problem: null,
  pick: vi.fn(),
  onPaste: vi.fn(),
  remove: vi.fn()
}

function show(
  working: { stopping: boolean } | null,
  attach: AttachControl | null = null
): HTMLTextAreaElement {
  render(
    <Composer
      boxRef={createRef()}
      draftKey="b1"
      botName="Maker"
      serverName={null}
      offline={null}
      send={send}
      stop={working && { ...working, press: stop }}
      attach={attach}
      canSpeak
    />
  )
  return screen.getByPlaceholderText<HTMLTextAreaElement>('Message Maker…')
}
const type = (box: HTMLTextAreaElement, text: string): void => {
  fireEvent.change(box, { target: { value: text } })
  fireEvent.keyDown(box, { key: 'Enter' })
}

const typeAt = (box: HTMLTextAreaElement, text: string): void => {
  fireEvent.change(box, { target: { value: text } })
  box.setSelectionRange(text.length, text.length)
  fireEvent.select(box)
}

it('puts a bot in with @, Enter picking it first and sending after', () => {
  const box = show(null)
  typeAt(box, 'Ask @gig')
  // Not itself, and not a bot on another computer.
  expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual([
    'Gig Bot',
    'Gig Bot Two'
  ])
  fireEvent.keyDown(box, { key: 'Enter' })
  expect(send).not.toHaveBeenCalled()
  expect(box.value).toBe('Ask @Gig Bot ')
  // "Gig Bot Two" begins the same way, but he has chosen.
  expect(screen.queryByRole('listbox')).toBeNull()
  // Nor when he looks back over the line.
  box.setSelectionRange(0, 0)
  fireEvent.select(box)
  box.setSelectionRange(box.value.length, box.value.length)
  fireEvent.select(box)
  expect(screen.queryByRole('listbox')).toBeNull()
  fireEvent.keyDown(box, { key: 'Enter' })
  expect(send).toHaveBeenCalledWith('Ask @Gig Bot ')
  typeAt(box, '@')
  expect(screen.queryByRole('listbox')).not.toBeNull()
})

it('closes the list with Esc without stopping the bot', () => {
  const box = show({ stopping: false })
  typeAt(box, '@gig')
  fireEvent.keyDown(box, { key: 'Escape' })
  expect(screen.queryByRole('listbox')).toBeNull()
  expect(stop).not.toHaveBeenCalled()
})

it('has a Stop button only while the bot is working', () => {
  show(null)
  expect(screen.queryByRole('button', { name: 'Stop Maker' })).toBeNull()
  cleanup()
  show({ stopping: false })
  fireEvent.click(screen.getByRole('button', { name: 'Stop Maker' }))
  expect(stop).toHaveBeenCalledTimes(1)
})

it('can’t be pressed twice', () => {
  show({ stopping: true })
  const button = screen.getByRole<HTMLButtonElement>('button', { name: 'Stopping Maker' })
  expect(button.disabled).toBe(true)
  fireEvent.keyDown(screen.getByPlaceholderText('Message Maker…'), { key: 'Escape' })
  expect(stop).not.toHaveBeenCalled()
})

it('stops on Escape while the bot is working, and does nothing otherwise', () => {
  fireEvent.keyDown(show({ stopping: false }), { key: 'Escape' })
  expect(stop).toHaveBeenCalledTimes(1)
  cleanup()
  fireEvent.keyDown(show(null), { key: 'Escape' })
  expect(stop).toHaveBeenCalledTimes(1)
})

it('takes “stop now” as the button while the bot is working, and as words when it isn’t', () => {
  const box = show({ stopping: false })
  type(box, 'Stop now!')
  expect(stop).toHaveBeenCalledTimes(1)
  expect(send).not.toHaveBeenCalled()
  expect(box.value).toBe('')
  type(box, 'Stop now and write a poem')
  expect(send).toHaveBeenCalledWith('Stop now and write a poem')
  cleanup()
  type(show(null), 'stop')
  expect(send).toHaveBeenLastCalledWith('stop')
  expect(stop).toHaveBeenCalledTimes(1)
})

it('sends files without words, and never takes “stop” with a file for the button', () => {
  const box = show({ stopping: false }, files)
  expect(screen.getByText('set list.pdf')).toBeTruthy()
  fireEvent.keyDown(box, { key: 'Enter' })
  expect(send).toHaveBeenLastCalledWith('')
  type(box, 'stop')
  expect(send).toHaveBeenLastCalledWith('stop')
  expect(stop).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Remove set list.pdf' }))
  expect(files.remove).toHaveBeenCalledWith('/x/set list.pdf')
  fireEvent.click(screen.getByRole('button', { name: 'Attach files' }))
  expect(files.pick).toHaveBeenCalledTimes(1)
})

it('waits for a picture that is still being saved', () => {
  type(show(null, { ...files, busy: true }), 'Look')
  expect(send).not.toHaveBeenCalled()
})

it('has no attach button for a bot that can’t be given files', () => {
  show(null)
  expect(screen.queryByRole('button', { name: 'Attach files' })).toBeNull()
})

// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { Composer } from './Composer'
import { setDraft } from './drafts'
import type { AttachControl } from './use-attach'

vi.mock('../orca', () => ({
  cn: (...names: unknown[]) => names.filter(Boolean).join(' '),
  connectRuntimeHostAndReloadProjects: vi.fn()
}))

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
    />
  )
  return screen.getByPlaceholderText<HTMLTextAreaElement>('Message Maker…')
}
const type = (box: HTMLTextAreaElement, text: string): void => {
  fireEvent.change(box, { target: { value: text } })
  fireEvent.keyDown(box, { key: 'Enter' })
}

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

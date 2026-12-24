// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { AskedLine } from './AskedLine'

const call = vi.hoisted(() => vi.fn())
vi.mock('../orca', () => ({
  botRefKey: (bot: { hostId: string; id: string }) => `${bot.hostId}/${bot.id}`,
  callBotRpc: call,
  useBots: () => [{ id: 'g', hostId: 'local', name: 'Gig Bot' }],
  BotItemMarkdown: ({ text }: { text: string }) => <p>{text}</p>
}))

const now = vi.hoisted(() => ({ status: 'working' }))
vi.mock('../use-bot-status', () => ({ useBotStatus: () => now }))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const request = {
  toBotId: 'g',
  toBotName: 'Gig Bot',
  purpose: 'question' as const,
  subject: 'May gigs?',
  messageId: 'msg_1'
}
const show = (more: object = {}, onOpen = vi.fn()): typeof onOpen => {
  render(
    <AskedLine
      hostId="local"
      line="Asked Gig Bot: May gigs?"
      request={{ ...request, ...more }}
      asked="List every gig in May."
      onOpen={onOpen}
    />
  )
  return onOpen
}

it('opens to the whole question, the answer, and the other bot’s chat', async () => {
  call.mockResolvedValue({ outcome: 'answered', answer: 'Three gigs.' })
  const onOpen = show()
  expect(call).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: /Asked Gig Bot/ }))
  expect(screen.getByText('List every gig in May.')).toBeTruthy()
  expect(await screen.findByText('Three gigs.')).toBeTruthy()
  expect(call).toHaveBeenCalledWith({ hostId: 'local' }, 'bots.request.outcome', {
    messageId: 'msg_1'
  })
  fireEvent.click(screen.getByRole('button', { name: 'Open Gig Bot’s chat' }))
  expect(onOpen).toHaveBeenCalledWith('local/g')
})

it('says so when there is no answer, or it can’t be read', async () => {
  call.mockResolvedValueOnce({ outcome: null, answer: null, chatId: 'c' })
  show()
  fireEvent.click(screen.getByRole('button', { name: /Asked/ }))
  expect(await screen.findByText('No answer yet.')).toBeTruthy()
  cleanup()
  call.mockRejectedValueOnce(new Error('offline'))
  show()
  fireEvent.click(screen.getByRole('button', { name: /Asked/ }))
  expect(await screen.findByText('The answer couldn’t be read.')).toBeTruthy()
})

it('tells a job taken on from a question left, and a lost record from no answer', async () => {
  const said = async (outcome: string | null, more: object = {}): Promise<string | undefined> => {
    call.mockResolvedValueOnce({ outcome, answer: null, chatId: outcome && 'c' })
    show(more)
    fireEvent.click(screen.getByRole('button', { name: /Asked/ }))
    await vi.waitFor(() => expect(document.body.textContent).not.toContain('Looking'))
    const text = document.querySelector('.border-l-2')?.children[1]?.textContent ?? undefined
    cleanup()
    return text
  }
  expect(await said('unanswered')).toBe('Gig Bot didn’t answer.')
  expect(await said('unanswered', { purpose: 'handoff' })).toBe('Gig Bot has the job.')
  expect(await said('posted')).toBe('Gig Bot answered where it was asked from.')
  expect(await said(null)).toBe('The answer couldn’t be read.')
})

it('stays a plain line when nothing was sent', () => {
  show({ messageId: undefined })
  expect(screen.queryByRole('button')).toBeNull()
})

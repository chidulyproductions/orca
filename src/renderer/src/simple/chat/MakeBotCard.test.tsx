// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { Bot, BotCreateOfferRecord } from '../orca'
import { MakeBotCard } from './MakeBotCard'

const orca = vi.hoisted(() => ({
  createBot: vi.fn(async () => ({ hostId: 'local', id: 'made' })),
  deleteBot: vi.fn(async () => undefined),
  dismiss: vi.fn()
}))

const BOTS = vi.hoisted(() => [
  { hostId: 'local', id: 'chief', name: 'Chief of Staff', avatarColor: '#ef4444', createdAt: 1 }
])

vi.mock('../orca', () => ({
  useBots: () => BOTS,
  readBots: () => BOTS,
  createBot: orca.createBot,
  deleteBot: orca.deleteBot,
  botRefKey: (ref: { hostId: string; id: string }) => `${ref.hostId}:${ref.id}`,
  // The offer is open: not accepted, and no bot has its name.
  botCreateOfferState: () => ({ kind: 'open' }),
  proposalCreateParams: (
    proposal: { name: string },
    agent: string,
    target: { fromOffer?: unknown }
  ) => ({ name: proposal.name, agent, fromOffer: target.fromOffer }),
  useNativeChatOffer: () => ({ dismissed: false, dismiss: orca.dismiss })
}))

const offer: BotCreateOfferRecord = {
  botId: 'chief',
  offerId: 'offer-1',
  offeredAt: 1,
  proposal: { name: 'Gig Timelines', purpose: 'Keeps track of gig timelines.' }
}
// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; MakeBotCard reads only hostId, id, name and acceptedOffers of its proposer.
const proposer = { hostId: 'local', id: 'chief', name: 'Chief of Staff' } as Bot

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

it('an offer Chi did not ask for shows Make it / No thanks and makes nothing without a press', async () => {
  render(
    <MakeBotCard
      offer={offer}
      cardId="m1"
      askedByChi={false}
      arrivedWhileOpen
      firstInTurn
      proposer={proposer}
      onOpen={vi.fn()}
    />
  )
  // Let any effect and promise run: none may create a bot.
  await act(async () => {
    await Promise.resolve()
  })
  expect(screen.getByText('Chief of Staff suggests a new bot: Gig Timelines')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Make it' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'No thanks' })).toBeTruthy()
  expect(orca.createBot).not.toHaveBeenCalled()

  fireEvent.click(screen.getByRole('button', { name: 'No thanks' }))
  expect(orca.dismiss).toHaveBeenCalledTimes(1)
  expect(orca.createBot).not.toHaveBeenCalled()
})

it('an old offer Chi asked for, already in the history, still asks', async () => {
  render(
    <MakeBotCard
      offer={{ ...offer, offerId: 'offer-old' }}
      cardId="m2"
      askedByChi
      arrivedWhileOpen={false}
      firstInTurn
      proposer={proposer}
      onOpen={vi.fn()}
    />
  )
  await act(async () => {
    await Promise.resolve()
  })
  // Chi asked for it, so the card doesn't say the bot "suggests" it.
  expect(screen.getByText('Make Gig Timelines now?')).toBeTruthy()
  expect(screen.queryByText(/suggests/)).toBeNull()
  expect(screen.getByRole('button', { name: 'Make it' })).toBeTruthy()
  expect(orca.createBot).not.toHaveBeenCalled()
})

it('a second offer in the same turn Chi started asks instead of making a second bot', async () => {
  render(
    <MakeBotCard
      offer={{ ...offer, offerId: 'offer-second' }}
      cardId="m4"
      askedByChi
      arrivedWhileOpen
      firstInTurn={false}
      proposer={proposer}
      onOpen={vi.fn()}
    />
  )
  await act(async () => {
    await Promise.resolve()
  })
  expect(screen.getByText('Make Gig Timelines now?')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Make it' })).toBeTruthy()
  expect(orca.createBot).not.toHaveBeenCalled()
})

it('an offer Chi asked for that arrives while the chat is open is made once, with no press', async () => {
  const props = {
    offer: { ...offer, offerId: 'offer-new' },
    cardId: 'm3',
    askedByChi: true,
    arrivedWhileOpen: true,
    firstInTurn: true,
    proposer,
    onOpen: vi.fn()
  }
  const { unmount } = render(<MakeBotCard {...props} />)
  await act(async () => {
    await Promise.resolve()
  })
  expect(orca.createBot).toHaveBeenCalledTimes(1)
  expect(orca.createBot).toHaveBeenCalledWith(
    'local',
    expect.objectContaining({
      name: 'Gig Timelines',
      agent: 'claude',
      permissionMode: 'ask',
      // Chief of Staff already has red, so the next rainbow colour.
      avatarColor: '#f97316',
      fromOffer: { botId: 'chief', offerId: 'offer-new' }
    })
  )
  // A remount (Chi switches bots and back) must not make it again.
  unmount()
  render(<MakeBotCard {...props} />)
  await act(async () => {
    await Promise.resolve()
  })
  expect(orca.createBot).toHaveBeenCalledTimes(1)
  expect(props.onOpen).not.toHaveBeenCalled()
})

import type { StructuredPromptItem } from '../orca'

export type OkButton = { optionId: string; label: string; primary: boolean }
export type OkCard = {
  id: string
  text: string
  detail: string | null
  buttons: OkButton[]
  /** No buttons the simple window can offer: the card points Chi to Advanced instead. */
  openAdvanced?: true
}

type Option = { id: string; label: string; intent?: string }

// "Allow always" is left out on purpose: the simple window only ever approves one action at a time.
function approvalButtons(options: readonly Option[]): OkButton[] {
  const ok = options.find((o) => o.intent === 'allow_once')
  const change = options.find((o) => o.intent === 'reject_once')
  if (ok || change) {
    return [
      ...(ok ? [{ optionId: ok.id, label: 'OK', primary: true }] : []),
      ...(change ? [{ optionId: change.id, label: 'Change', primary: !ok }] : [])
    ]
  }
  return ownLabels(options)
}

const ownLabels = (options: readonly Option[]): OkButton[] =>
  options.map((o, i) => ({ optionId: o.id, label: o.label, primary: i === 0 }))

// A pending prompt keeps the chat busy, so hiding one would leave an orange dot and no card.
const advancedCard = (id: string, detail: string | null): OkCard => ({
  id,
  text: "This bot asked something the simple window can't show yet.",
  detail,
  buttons: [],
  openAdvanced: true
})

/** An Orca prompt as Chi sees it: plain words first, the raw command only as a detail.
 *  Always returns a card, so a prompt is never silently dropped. */
export function okCardOf(prompt: StructuredPromptItem): OkCard {
  const body = prompt.body
  if (body.kind === 'approval') {
    const buttons = approvalButtons(body.options)
    if (buttons.length === 0) {
      return advancedCard(prompt.itemId, body.title || body.displayName || null)
    }
    const text = body.description ?? body.displayName ?? 'Wants to run something on your Mac'
    return { id: prompt.itemId, text, detail: body.title || null, buttons }
  }
  if (body.questions?.length) {
    return advancedCard(prompt.itemId, body.question || null)
  }
  const buttons = ownLabels(body.options)
  return buttons.length === 0
    ? advancedCard(prompt.itemId, body.question || null)
    : { id: prompt.itemId, text: body.question, detail: null, buttons }
}

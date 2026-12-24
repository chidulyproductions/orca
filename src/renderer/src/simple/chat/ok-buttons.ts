type Option = { id: string; label: string; intent?: string }

export type OkButton = { optionId: string; label: string; primary: boolean }

// "Allow always" is left out on purpose: the simple window only ever approves one action at a time.
export function approvalButtons(options: readonly Option[]): OkButton[] {
  const ok = options.find((o) => o.intent === 'allow_once')
  const dismiss = options.find((o) => o.intent === 'reject_once')
  if (ok || dismiss) {
    return [
      ...(ok ? [{ optionId: ok.id, label: 'OK', primary: true }] : []),
      ...(dismiss ? [{ optionId: dismiss.id, label: 'Dismiss', primary: !ok }] : [])
    ]
  }
  return ownLabels(options)
}

export const ownLabels = (options: readonly Option[]): OkButton[] =>
  options.map((o, i) => ({ optionId: o.id, label: o.label, primary: i === 0 }))

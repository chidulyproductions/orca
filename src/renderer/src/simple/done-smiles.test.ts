import { describe, expect, it } from 'vitest'
import { nextSmile, type Smile } from './done-smiles'

const NEW: Smile = { busy: false, smiling: false }
type Step = [status: 'working' | 'attention' | 'idle' | null | undefined, outcome?: string]
const after = (...steps: Step[]): boolean =>
  steps.reduce((smile, [status, outcome]) => nextSmile(smile, status, outcome), NEW).smiling

describe('nextSmile', () => {
  it('smiles when work seen running ends well', () => {
    expect(after(['working'], ['idle', 'success'])).toBe(true)
    expect(after(['attention'], ['idle', 'success'])).toBe(true)
  })
  it('never smiles for work that ended before the window saw it', () => {
    expect(after(['idle', 'success'])).toBe(false)
  })
  it('never smiles for a failed or stopped turn', () => {
    expect(after(['working'], ['idle', 'failure'])).toBe(false)
    expect(after(['working'], ['idle', 'cancellation'], ['idle', 'success'])).toBe(false)
  })
  it('waits for the verdict when it comes after the work ends', () => {
    expect(after(['working'], ['idle'])).toBe(false)
    expect(after(['working'], ['idle'], ['idle', 'success'])).toBe(true)
  })
  it('keeps its place through a dropped connection', () => {
    expect(after(['working'], [undefined], ['idle', 'success'])).toBe(true)
    expect(after(['working'], ['idle', 'success'], [undefined])).toBe(true)
  })
  it('stops when new work starts', () => {
    expect(after(['working'], ['idle', 'success'], ['working'])).toBe(false)
  })
})

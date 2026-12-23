import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const SIMPLE = new URL('./', import.meta.url)

/** Every .ts/.tsx file under simple/, as `./chat/x.ts`-style paths. */
function simpleFiles(dir = SIMPLE, prefix = '.'): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? simpleFiles(new URL(`${e.name}/`, dir), `${prefix}/${e.name}`)
      : /\.tsx?$/.test(e.name)
        ? [`${prefix}/${e.name}`]
        : []
  )
}

/** Does `spec`, imported from `file`, reach outside simple/? npm packages don't, and
 *  src/shared/simple/ is ours too: what the window and the engine both use. */
function leavesSimple(file: string, spec: string): boolean {
  if (spec.startsWith('@/')) {
    return true
  }
  if (!spec.startsWith('.') || spec.includes('/shared/simple/')) {
    return false
  }
  const depth = file.split('/').length - 2
  return spec.split('/').filter((part) => part === '..').length > depth
}

const SPECIFIER = /\bfrom\s+['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]\s*\)/g

describe('the one door to Orca', () => {
  it('tells simple/ paths from Orca paths', () => {
    expect(leavesSimple('./x.ts', '@/lib/bot-catalog')).toBe(true)
    expect(leavesSimple('./x.ts', './orca')).toBe(false)
    expect(leavesSimple('./chat/x.ts', '../orca')).toBe(false)
    expect(leavesSimple('./chat/x.ts', '../../../../shared/bot-types')).toBe(true)
    expect(leavesSimple('./x.ts', '../../../shared/simple/opencode-ask')).toBe(false)
    expect(leavesSimple('./x.ts', 'react')).toBe(false)
  })

  it('lets only orca.ts import from Orca', () => {
    const offenders = simpleFiles()
      .filter((file) => file !== './orca.ts')
      .flatMap((file) =>
        [...readFileSync(new URL(file, SIMPLE), 'utf8').matchAll(SPECIFIER)]
          .map((m) => m[1] ?? m[2] ?? '')
          .filter((spec) => leavesSimple(file, spec))
          .map((spec) => `${file} imports ${spec}`)
      )
    expect(offenders).toEqual([])
  })
})

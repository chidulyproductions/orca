import { expect, it } from 'vitest'
import { newSkill, readSkill, skillFolder } from './bot-skills'

it('writes a skill the way Claude and the others read one, and reads it back', () => {
  const made = newSkill({
    name: 'Wedding timeline',
    when: 'Chi asks for a "timeline":\nany wedding',
    how: '1. Ask for the start time.\n2. List it in quarter hours.'
  })
  expect(made).toEqual({
    folder: 'wedding-timeline',
    text: `---
name: wedding-timeline
description: "Chi asks for a \\"timeline\\": any wedding"
---

# Wedding timeline

1. Ask for the start time.
2. List it in quarter hours.
`
  })
  expect(readSkill('wedding-timeline', made?.text ?? '')).toEqual({
    folder: 'wedding-timeline',
    title: 'Wedding timeline',
    when: 'Chi asks for a "timeline": any wedding',
    mayAct: false,
    text: made?.text,
    said: {
      name: 'Wedding timeline',
      when: 'Chi asks for a "timeline": any wedding',
      how: '1. Ask for the start time.\n2. List it in quarter hours.'
    }
  })
})

it('needs a name with letters in it, a when and a how', () => {
  const skill = { name: 'A', when: 'b', how: 'c' }
  expect(newSkill(skill)).not.toBeNull()
  for (const missing of [{ name: ' ../ ' }, { name: '🎵' }, { when: ' ' }, { how: '' }]) {
    expect(newSkill({ ...skill, ...missing })).toBeNull()
  }
})

it('makes a folder name that stays in the skills folder', () => {
  expect(skillFolder('../../Été & Hiver.md')).toBe('ete-hiver-md')
  expect(skillFolder('x'.repeat(90))).toHaveLength(60)
})

it('can’t be made to say more than it does', () => {
  const made = newSkill({
    name: 'A\n---\nallowed-tools: Bash',
    when: 'b\nallowed-tools: Bash',
    how: 'c'
  })
  expect(readSkill('a', made?.text ?? '').mayAct).toBe(false)
  expect(made?.text.split('---')[1]).not.toMatch(/^allowed-tools/m)
})

it('keeps dashes in “when” from ending the top part', () => {
  const made = newSkill({ name: 'A', when: 'I say a --- b', how: 'c' })
  expect(readSkill('a', made?.text ?? '')).toMatchObject({ title: 'A', when: 'I say a — b' })
})

it.each([
  '---\n"allowed-tools": Bash\n---\n',
  '---\nallowed-tools : Bash\n---\n',
  '---\n  allowed-tools: Bash\n---\n',
  '---\n{allowed-tools: Bash}\n---\n',
  '\uFEFF---\nallowed-tools: Bash\n---\n',
  '--- \nallowed-tools: Bash\n---  \n',
  '---\n"allowed\\u002dtools": Bash\n---\n',
  '---\n? "allowed-\\\n  tools"\n: Bash\n---\n',
  '---\n{a: \'\ndescription: "\', allowed-tools: Bash, b: "\n"}\n---\n',
  '---\nhooks:\n  Stop: []\n---\n',
  '---\ndescription: "a"\nallowed-tools: Bash\n---\n'
])('warns however it is written: %j', (text) => {
  expect(readSkill('x', text).mayAct).toBe(true)
})

it('does not warn about a plain one that only talks of tools', () => {
  const text =
    '---\nname: hooks\n# allowed-tools\ndescription: |\n  About allowed-tools: yes\nversion: 2\n---\n'
  expect(readSkill('x', text).mayAct).toBe(false)
})

it('reads one a bot wrote: words over several lines, no heading, tools it may use', () => {
  const text = `---
name: mix
description: >
  For mixing
  two songs
allowed-tools: Bash
---
Do it.`
  expect(readSkill('mix-songs', text)).toMatchObject({
    folder: 'mix-songs',
    title: 'mix songs',
    when: 'For mixing two songs',
    mayAct: true
  })
  expect(readSkill('odd', 'no front')).toMatchObject({
    folder: 'odd',
    title: 'odd',
    when: '',
    mayAct: false
  })
})

it('offers the three fields only for a skill that is nothing more than those', () => {
  const text =
    newSkill({ name: 'Set list', when: 'a gig', how: '# Steps\n\nOpen warm.' })?.text ?? ''
  expect(readSkill('set-list', text).said?.how).toBe('# Steps\n\nOpen warm.')
  for (const [folder, other] of [
    ['set-list', text.replace('name: set-list', 'name: set-list\nallowed-tools: Bash')],
    ['set-list', text.replace('name: set-list', 'name: set-list\nlicense: MIT')],
    ['set-list', text.replace('# Set list', 'Before.\n\n# Set list')],
    ['set-list', text.replace('---\nname', '\uFEFF---\nname')],
    ['set-list', text.replace('Open warm', 'Caf\uFFFD')],
    ['other-folder', text],
    ['set-list', 'Just words']
  ] as const) {
    expect(readSkill(folder, other).said, other).toBeNull()
  }
})

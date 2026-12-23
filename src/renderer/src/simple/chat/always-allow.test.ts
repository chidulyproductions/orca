import { describe, expect, it } from 'vitest'
import { mayAlwaysAllow } from './always-allow'

const HOME = '/Users/chi/.orca/bots/gig-bot'

describe('mayAlwaysAllow', () => {
  it('takes commands that only look, alone or joined', () => {
    for (const command of [
      'pwd',
      'date',
      "date '+%Y-%m-%d'",
      `open ${HOME}`,
      `open ${HOME}/`,
      `open -R ${HOME}/sets/june.txt`,
      `open -R '${HOME}/June wedding'`,
      'orca bot connectors',
      'orca bot connectors 2>&1 | head -40',
      '"${ORCA_CLI_COMMAND:-orca}" skills list --json',
      '"${ORCA_CLI_COMMAND:-orca}" skills get orca-cli --reference bot-import 2>&1 | head -120',
      // As a test bot wrote it, 2026-12-23.
      `date '+%Y-%m-%dT%H:%M:%S%z'; "\${ORCA_CLI_COMMAND:-orca}" automations trigger-options --bot 'Harness Test Clock' | tail -6`,
      'orca skills get orca-cli && echo "done"'
    ]) {
      expect(mayAlwaysAllow(command, HOME), command).toBe(true)
    }
  })

  it('never takes what deletes, writes, sends, runs or leaves the folder, or can’t be read', () => {
    for (const command of [
      '',
      // Harmless, but a joiner inside quotes isn't read.
      "grep -r 'a && b' memory",
      'rm x',
      // Reads a file: the name can be a link, and starts from wherever the shell is.
      'cat notes.txt',
      'ls',
      'ls sets',
      'wc -l < songs.txt',
      "grep -r 'x' memory",
      'head notes.txt',
      'head -n 5 notes.txt',
      'open -R sets/june.txt',
      `open -R ${HOME}/../x`,
      `open -R ${HOME}/.git`,
      `open -R ${HOME}-2/x`,
      `open ${HOME}/run.command`,
      `open ${HOME} /etc`,
      // The lists "Ask first" is about, however they are written.
      'orca bot list',
      'orca bot list; pwd',
      'orca automations list --json',
      'orca bot chats --bot other --all --json',
      'orca bot item list --bot other',
      'orca repo list --json',
      // Longer than the lookup it starts like.
      'orca bot chats open x --bot other',
      'orca bot connectors x',
      'orca skills get a b',
      'orca skills get orca-cli --reference',
      'orca skills get orca-cli --reference --offer',
      'orca skills get orca-cli --out x',
      'pwd && rm x',
      'pwd; rm x',
      'pwd ;rm x',
      'pwd;rm x',
      'pwd &&rm x',
      'pwd & rm x',
      'pwd\nrm x',
      'pwd | sh',
      'pwd |sh',
      'cat x | tee y',
      'echo hi > notes.txt',
      'echo hi >> notes.txt',
      'echo hi >notes.txt',
      'cat x 2>errors.txt',
      'cat < /etc/hosts',
      'cat < x > y',
      'cat <(rm x)',
      'mv a b',
      'cp a b',
      'touch a',
      'mkdir a',
      'python3 report.py',
      './run.sh',
      'curl https://example.com',
      'git status',
      'find . -delete',
      'cat ../other/SOUL.md',
      'cat /etc/hosts',
      'cat ~/x',
      "cat '~/x'",
      'cat .env',
      'ls .git',
      'ls sets/../../x',
      `cat ${HOME}-2/x`,
      `cat ${HOME}/../x`,
      'cat $HOME/x',
      'cat "$(rm x)"',
      'echo `rm x`',
      'cat *.txt',
      'sort -o notes.txt songs.txt',
      'sort --output=notes.txt songs.txt',
      'sort songs.txt -o notes.txt',
      'sort --compress-program=./x songs.txt',
      'grep -f /etc/hosts x',
      'grep -R x memory',
      'grep x /etc/hosts',
      "grep 'x' ../y",
      'tail -f x',
      'uniq a b',
      'date 0101',
      'date -s x',
      'open run.command',
      'open sets',
      'open https://example.com',
      'open -a Mail',
      'open -R /etc',
      'open -R a b',
      'X=1 ls',
      'sudo ls',
      '/bin/ls',
      'cd sets && ls',
      'orca bot connectors --offer google',
      'orca bot connectors --offer=google',
      'orca bot item add --title x',
      'orca bot item done 3',
      "orca orchestration send --to bot:x --body 'y'",
      'orca automations remove 1',
      'orca automations run 1',
      'orca bot list --environment e1',
      'orca bot list --pairing-code x',
      'orca bot delete x',
      'pwd && orca bot delete x'
    ]) {
      expect(mayAlwaysAllow(command, HOME), command).toBe(false)
    }
    for (const home of [null, '', '/', 'bots/x']) {
      expect(mayAlwaysAllow('pwd', home), String(home)).toBe(false)
    }
  })
})

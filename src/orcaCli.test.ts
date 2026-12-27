import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { assert, test } from 'orca/testing'
import { createOrcaCliAdapter } from './orcaCli'

test('listSessions keeps the hostId Orca names and adds no field when it is missing or empty', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'review-board-cli-'))
  const saved = { cli: process.env.ORCA_CLI_COMMAND, home: process.env.HOME }
  const restore = (key: string, value?: string) => {
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
  try {
    const base = { kind: 'chat', agent: 'codex', state: 'done', worktreeId: 'repo-a::/tmp/demo/alpha', workspace: '甲区', repo: '示例项目' }
    const agents = [
      { ...base, orcaSessionId: 'demo-local', paneKey: 'p1', title: '一', hostId: 'local' },
      { ...base, orcaSessionId: 'demo-remote', paneKey: 'p2', title: '二', hostId: 'ssh:demo' },
      { ...base, orcaSessionId: 'demo-absent', paneKey: 'p3', title: '三' },
      { ...base, orcaSessionId: 'demo-null', paneKey: 'p4', title: '四', hostId: null },
      { ...base, orcaSessionId: 'demo-empty', paneKey: 'p5', title: '五', hostId: '' }
    ]
    writeFileSync(path.join(dir, 'agents.json'), JSON.stringify({ ok: true, result: { agents } }))
    // A stand-in executable, so the test never reaches a real Orca or its database.
    const fake = path.join(dir, 'orca')
    writeFileSync(fake, [
      '#!/bin/sh',
      'case "$1 $2" in',
      '"agent list") cat "$(dirname "$0")/agents.json" ;;',
      `*) echo '{"ok":true,"result":{"worktrees":[],"messages":[],"workers":[],"runs":[]}}' ;;`,
      'esac'
    ].join('\n'), { mode: 0o755 })
    assert.ok(existsSync(fake))
    process.env.ORCA_CLI_COMMAND = fake
    process.env.HOME = dir

    const sessions = await createOrcaCliAdapter().listSessions()
    const hostOf = (id: string) => {
      const session = sessions.find(s => s.id === id)
      assert.ok(session, id)
      return Object.hasOwn(session, 'hostId') ? { hostId: session.hostId } : 'no field'
    }
    assert.equal(sessions.length, agents.length)
    assert.deepEqual(hostOf('demo-local'), { hostId: 'local' })
    assert.deepEqual(hostOf('demo-remote'), { hostId: 'ssh:demo' })
    for (const id of ['demo-absent', 'demo-null', 'demo-empty']) assert.equal(hostOf(id), 'no field', id)
  } finally {
    restore('ORCA_CLI_COMMAND', saved.cli)
    restore('HOME', saved.home)
    rmSync(dir, { recursive: true, force: true })
  }
})

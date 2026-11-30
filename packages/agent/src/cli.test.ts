import { describe, expect, it } from 'vitest'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { checkDocument } from '@hattoriai/poney-core'
import { EXTENSIONS } from './ops'

// The CLI from source, as in development.
const cli = fileURLToPath(new URL('./cli.ts', import.meta.url))
const poney = (...args: string[]) => {
  const r = spawnSync(process.execPath, ['--conditions=poney-source', '--import', 'tsx', cli, ...args], { encoding: 'utf8' })
  return { code: r.status, out: r.stdout, err: r.stderr }
}

describe('poney help', () => {
  it('lists every command', () => {
    for (const flag of ['--help', '-h', 'help']) {
      const r = poney(flag)
      expect(r.code).toBe(0)
      expect(r.out).toContain('poney render <file>')
      expect(r.out).toContain('poney studio')
    }
  })

  it('shows one command', () => {
    for (const args of [['render', '--help'], ['render', '-h'], ['help', 'render'], ['render', 'a.poney', '--help']]) {
      const r = poney(...args)
      expect(r.code).toBe(0)
      expect(r.out).toContain('poney render <file>')
      expect(r.out).not.toContain('poney studio')
    }
  })

  it('names a wrong option, and shows the usage', () => {
    const r = poney('render', 'a.poney', '--bogus')
    expect(r.code).toBe(2)
    expect(r.err).toContain("Unknown option '--bogus'")
    expect(r.err).toContain('poney render <file>')
    // No stack trace.
    expect(r.err).not.toMatch(/\n\s+at /)
  })

  it('names a wrong command', () => {
    const r = poney('bogus')
    expect(r.code).toBe(2)
    expect(r.err).toContain('Unknown command: bogus')
  })
})

describe('poney brief', () => {
  it('lists the language guides at the end of the main guide', () => {
    const r = poney('brief')
    expect(r.code).toBe(0)
    expect(r.out).toContain('## Guides for each language')
    expect(r.out).toContain('`elixir`: Elixir and Erlang')
  })

  it('writes the whole guide through a pipe, up to the end of the example', () => {
    const r = poney('brief')
    expect(r.out.length).toBeGreaterThan(20000)
    expect(r.out.trimEnd().endsWith('```')).toBe(true)
  })

  it('prints the guide for a design, with an example that checks clean', () => {
    const r = poney('brief', '--design')
    expect(r.code).toBe(0)
    expect(r.out).toContain('# A design')
    const example = r.out.slice(r.out.indexOf('```json\n') + 8, r.out.lastIndexOf('```'))
    const checked = checkDocument(JSON.parse(example), { extensions: EXTENSIONS })
    expect(checked.errors).toEqual([])
    expect(checked.warnings).toEqual([])
    expect(checked.document?.walkthroughs[0].kind).toBe('design')
  })

  it('prints one language guide, by id or by a common name', () => {
    const r = poney('brief', '--lang', 'golang')
    expect(r.code).toBe(0)
    expect(r.out).toMatch(/^# Go/)
    expect(r.out).not.toContain('## Guides for each language')
  })

  it('names the guides when a language has none', () => {
    const r = poney('brief', '--lang', 'cobol')
    expect(r.code).toBe(1)
    expect(r.err).toContain('No guide for "cobol"')
    expect(r.err).toContain('ruby')
  })
})

describe('poney check with several repositories', () => {
  const git = (dir: string, ...args: string[]) => spawnSync('git', ['-C', dir, ...args], { encoding: 'utf8' })
  const repoWith = (files: Record<string, string>) => {
    const dir = mkdtempSync(join(tmpdir(), 'poney-repo-'))
    for (const [p, text] of Object.entries(files)) {
      mkdirSync(join(dir, p, '..'), { recursive: true })
      writeFileSync(join(dir, p), text)
    }
    git(dir, 'init', '-q')
    git(dir, 'add', '.')
    git(dir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-q', '-m', 'x')
    return dir
  }

  it('checks each repository from its own folder, and names the ones it could not check', () => {
    const app = repoWith({ 'src/app.ts': 'export const app = 1\n' })
    const billing = repoWith({ 'lib/invoice.ex': 'defmodule Invoice do\nend\n' })
    const file = join(app, 'system.poney')
    writeFileSync(
      file,
      JSON.stringify({
        poneyVersion: '0.3.0',
        project: { id: 's', name: 'S', repositories: [{ id: 'app' }, { id: 'billing' }] },
        model: {
          entities: [
            { id: 'app', kind: 'service', name: 'App', summary: 'A', sourceRefs: [{ path: 'src/app.ts' }] },
            { id: 'billing', kind: 'system', name: 'Billing', summary: 'B', repository: 'billing', sourceRefs: [{ path: 'lib/invoice.ex', symbol: 'Invoice' }] },
          ],
          relationships: [],
        },
      }),
    )
    const both = poney('check', file, '--git', app, '--git', `billing=${billing}`)
    expect(both.code).toBe(0)
    expect(both.out).toContain('Code, sources and proof match')
    expect(both.out).not.toContain('Not checked')
    const one = poney('check', file, '--git', app)
    expect(one.code).toBe(0)
    expect(one.out).toContain('Not checked: 1 reference to code in the repository "billing". Give its folder: --git billing=<folder>')
  })
})

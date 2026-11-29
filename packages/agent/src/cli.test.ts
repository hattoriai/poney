import { describe, expect, it } from 'vitest'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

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

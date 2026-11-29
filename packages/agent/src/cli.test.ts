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

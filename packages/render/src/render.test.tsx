/** @jsxRuntime automatic */
/** @jsxImportSource @hattoriai/poney-diagrams */
import { describe, expect, it } from 'vitest'
import { parseDocument } from '@hattoriai/poney-core'
import { commerce } from '@hattoriai/poney-examples'
import { ownership } from '@hattoriai/poney-ext-ownership'
import { teamMap } from '@hattoriai/poney-ext-ownership/diagram'
import { layoutTeamMap } from '@hattoriai/poney-ext-ownership/layout'
import { registerExtensionLayout } from '@hattoriai/poney-layout'
import { registerDiagram } from '@hattoriai/poney-diagrams'
import { renderScene, renderScenePng } from './index'

const doc = parseDocument(commerce, { extensions: [ownership] })

describe('headless rendering', () => {
  // Every view of every type, like a Mermaid CLI: the extension's own view too, once registered.
  registerDiagram(teamMap)
  registerExtensionLayout('ownership/team-map', layoutTeamMap)
  for (const view of doc.views.map((v) => v.id)) {
    it(`renders the view ${view}, with no CSS a picture cannot read`, async () => {
      const r = await renderScene(doc, { view })
      expect(r.svg).toMatch(/^<svg xmlns/)
      expect(r.svg).not.toMatch(/var\(--|color-mix|class="poney-focus"/)
      expect(r.svg).not.toMatch(/aria-label="(Open|Close) /)
    })
  }

  for (const scene of ['overview', 'lifecycle', 'checkout', 'retry', 'window']) {
    it(`renders ${scene} to a self-contained SVG`, async () => {
      const r = await renderScene(doc, { scene })
      expect(r.svg).toMatch(/^<svg xmlns/)
      expect(r.svg).not.toContain('var(--')
      expect(r.svg).not.toContain('class="poney-focus"')
      expect(r.width).toBeGreaterThan(500)
    })
  }

  it('renders a PNG', async () => {
    const r = await renderScenePng(doc, { scene: 'lifecycle', theme: 'dark' })
    expect(r.png.subarray(1, 4).toString()).toBe('PNG')
    expect(r.png.length).toBeGreaterThan(10_000)
    // Twice the SVG's size: the PNG header holds the real width and height.
    const svg = await renderScene(doc, { scene: 'lifecycle', theme: 'dark' })
    expect([r.png.readUInt32BE(16), r.png.readUInt32BE(20)]).toEqual([svg.width * 2, svg.height * 2])
    expect([r.width, r.height]).toEqual([svg.width * 2, svg.height * 2])
  })

  it('names the scenes it can draw when a scene is unknown', async () => {
    await expect(renderScene(doc, { scene: 'nope' })).rejects.toThrow(/Scenes: overview, lifecycle, checkout/)
  })
})

describe('emphasis in a still picture', () => {
  it('numbers the trace, draws effects and badges, and lists the steps', async () => {
    const { parseDocument } = await import('@hattoriai/poney-core')
    const { readFileSync } = await import('node:fs')
    const doc = parseDocument(JSON.parse(readFileSync(new URL('../../agent/examples/tour.poney', import.meta.url), 'utf8')))
    const { svg } = await renderScene(doc, { scene: 's-save' })
    expect(svg).toContain('One UPDATE checks the version and writes.')
    expect(svg).toContain('p95 12 ms')
    expect((svg.match(/rx="5"/g) ?? []).length).toBeGreaterThanOrEqual(6)
    expect(svg).not.toContain('animateMotion')
  })
})

describe('an extension view that draws stories', () => {
  it('renders every view and scene of the supervision example, and a scene with its focus and callouts', async () => {
    const { readFileSync } = await import('node:fs')
    const { supervision } = await import('@hattoriai/poney-ext-supervision')
    const { tree } = await import('@hattoriai/poney-ext-supervision/diagram')
    const { layoutSupervisionTree } = await import('@hattoriai/poney-ext-supervision/layout')
    registerDiagram(tree)
    registerExtensionLayout('supervision/tree', layoutSupervisionTree)
    const doc = parseDocument(JSON.parse(readFileSync(new URL('../../ext-supervision/examples/phoenix-chat.poney', import.meta.url), 'utf8')), { extensions: [supervision] })
    for (const v of doc.views) {
      const r = await renderScene(doc, { view: v.id })
      expect(r.svg).toMatch(/^<svg xmlns/)
      expect(r.svg).not.toMatch(/var\(--|class="poney-focus"/)
    }
    const scene = await renderScene(doc, { scene: 'rest-for-one' })
    // Callouts are numbered on the picture and in the key, and marks get their tags.
    expect(scene.svg).toContain('Started first, so its crash restarts everything after it.')
    expect(scene.svg).toMatch(/>Changed</)
    expect(scene.svg).toMatch(/>Removed</)
    expect(scene.svg).toContain('1 per open room')
    // What the focus leaves out dims (a still picture writes the dimming as an opacity).
    const dimmed = (svg: string, id: string) => new RegExp(`data-ref="entity:${id}"[^>]*opacity="0.16"`).test(svg)
    expect(dimmed(scene.svg, 'room-sup')).toBe(false)
    doc.walkthroughs[0].scenes[0].focus = ['entity:registry']
    const narrow = await renderScene(doc, { scene: 'rest-for-one' })
    expect(dimmed(narrow.svg, 'room-sup')).toBe(true)
    expect(dimmed(narrow.svg, 'registry')).toBe(false)
    const png = await renderScenePng(doc, { scene: 'rest-for-one' })
    expect(png.png.subarray(1, 4).toString()).toBe('PNG')
    expect(png.png.length).toBeGreaterThan(10_000)
  })
})

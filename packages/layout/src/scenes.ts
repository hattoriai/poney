export * from './architecture'
export * from './sequence'
export * from './dataflow'
export * from './activity'
export * from './erd'
export * from './state'
export * from './usecase'
export * from './dependency'
export * from './map'
export * from './class'

import { deploymentAsMap, type Entity, type Relationship, type PoneyDocument, type Transition, type View } from '@hattoriai/poney-core'
import type { SceneBase, SceneFooter } from './types'
import { layoutArchitecture } from './architecture'
import { layoutSequence } from './sequence'
import { layoutDataFlow } from './dataflow'
import { layoutActivity } from './activity'
import { layoutErd } from './erd'
import { layoutState } from './state'
import { layoutUseCase } from './usecase'
import { layoutDependency } from './dependency'
import { layoutMap } from './map'
import { layoutClass } from './class'
import { layoutTimeline } from './timeline'
import { measure, wrap } from './text'

/** Options a reader may change without changing the document. */
export interface ViewLayoutOptions {
  /** Architecture: containers and groups shown closed. Defaults to the view's own list. */
  collapsed?: string[]
  /** ERD: tables that show every field. */
  expanded?: string[]
  /** Data flow: also draw relationships that carry no data. */
  controlFlow?: boolean
  /** Elements that are not in the model but must be drawn, such as ones a change removed. */
  extraEntities?: Entity[]
  extraRelationships?: Relationship[]
  extraTransitions?: Transition[]
  /** Sequence: draw only these messages and their participants. */
  only?: string[]
  /** Sequence: narrow columns, for stories. */
  compact?: boolean
}

export type ExtensionLayout = (doc: PoneyDocument, view: Extract<View, { type: 'extension' }>, options: ViewLayoutOptions) => SceneBase | Promise<SceneBase>
const extensionLayouts = new Map<string, ExtensionLayout>()

/** Registers the layout for an extension view type, e.g. "ownership/team-map". */
export function registerExtensionLayout(viewType: string, layout: ExtensionLayout) {
  extensionLayouts.set(viewType, layout)
}

/** Lays out any view. The result is plain data that any renderer can draw. */
export async function layoutView(doc: PoneyDocument, view: View, options: ViewLayoutOptions = {}): Promise<SceneBase> {
  return withFooter(await layoutBody(doc, view, options), view)
}

export const FOOTER = { pad: 40, note: 12.5, line: 19, legend: 12, swatch: 14 } as const

/** Adds the view's legend and notes under the diagram, as wide as the diagram. */
export function withFooter<S extends SceneBase>(scene: S, view: View): S {
  const notes = view.notes ?? []
  const legend = view.legend ?? []
  if (!notes.length && !legend.length) return scene
  const x = FOOTER.pad
  const w = Math.max(420, scene.width - FOOTER.pad * 2)
  const top = scene.height - FOOTER.pad / 2
  let y = top
  const keys: SceneFooter['legend'] = []
  if (legend.length) {
    let cx = x
    y += FOOTER.line / 2
    for (const [index, l] of legend.entries()) {
      const iw = FOOTER.swatch + 8 + measure(l.label, FOOTER.legend, 500) + 22
      if (cx > x && cx + iw > x + w) {
        cx = x
        y += FOOTER.line + 4
      }
      keys.push({ x: cx, y, tone: l.tone, label: l.label, index })
      cx += iw
    }
    y += FOOTER.line / 2 + (notes.length ? 14 : 0)
  }
  const lines: SceneFooter['notes'] = []
  notes.forEach((n, i) => {
    if (i) y += 8
    for (const text of wrap(n, w, FOOTER.note, 400, 8)) {
      y += FOOTER.line
      lines.push({ x, y: y - 5, text, index: i })
    }
  })
  const bottom = y + FOOTER.pad
  return { ...scene, height: Math.ceil(bottom), footer: { x, y: top, w, h: y - top, legend: keys, notes: lines } }
}

async function layoutBody(doc: PoneyDocument, view: View, options: ViewLayoutOptions): Promise<SceneBase> {
  switch (view.type) {
    case 'architecture':
      return layoutArchitecture(doc, view, options)
    case 'map':
      return layoutMap(doc, view, options)
    case 'deployment': {
      // Drawn as a map: each node a frame, each entity inside the node it runs on.
      const m = deploymentAsMap(doc, view, { entities: options.extraEntities, relationships: options.extraRelationships })
      return layoutMap(m.doc, m.view, { ...options, extraEntities: m.extraEntities })
    }
    case 'sequence':
      return layoutSequence(doc, view, options)
    case 'dataflow':
      return layoutDataFlow(doc, view, options)
    case 'activity':
      return layoutActivity(doc, view)
    case 'erd':
      return layoutErd(doc, view, options)
    case 'state':
      return layoutState(doc, view, options)
    case 'usecase':
      return layoutUseCase(doc, view)
    case 'dependency':
      return layoutDependency(doc, view)
    case 'class':
      return layoutClass(doc, view, options)
    case 'timeline':
      return layoutTimeline(doc, view)
    case 'extension': {
      const layout = extensionLayouts.get(view.extension)
      if (!layout) throw new Error(`No layout registered for "${view.extension}"`)
      return layout(doc, view, options)
    }
  }
}

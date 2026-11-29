import type { View } from '@hattoriai/poney-core'
import { viewKey, type AnyDiagramModule } from './types'
import { STORY_TYPES } from '../scene'
import { architecture } from './architecture'
import { sequence } from './sequence'
import { dataflow } from './dataflow'
import { activity } from './activity'
import { erd } from './erd'
import { state } from './state'
import { usecase } from './usecase'
import { dependency } from './dependency'
import { deployment, map } from './map'
import { classDiagram } from './class'
import { timeline } from './timeline'
import { withSceneFooter } from './footer'

/** The core diagram types. Extensions add theirs with registerDiagram. */
export const BUILT_IN_DIAGRAMS: AnyDiagramModule[] = [architecture, map, sequence, dataflow, activity, erd, state, usecase, dependency, classDiagram, timeline, deployment].map(withSceneFooter)

const modules = new Map<string, AnyDiagramModule>(BUILT_IN_DIAGRAMS.map((m) => [m.key, m]))

/** Adds (or replaces) the renderer for a view type, e.g. an extension's "ownership/team-map". */
export function registerDiagram(module: AnyDiagramModule) {
  modules.set(module.key, withSceneFooter(module))
}

/** The renderer for a view, if one is registered. */
export function diagramFor(view: View): AnyDiagramModule | undefined {
  return modules.get(viewKey(view))
}

/**
 * Whether a walkthrough scene draws this view as a story (focus, marks,
 * callouts, effects, badges and the trace): the core STORY_TYPES, and every
 * view whose diagram module sets `story`.
 */
export function drawsAsStory(view: View): boolean {
  return STORY_TYPES.includes(view.type) || !!diagramFor(view)?.story
}

export function diagramByKey(key: string): AnyDiagramModule | undefined {
  return modules.get(key)
}

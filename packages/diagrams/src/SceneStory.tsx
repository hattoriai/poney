/** @jsxRuntime automatic */
/** @jsxImportSource @hattoriai/poney-diagrams */
import type { Entity, View } from '@hattoriai/poney-core'
import type { MapScene, SceneBase, SequenceScene, StateScene } from '@hattoriai/poney-layout'
import { diagramFor } from './diagrams/registry'
import { MapStory } from './MapStory'
import { SequenceStory } from './SequenceStory'
import { StateStory } from './StateStory'
import { EmphasisOver, EmphasisUnder } from './emphasis'
import { SceneFooter } from './footer'

/**
 * Draws a scene with its focus, marks, callouts, effects, badges and trace.
 * Maps, sequences and state machines have their own story style; activity,
 * ERD and class diagrams, and extension diagrams that set `story`, draw with
 * their diagram renderer, which reads the same story state.
 */
export function SceneStory({ view, scene, extra }: { view: View; scene: SceneBase; extra?: Entity[] }) {
  const module = diagramFor(view)
  const Diagram = module?.story ? module.Renderer : undefined
  const body =
    view.type === 'map' || view.type === 'deployment' ? (
      <MapStory scene={scene as MapScene} extra={extra} viewId={view.id} />
    ) : view.type === 'sequence' ? (
      <SequenceStory scene={scene as SequenceScene} />
    ) : view.type === 'state' ? (
      <StateStory scene={scene as StateScene} />
    ) : Diagram ? (
      <Diagram view={view} scene={scene} />
    ) : null
  if (!body) return null
  return (
    <g>
      <EmphasisUnder scene={scene} view={view} />
      {body}
      <EmphasisOver scene={scene} view={view} />
      {!Diagram && <SceneFooter scene={scene} viewId={view.id} />}
    </g>
  )
}

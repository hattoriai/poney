/** @jsxRuntime automatic */
/** @jsxImportSource @hattoriai/poney-diagrams */
import type { Entity, View } from '@hattoriai/poney-core'
import type { MapScene, SceneBase, SequenceScene, StateScene } from '@hattoriai/poney-layout'
import { diagramFor } from './diagrams/registry'
import { MapStory } from './MapStory'
import { SequenceStory } from './SequenceStory'
import { StateStory } from './StateStory'
import { EmphasisOver, EmphasisUnder } from './emphasis'

/**
 * Draws a scene with its focus, marks, callouts, effects, badges and trace.
 * Maps, sequences and state machines have their own story style; activity,
 * ERD and class diagrams draw with their diagram renderer, which reads the
 * same story state.
 */
export function SceneStory({ view, scene, extra }: { view: View; scene: SceneBase; extra?: Entity[] }) {
  const Diagram = view.type === 'activity' || view.type === 'erd' || view.type === 'class' ? diagramFor(view)?.Renderer : undefined
  const body =
    view.type === 'map' ? (
      <MapStory scene={scene as MapScene} extra={extra} />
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
    </g>
  )
}

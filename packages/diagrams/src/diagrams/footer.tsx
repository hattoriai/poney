/** @jsxRuntime automatic */
/** @jsxImportSource @hattoriai/poney-diagrams */
import type { AnyDiagramModule } from './types'
import { SceneFooter } from '../footer'

const wrapped = new WeakSet<object>()

/** The module, with the view's legend and notes drawn under its diagram. */
export function withSceneFooter(module: AnyDiagramModule): AnyDiagramModule {
  if (wrapped.has(module)) return module
  const Inner = module.Renderer
  const out: AnyDiagramModule = {
    ...module,
    Renderer: (props: Parameters<typeof Inner>[0]) => (
      <g>
        <Inner {...props} />
        <SceneFooter scene={props.scene} viewId={props.view?.id} />
      </g>
    ),
  }
  wrapped.add(out)
  return out
}

/** @jsxRuntime automatic */
/** @jsxImportSource @hattoriai/poney-diagrams */
import type { SceneBase } from '@hattoriai/poney-layout'
import { toneColor, toneWash } from './tone'
import { useEditText } from './render'

/** The view's legend and notes, under the diagram. */
export function SceneFooter({ scene, viewId }: { scene: SceneBase; viewId?: string }) {
  const editable = useEditText()
  const f = scene.footer
  if (!f) return null
  const at = (path: (string | number)[]) => editable(viewId ? { view: viewId, path } : undefined)
  return (
    <g pointerEvents="none">
      {f.legend.map((l, i) => (
        <g key={`l${i}`}>
          <rect x={l.x} y={l.y - 6} width={14} height={11} rx={3} fill={toneWash(l.tone, 16)} stroke={toneColor(l.tone)} strokeWidth={1.1} />
          <text x={l.x + 22} y={l.y + 4} fontSize={12} fontWeight={500} fill="var(--poney-ink-2)" {...at(['legend', l.index, 'label'])}>
            {l.label}
          </text>
        </g>
      ))}
      {f.notes.map((n, i) => (
        <text key={`n${i}`} x={n.x} y={n.y} fontSize={12.5} fill="var(--poney-ink-2)" {...at(['notes', n.index])}>
          {n.text}
        </text>
      ))}
    </g>
  )
}

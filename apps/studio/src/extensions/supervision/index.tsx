import { childrenOf, intensityText, isSupervisor, restartsWith, RESTART_TEXT, STRATEGY_TEXT, supervision, supervisionOf, TREE_VIEW } from '@hattoriai/poney-ext-supervision'
import { layoutSupervisionTree } from '@hattoriai/poney-ext-supervision/layout'
import { tree } from '@hattoriai/poney-ext-supervision/diagram'
import { EntityLink, Facts } from '@/components/inspector/parts'
import type { StudioExtension } from '@/features/extensions'

/** A shutdown as people say it. */
const shutdownText = (s: number | string | undefined) => (s === undefined ? undefined : typeof s === 'number' ? `Waits ${s} ms` : s === 'brutal-kill' ? 'Killed at once' : 'Waits until it stops')

/** The supervision extension in the Studio: the tree view and an inspector section. */
export const supervisionStudio: StudioExtension = {
  core: supervision,
  diagrams: [tree],
  layouts: { [TREE_VIEW]: layoutSupervisionTree },
  inspector: [
    {
      id: 'supervision',
      title: 'Supervision',
      render({ ref, doc, idx }) {
        if (ref.kind !== 'entity' || !doc.extensions.some((e) => e.name === 'supervision')) return null
        const entity = idx.entities.get(ref.id)
        if (!entity) return null
        const facet = supervisionOf(entity)
        if (isSupervisor(entity)) {
          const children = childrenOf(doc, entity.id)
          return (
            <div>
              <Facts
                items={[
                  ['Strategy', facet?.strategy && `${facet.strategy}. ${STRATEGY_TEXT[facet.strategy]}`],
                  ['Children', facet?.dynamic ? 'Started at run time' : undefined],
                  ['Intensity', intensityText(facet)],
                ]}
              />
              <p className="mb-1 mt-3 text-[11.5px] text-ink-3">Starts {children.length}, in this order</p>
              {children.map((e) => <EntityLink key={e.id} id={e.id} />)}
            </div>
          )
        }
        const parent = entity.parent ? idx.entities.get(entity.parent) : undefined
        if (!isSupervisor(parent)) return null
        const together = restartsWith(doc, entity.id).filter((e) => e.id !== entity.id)
        return (
          <div>
            <EntityLink id={parent!.id} secondary="Supervisor" />
            <div className="mt-2">
              <Facts items={[['Restart', facet?.restart && `${facet.restart}. ${RESTART_TEXT[facet.restart]}`], ['Shutdown', shutdownText(facet?.shutdown)]]} />
            </div>
            {together.length > 0 && (
              <>
                <p className="mb-1 mt-3 text-[11.5px] text-ink-3">Restarts with it</p>
                {together.map((e) => <EntityLink key={e.id} id={e.id} />)}
              </>
            )}
          </div>
        )
      },
    },
  ],
}

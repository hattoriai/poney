import type { ChangeState, PoneyDocument, Walkthrough } from '../schema/document'
import { compareModels } from './compare'
import { parseRef, refKey } from './refs'

const cache = new WeakMap<Walkthrough, Map<string, ChangeState>>()

/**
 * The change state of each element a walkthrough changes, by ref key: what
 * `before` and the document's model say is new, changed or removed, and what
 * its marks add (an element marked changed whose description stayed the
 * same). A walkthrough with no `before` has only its marks.
 */
export function marksOf(doc: PoneyDocument, w: Walkthrough): Map<string, ChangeState> {
  const known = cache.get(w)
  if (known) return known
  const out = new Map<string, ChangeState>()
  if (w.before) for (const c of compareModels(w.before, doc.model)) out.set(c.ref, c.state)
  for (const m of w.marks) {
    const ref = parseRef(m.ref)
    if (ref && !out.has(refKey(ref))) out.set(refKey(ref), m.state)
  }
  cache.set(w, out)
  return out
}

/** Walkthroughs that show a view, in a scene or as their overview. */
export function walkthroughsShowing(doc: PoneyDocument, viewId: string): Walkthrough[] {
  return doc.walkthroughs.filter((w) => w.overview === viewId || w.scenes.some((s) => s.view === viewId))
}

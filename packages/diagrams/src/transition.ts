/**
 * The move from one mode of a change to another (before, change, after).
 * Each mode is a picture of its own, laid out for its own model, so a box
 * can be in another place, a line can take another path, and some elements
 * are only in one picture. To keep the reader's eye on what stays, the host
 * takes a copy of the drawing before it draws the next mode, then plays:
 *
 * - a box in both pictures moves from its old place to its new one: the
 *   styles glide a box that the renderer keeps, and this glides one that it
 *   draws again;
 * - what is only in the new picture fades in;
 * - what is only in the old picture, and the old path of a line that moved,
 *   fades out on top.
 *
 * It works on the SVG that the renderers draw: elements are known by their
 * `data-ref`, so it needs no knowledge of a diagram type. A reader who asks
 * for reduced motion gets the new picture at once.
 */

/** Boxes move; everything else fades. */
const BOX = /^(entity|state|dataType|activityNode|useCase):/

/** As long as the glide of a box in the styles (.poney-story-el). */
export const MODE_CHANGE_MS = 420

export interface DrawingCopy {
  /** The old drawing, as it was. */
  copy: Element
  /** Where each element with a ref was, in the drawing's own units. */
  places: Map<string, { x: number; y: number }>
  /** Each element with a ref, and each part with none, as markup: to know what did not change. */
  marks: Map<string, string>
  rest: Set<string>
}

const signature = (el: Element) => el.outerHTML.replace(/ class="[^"]*"/g, '')

/** The elements with a ref that are not inside another one, and the parts with no ref outside them. */
function parts(root: Element): { refs: Element[]; rest: Element[] } {
  const refs: Element[] = []
  const rest: Element[] = []
  const walk = (el: Element) => {
    for (const child of Array.from(el.children)) {
      if (child.hasAttribute('data-poney-copy') || child.tagName.toLowerCase() === 'title' || child.tagName.toLowerCase() === 'defs') continue
      if (child.hasAttribute('data-ref')) refs.push(child)
      else if (child.querySelector('[data-ref]')) walk(child)
      else rest.push(child)
    }
  }
  walk(root)
  return { refs, rest }
}

/** The top left corner of an element, in the units of `root`. */
function placeOf(el: Element, root: SVGGraphicsElement): { x: number; y: number } | undefined {
  const ctm = root.getScreenCTM()
  if (!ctm || !(el instanceof SVGGraphicsElement)) return undefined
  const r = el.getBoundingClientRect()
  if (!r.width && !r.height) return undefined
  const p = new DOMPoint(r.left, r.top).matrixTransform(ctm.inverse())
  return { x: p.x, y: p.y }
}

/** A copy of the drawing in `root`, to play the move to the next mode from. */
export function copyDrawing(root: SVGGraphicsElement): DrawingCopy {
  const { refs, rest } = parts(root)
  const places = new Map<string, { x: number; y: number }>()
  const marks = new Map<string, string>()
  for (const el of refs) {
    const key = el.getAttribute('data-ref')!
    const at = placeOf(el, root)
    if (at && !places.has(key)) places.set(key, at)
    marks.set(key, signature(el))
  }
  const copy = document.createElementNS('http://www.w3.org/2000/svg', 'g')
  for (const child of Array.from(root.children)) if (!child.hasAttribute('data-poney-copy')) copy.append(child.cloneNode(true))
  return { copy, places, marks, rest: new Set(rest.map(signature)) }
}

/** The transform an element has from its attribute, as CSS. */
function ownTransform(el: Element): string {
  const list = (el as SVGGraphicsElement).transform?.baseVal
  const m = list && list.numberOfItems ? list.consolidate()?.matrix : undefined
  return m ? `matrix(${m.a},${m.b},${m.c},${m.d},${m.e},${m.f})` : ''
}

function reduced(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Plays the move from the drawing in `from` to the drawing that `root`
 * holds now. Call it right after the next mode is drawn.
 */
export function playModeChange(root: SVGGraphicsElement, from: DrawingCopy, duration = MODE_CHANGE_MS): void {
  if (reduced() || typeof root.animate !== 'function') return
  const ease = 'cubic-bezier(0.4, 0, 0.2, 1)'
  const fade = Math.round(duration * 0.6)
  const { refs, rest } = parts(root)
  const kept = new Set<string>()
  const moved = new Map<string, { dx: number; dy: number }>()

  for (const el of refs) {
    const key = el.getAttribute('data-ref')!
    const was = from.marks.get(key)
    if (was === undefined) {
      el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: fade, delay: duration - fade, easing: ease, fill: 'backwards' })
      continue
    }
    const old = from.places.get(key)
    const now = placeOf(el, root)
    const dx = old && now ? old.x - now.x : 0
    const dy = old && now ? old.y - now.y : 0
    const still = Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5
    // A box that the renderer kept starts where it was: the styles glide it (.poney-story-el) and recolour it.
    if (still && (BOX.test(key) || was === signature(el))) {
      kept.add(key)
      continue
    }
    if (BOX.test(key) && !still) {
      // The box moves from where it was; the copy shows the old look on top while the new one comes in.
      const own = ownTransform(el)
      el.animate([{ transform: `translate(${dx}px, ${dy}px) ${own}` }, { transform: own || 'none' }], { duration, easing: ease })
      moved.set(key, { dx, dy })
      if (was === signature(el)) kept.add(key)
    } else el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: fade, delay: duration - fade, easing: ease, fill: 'backwards' })
  }
  const restNow = new Set(rest.map(signature))
  for (const el of rest) if (!from.rest.has(signature(el))) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: fade, delay: duration - fade, easing: ease, fill: 'backwards' })

  // The old drawing on top: without what stayed as it was, fading out; a box that moved goes along with its new place.
  const copy = from.copy
  const old = parts(copy)
  for (const el of old.refs) {
    const key = el.getAttribute('data-ref')!
    if (kept.has(key)) el.remove()
  }
  for (const el of old.rest) if (restNow.has(signature(el))) el.remove()
  if (!copy.querySelector('*')) return
  copy.setAttribute('pointer-events', 'none')
  copy.setAttribute('aria-hidden', 'true')
  copy.setAttribute('data-poney-copy', '')
  root.querySelectorAll(':scope > [data-poney-copy]').forEach((x) => x.remove())
  root.append(copy)
  for (const el of parts(copy).refs) {
    const m = moved.get(el.getAttribute('data-ref')!)
    el.removeAttribute('data-ref')
    if (!m) continue
    const own = ownTransform(el)
    el.animate([{ transform: own || 'none' }, { transform: `translate(${-m.dx}px, ${-m.dy}px) ${own}` }], { duration, easing: ease, fill: 'forwards' })
  }
  copy.animate([{ opacity: 1 }, { opacity: 0 }], { duration: fade, easing: ease, fill: 'forwards' }).finished.then(
    () => copy.remove(),
    () => copy.remove(),
  )
}

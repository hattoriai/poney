import { describe, expect, it } from 'vitest'
import { commerce, giftCards } from '@hattoriai/poney-examples'
import { ownership } from '@hattoriai/poney-ext-ownership'
import { checkDocument, formatCheck } from './lint'

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v))

describe('checkDocument', () => {
  it('passes the sample walkthrough with only minor warnings', () => {
    const r = checkDocument(commerce, { extensions: [ownership] })
    expect(r.ok).toBe(true)
    expect(r.warnings.filter((w) => w.path.startsWith('walkthroughs')).map((w) => w.code)).toEqual([])
  })

  it('passes the sample design with no warnings on it', () => {
    const r = checkDocument(giftCards, { extensions: [ownership] })
    expect(r.ok).toBe(true)
    expect(r.document?.walkthroughs.map((w) => w.kind)).toEqual(['design'])
    expect(r.warnings.filter((w) => w.path.startsWith('walkthroughs')).map((w) => w.code)).toEqual([])
  })

  it('warns, without refusing, when a timeline event links to a walkthrough the document does not have', () => {
    const doc = clone(commerce)
    doc.walkthroughs = doc.walkthroughs!.filter((w) => w.id !== 'payment-retry')
    const r = checkDocument(doc, { extensions: [ownership] })
    expect(r.ok).toBe(true)
    expect(r.warnings.filter((w) => w.code === 'event-link').length).toBeGreaterThan(0)
    expect(checkDocument(commerce, { extensions: [ownership] }).warnings.some((w) => w.code === 'event-link')).toBe(false)
  })

  it('suggests the closest id for a typo', () => {
    const doc = clone(commerce)
    doc.walkthroughs![0].scenes[0].callouts![1].target = 'transition:order-lifecycle:t-decline'
    const r = checkDocument(doc, { extensions: [ownership] })
    expect(r.errors[0].hint).toContain('"transition:order-lifecycle:t-declined"')
  })

  it('warns when a callout points outside the scene view', () => {
    const doc = clone(commerce)
    doc.walkthroughs![0].scenes[0].callouts!.push({ target: 'entity:redis', text: 'Not here' })
    const r = checkDocument(doc, { extensions: [ownership] })
    expect(r.warnings.some((w) => w.code === 'callout-outside-view')).toBe(true)
    expect(formatCheck(r)).toContain('→ The number would have nothing to sit on')
  })
})

describe('tours', () => {
  const tourOf = () => clone(commerce.walkthroughs!.find((w) => w.id === 'kestrel-tour')!)
  const withWalk = (w: unknown) => ({ ...clone(commerce), walkthroughs: [w] })

  it('needs no marks, before or after', () => {
    const r = checkDocument(withWalk(tourOf()), { extensions: [ownership] })
    expect(r.errors).toEqual([])
    expect(r.warnings.filter((w) => w.path.startsWith('walkthroughs')).map((w) => w.code)).toEqual([])
  })

  it('refuses marks and diff lines', () => {
    const w = tourOf() as Record<string, any>
    w.marks = [{ ref: 'entity:order-service', state: 'changed' }]
    w.scenes[2].code = [{ path: 'a.go', hunks: [{ lines: [{ kind: 'add', new: 1, text: 'x' }] }] }]
    const r = checkDocument(withWalk(w), { extensions: [ownership] })
    expect(r.errors.map((e) => e.message)).toEqual(['A tour has no marks', 'A tour shows code as it is, but this line is "add"'])
  })

  it('asks a tour scene to lead to the code', () => {
    const w = tourOf() as Record<string, any>
    w.scenes[3].proof = []
    expect(checkDocument(withWalk(w), { extensions: [ownership] }).warnings.map((x) => x.code)).toContain('no-source')
  })

  it('still needs before and after in a change', () => {
    const w = clone(commerce.walkthroughs![0]) as Record<string, any>
    delete w.story.after
    expect(checkDocument(withWalk(w), { extensions: [ownership] }).errors[0]).toMatchObject({ path: 'walkthroughs.0.story.after' })
  })
})

describe('designs', () => {
  const withWalk = (w: unknown) => ({ ...clone(commerce), walkthroughs: [w] })
  /** The payment retry change, as a design: no code yet, the tests to come. */
  const design = (base?: string) => {
    const w = clone(commerce.walkthroughs!.find((x) => x.id === 'payment-retry')!) as Record<string, any>
    w.kind = 'design'
    w.source = { kind: 'Request', ...(base ? { base } : {}) }
    for (const s of w.scenes) {
      s.code = []
      s.proof = (s.proof ?? []).map((p: Record<string, unknown>) => ({ text: p.text, missing: true }))
    }
    return w
  }
  /** With no model before it and no marks, as a design of a new system has: what was only before goes from its scenes. */
  const unmarked = (w: Record<string, any>) => {
    const gone = (ref: string) => ['t-decline-cancel', 'c21-cancel'].some((id) => ref.endsWith(`:${id}`))
    for (const s of w.scenes) {
      s.focus = s.focus.filter((f: string) => !gone(f))
      s.callouts = s.callouts.filter((c: { target: string }) => !gone(c.target))
    }
    w.marks = []
    delete w.before
    return w
  }

  it('reads a design of a change like a change', () => {
    const r = checkDocument(withWalk(design('3f9a2c1')), { extensions: [ownership] })
    expect(r.errors).toEqual([])
    expect(r.warnings.filter((w) => w.path.startsWith('walkthroughs')).map((w) => w.code)).toEqual([])
    // A model before it that is the same as after: nothing changes.
    const same = { ...unmarked(design('3f9a2c1')), before: clone(commerce).model }
    expect(checkDocument(withWalk(same), { extensions: [ownership] }).warnings.map((w) => w.code)).toContain('no-marks')
  })

  it('asks for no marks in a design of a new system', () => {
    const r = checkDocument(withWalk(unmarked(design())), { extensions: [ownership] })
    expect(r.errors).toEqual([])
    expect(r.warnings.map((x) => x.code)).not.toContain('no-marks')
    expect(r.warnings.map((x) => x.code)).not.toContain('no-change-shown')
  })

  it('refuses marks and a model before it in a design of a new system, and a diff in any design', () => {
    const w = design()
    w.scenes[2].code = [{ path: 'a.go', hunks: [{ lines: [{ kind: 'del', old: 1, text: 'x' }] }] }]
    const messages = checkDocument(withWalk(w), { extensions: [ownership] }).errors.map((e) => e.message)
    expect(messages).toContain('A design of a new system has no marks')
    expect(messages).toContain('A design of a new system has no "before"')
    expect(messages).toContain('A design has no diff yet, but this line is "del"')
  })
})

describe('emphasis', () => {
  const tour = () => clone(commerce.walkthroughs!.find((w) => w.id === 'kestrel-tour')!) as Record<string, any>
  const run = (w: unknown) => checkDocument({ ...clone(commerce), walkthroughs: [w] }, { extensions: [ownership] })

  it('accepts a trace, effects and badges on what the picture shows', () => {
    const r = run(tour())
    expect(r.errors).toEqual([])
    expect(r.warnings.filter((w) => w.path.startsWith('walkthroughs'))).toEqual([])
  })

  it('refuses refs that do not exist, and warns about misplaced emphasis', () => {
    const w = tour()
    w.scenes[1].trace.push({ ref: 'message:checkout:c99' })
    expect(run(w).errors[0]).toMatchObject({ path: 'walkthroughs.0.scenes.1.trace.8.ref' })
    const v = tour()
    v.scenes[1].effects.push({ target: 'entity:customer', as: 'flow' })
    v.scenes[1].badges.push({ target: 'message:checkout:c1', text: 'a very long badge text here' })
    v.scenes[0].effects.push({ target: 'entity:catalog-service', as: 'attention' })
    expect(run(v).warnings.map((x) => x.code)).toEqual(expect.arrayContaining(['flow-on-box', 'long-label', 'effect-outside-view']))
  })
})

describe('scenes on activity, ERD and class views', () => {
  const sceneOn = (view: string, focus: string[] = []) => {
    const doc = clone(commerce)
    const w = doc.walkthroughs![0]
    w.scenes.push({ id: 'extra', title: 'More', text: 'x', view, focus, callouts: [] } as never)
    return checkDocument(doc, { extensions: [ownership] }).warnings.filter((x) => x.path.startsWith('walkthroughs.0.scenes'))
  }

  it('draws them with focus and callouts, so it does not warn', () => {
    for (const v of ['checkout-activity', 'data-model', 'order-classes']) expect(sceneOn(v, v === 'checkout-activity' ? ['activityNode:checkout-process:a-authorize'] : v === 'data-model' ? ['dataType:orders'] : []).map((x) => x.code)).not.toContain('view-not-drawn')
  })

  it('says what a view without a story style leaves out', () => {
    const w = sceneOn('use-cases').find((x) => x.code === 'view-not-drawn')!
    expect(w.message).toBe('A use case view does not show a scene\'s focus, marks or callouts')
    expect(w.hint).not.toContain('cannot draw')
  })

  it('trusts an extension view type that says scenes draw it as a story', () => {
    const doc = clone(commerce)
    doc.walkthroughs![0].scenes.push({ id: 'extra', title: 'More', text: 'x', view: 'team-map', focus: [], callouts: [] } as never)
    const codes = (ext: typeof ownership) => checkDocument(doc, { extensions: [ext] }).warnings.filter((x) => x.path.startsWith('walkthroughs.0.scenes')).map((x) => x.code)
    expect(codes(ownership)).toContain('view-not-drawn')
    const story = { ...ownership, views: { 'team-map': { ...ownership.views['team-map'], story: true } } }
    expect(codes(story)).not.toContain('view-not-drawn')
  })

  it('asks for a focus on a large ERD or activity', () => {
    expect(sceneOn('data-model').map((x) => x.code)).toContain('scene-too-big')
    expect(sceneOn('data-model', ['dataType:orders']).map((x) => x.code)).not.toContain('scene-too-big')
    expect(sceneOn('checkout-activity').map((x) => x.code)).toContain('scene-too-big')
  })
})

describe('classes', () => {
  it('warns when a class lists more members than a diagram shows', () => {
    const doc = clone(commerce)
    doc.model.entities.find((e) => e.id === 'line-item-class')!.operations = Array.from({ length: 9 }, (_, i) => ({ name: `Op${i}` }))
    const w = checkDocument(doc, { extensions: [ownership] }).warnings.find((x) => x.code === 'too-many-members')!
    expect(w.message).toBe('"LineItem" lists 9 operations')
  })
})

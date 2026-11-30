import type { PoneyDocumentInput } from '@hattoriai/poney-core'
import { commerce } from './index'

type Doc = PoneyDocumentInput
type Model = NonNullable<Doc['model']>
type Entity = NonNullable<Model['entities']>[number]
type Relationship = NonNullable<Model['relationships']>[number]
type DataType = NonNullable<Model['dataTypes']>[number]
type Field = NonNullable<DataType['fields']>[number]
type Behavior = NonNullable<Model['behaviors']>[number]
/** The parts of a sequence this design adds to (the schema's step type is recursive). */
type Message = { type: 'message'; id: string; kind: 'call' | 'return' | 'async' | 'self'; from: string; to: string; label: string; relationship?: string }
type Fragment = { type: 'fragment'; id: string; kind: 'opt' | 'alt'; label: string; branches: { guard: string; steps: Step[] }[] }
type Step = Message | Fragment
type Interaction = { participants: string[]; steps: Step[] }

const field = (name: string, type: string, extra: Partial<Field> = {}): Field => ({ name, type, ...extra })
const message = (id: string, kind: Message['kind'], from: string, to: string, label: string, extra: Partial<Message> = {}): Message => ({ type: 'message', id, kind, from, to, label, ...extra })

const entities: Entity[] = [
  {
    id: 'gift-card-service',
    kind: 'service',
    name: 'Gift card service',
    parent: 'kestrel',
    technology: 'Go',
    summary: 'Issues gift cards, holds their balance at checkout, and redeems or releases the hold.',
    description: 'Owns the gift card ledger. A balance moves only through a hold: checkout holds an amount, then redeems it when the order is paid, or releases it when the payment fails.',
    tags: ['critical-path'],
    sourceRefs: [{ path: 'services/giftcards/internal/ledger.go', symbol: 'Hold' }],
    ext: { ownership: { team: 'team-payments' } },
  },
  { id: 'gift-card-db', kind: 'database', name: 'Gift card DB', parent: 'kestrel', technology: 'PostgreSQL 16', summary: 'Gift cards, their balances, and every hold.' },
]

const relationships: Relationship[] = [
  { id: 'r-order-giftcard', kind: 'calls', source: 'order-service', target: 'gift-card-service', label: 'Holds and redeems balance', protocol: 'gRPC' },
  { id: 'r-gateway-giftcard', kind: 'calls', source: 'api-gateway', target: 'gift-card-service', label: 'Checks codes, issues cards' },
  { id: 'r-giftcard-db', kind: 'reads-writes', source: 'gift-card-service', target: 'gift-card-db', label: 'Ledger' },
  { id: 'r-giftcard-eventbus', kind: 'publishes', source: 'gift-card-service', target: 'event-bus', label: 'GiftCardIssued' },
  { id: 'dep-gift-card-service', kind: 'deployed-on', source: 'gift-card-service', target: 'eks', label: 'Runs on' },
  { id: 'dep-gift-card-db', kind: 'deployed-on', source: 'gift-card-db', target: 'rds', label: 'Runs on' },
]

const dataTypes: DataType[] = [
  {
    id: 'gift-cards',
    kind: 'table',
    name: 'gift_cards',
    summary: 'One row per gift card.',
    ownedBy: 'gift-card-service',
    storedIn: 'gift-card-db',
    fields: [
      field('id', 'uuid', { primaryKey: true }),
      field('code', 'text', { unique: true, description: 'Stored hashed. The customer types it.' }),
      field('balance_cents', 'integer'),
      field('currency', 'char(3)'),
      field('status', 'gift_card_status'),
      field('expires_at', 'timestamptz', { nullable: true }),
    ],
  },
  {
    id: 'gift-card-holds',
    kind: 'table',
    name: 'gift_card_holds',
    summary: 'An amount held for one order, until it is redeemed or released.',
    ownedBy: 'gift-card-service',
    storedIn: 'gift-card-db',
    fields: [
      field('id', 'uuid', { primaryKey: true }),
      field('gift_card_id', 'uuid', { references: { dataType: 'gift-cards', field: 'id' } }),
      field('order_id', 'uuid', { description: 'Logical reference to orders.id.' }),
      field('amount_cents', 'integer'),
      field('status', 'text', { description: 'held, redeemed or released.' }),
      field('expires_at', 'timestamptz', { description: 'A hold that nobody redeems is released.' }),
    ],
  },
]

const lifecycle: Behavior = {
  kind: 'state-machine',
  id: 'gift-card-lifecycle',
  name: 'Gift card lifecycle',
  summary: 'From issue to a used, expired or cancelled card.',
  owner: 'gift-card-service',
  subject: 'gift-cards',
  states: [
    { id: 'gc-start', kind: 'initial', name: 'Start' },
    { id: 'gc-active', kind: 'state', name: 'Active', description: 'Has a balance the customer can spend.' },
    { id: 'gc-held', kind: 'state', name: 'Partly held', description: 'Part or all of the balance is held for an order.' },
    { id: 'gc-used', kind: 'final', name: 'Used up', outcome: 'success' },
    { id: 'gc-expired', kind: 'final', name: 'Expired', outcome: 'failure', entryActions: ['Keep the balance for accounting'] },
    { id: 'gc-cancelled', kind: 'final', name: 'Cancelled', outcome: 'failure' },
  ],
  transitions: [
    { id: 'gc-t-issue', from: 'gc-start', to: 'gc-active', event: 'Issued', triggeredBy: 'store-operator', actions: ['Publish GiftCardIssued'] },
    { id: 'gc-t-hold', from: 'gc-active', to: 'gc-held', event: 'Hold at checkout', triggeredBy: 'order-service' },
    { id: 'gc-t-release', from: 'gc-held', to: 'gc-active', event: 'Release', guard: 'payment declined or hold expired' },
    { id: 'gc-t-redeem-left', from: 'gc-held', to: 'gc-active', event: 'Redeem', guard: 'balance left' },
    { id: 'gc-t-redeem-all', from: 'gc-held', to: 'gc-used', event: 'Redeem', guard: 'no balance left' },
    { id: 'gc-t-expire', from: 'gc-active', to: 'gc-expired', event: 'Expiry date passes' },
    { id: 'gc-t-cancel', from: 'gc-active', to: 'gc-cancelled', event: 'Cancelled by an operator', triggeredBy: 'store-operator' },
  ],
}

/** Checkout after the design: hold before the card, redeem when paid, release when declined. */
function withGiftCards(checkout: Interaction) {
  checkout.participants.splice(checkout.participants.indexOf('payment-service'), 0, 'gift-card-service')
  const steps = checkout.steps
  const hold: Fragment = {
    type: 'fragment',
    id: 'c-gift',
    kind: 'opt',
    label: 'Gift card',
    branches: [
      {
        guard: 'the customer gave a gift card code',
        steps: [message('g1', 'call', 'order-service', 'gift-card-service', 'Hold(code, up to total)', { relationship: 'r-order-giftcard' }), message('g2', 'return', 'gift-card-service', 'order-service', 'Hold of €30, €0 left on the card')],
      },
    ],
  }
  steps.splice(steps.findIndex((s) => s.id === 'c9'), 0, hold)
  ;(steps.find((s) => s.id === 'c9') as Message).label = 'Authorize(total − gift card, method)'
  const outcome = steps.find((s) => s.id === 'c-alt') as Fragment
  const [paid, declined] = outcome.branches
  paid.steps.splice(paid.steps.findIndex((s) => s.id === 'c-critical') + 1, 0, message('g3', 'call', 'order-service', 'gift-card-service', 'Redeem(hold)', { relationship: 'r-order-giftcard' }))
  declined.steps.splice(declined.steps.findIndex((s) => s.id === 'c21') + 1, 0, message('g4', 'call', 'order-service', 'gift-card-service', 'Release(hold)', { relationship: 'r-order-giftcard' }))
}

const states = ['gc-start', 'gc-active', 'gc-held', 'gc-used', 'gc-expired', 'gc-cancelled']
const transitions = ['gc-t-issue', 'gc-t-hold', 'gc-t-release', 'gc-t-redeem-left', 'gc-t-redeem-all', 'gc-t-expire', 'gc-t-cancel']

const design: NonNullable<Doc['walkthroughs']>[number] = {
  id: 'gift-cards',
  kind: 'design',
  title: 'Pay with a gift card',
  summary: 'A new gift card service holds a balance at checkout, and the card pays the rest. Nothing is built yet: this is the design to approve.',
  source: { kind: 'Request', base: '3f9a2c1e8b7d', author: 'Design agent' },
  story: {
    text: 'Store operators want to sell gift cards, and customers want to spend them at checkout. Today Kestrel takes only cards, through Paystream.\n\nThis design adds a **gift card service** with its own ledger. Checkout *holds* an amount on the gift card before it asks Paystream for the rest. When the order is paid, the hold is redeemed. When the card is declined, the hold is released, so the customer never loses balance.',
    before: 'Checkout → Paystream charges the whole total.',
    after: 'Checkout → a hold on the gift card → Paystream charges the rest.',
  },
  overview: 'gift-card-map',
  verdict: {
    risk: 'look',
    facts: [
      { label: 'New parts', value: 'Gift card service and its database.' },
      { label: 'Changed parts', value: 'Order service (checkout), storefront and back office.' },
      { label: 'Data', value: 'Two new tables. One new column, orders.gift_card_cents, default 0.' },
      { label: 'Other systems', value: 'None new. Paystream is called the same way, for a smaller amount.' },
      { label: 'To decide', value: '3 questions.' },
    ],
    findings: [
      { text: 'Redeem happens after the order is marked paid, in another service. If it fails, the hold must not expire.', severity: 'risk', scene: 'checkout' },
      { text: 'Gift card balances are money the business owes: finance must be able to read the ledger.', severity: 'note', scene: 'data' },
    ],
  },
  marks: [
    { ref: 'entity:gift-card-service', state: 'new' },
    { ref: 'entity:gift-card-db', state: 'new' },
    { ref: 'relationship:r-order-giftcard', state: 'new' },
    { ref: 'relationship:r-gateway-giftcard', state: 'new' },
    { ref: 'relationship:r-giftcard-db', state: 'new' },
    { ref: 'relationship:r-giftcard-eventbus', state: 'new' },
    { ref: 'entity:order-service', state: 'changed', note: 'Holds, redeems and releases at checkout.' },
    { ref: 'entity:storefront', state: 'changed', note: 'A gift card field at checkout.' },
    { ref: 'entity:back-office', state: 'changed', note: 'Issue and cancel gift cards.' },
    { ref: 'fragment:checkout:c-gift', state: 'new' },
    ...['g1', 'g2', 'g3', 'g4'].map((id) => ({ ref: `message:checkout:${id}`, state: 'new' as const })),
    { ref: 'message:checkout:c9', state: 'changed', note: 'Asks only for what the gift card does not pay.' },
    { ref: 'dataType:gift-cards', state: 'new' },
    { ref: 'dataType:gift-card-holds', state: 'new' },
    { ref: 'dataType:orders#gift_card_cents', state: 'new' },
    ...states.map((id) => ({ ref: `state:gift-card-lifecycle:${id}`, state: 'new' as const })),
    ...transitions.map((id) => ({ ref: `transition:gift-card-lifecycle:${id}`, state: 'new' as const })),
  ],
  options: [
    { title: 'Gift cards inside the payment service', text: 'No new service. But the payment service is in PCI scope, so every change to gift cards would need that review too.' },
    { title: 'A gift card provider', text: 'The least code. But a second provider at checkout, a second webhook flow, and a fee on each card. Still an option if few people buy gift cards.' },
  ],
  scenes: [
    {
      id: 'where',
      title: 'Where gift cards fit',
      text: 'One new service owns gift cards. The order service calls it at checkout; the back office calls it, through the gateway, to issue cards. The payment service does not change: it still charges a card, only for a smaller amount.\n\nWe recommend a service of its own, not a part of the payment service: see the options.',
      view: 'gift-card-map',
      focus: ['entity:gift-card-service', 'entity:gift-card-db', 'entity:order-service', 'entity:payment-service', 'entity:back-office', 'relationship:r-order-giftcard', 'relationship:r-gateway-giftcard', 'relationship:r-giftcard-db', 'relationship:r-order-payment'],
      callouts: [
        { target: 'entity:gift-card-service', text: 'New. Owns the ledger: a balance moves only through holds.' },
        { target: 'relationship:r-order-giftcard', text: 'Hold, redeem, release: three calls, each safe to repeat for one order.' },
        { target: 'entity:payment-service', text: 'Unchanged. It never sees the gift card.' },
      ],
    },
    {
      id: 'checkout',
      title: 'Checkout holds first, then charges the rest',
      text: 'Before Paystream is asked, the order service holds up to the order total on the gift card. Paystream then charges what is left. When the gift card covers everything, Paystream is not called at all.\n\nWe recommend one gift card per order to start: it keeps a refund to one card.',
      risk: 'look',
      view: 'checkout-sequence',
      focus: ['message:checkout:g1', 'message:checkout:g2', 'message:checkout:c9', 'message:checkout:g3', 'message:checkout:g4'],
      callouts: [
        { target: 'message:checkout:g1', text: 'Hold before the card, so the balance cannot be spent twice.' },
        { target: 'message:checkout:c9', text: 'The card pays only what the gift card does not.' },
        { target: 'message:checkout:g3', text: 'Redeem after the order is paid, retried from the outbox.' },
        { target: 'message:checkout:g4', text: 'Released on a decline: the customer keeps the balance.' },
      ],
      cases: [
        { when: 'The gift card covers the whole order', then: 'No call to Paystream; redeem and confirm' },
        { when: 'The card is declined', then: 'Release the hold; the retry window works as today' },
        { when: 'Nobody redeems or releases the hold', then: 'It expires after 45 minutes, longer than the retry window' },
      ],
      proof: [
        { text: 'Two checkouts cannot hold the same balance', missing: true },
        { text: 'A decline releases the hold', missing: true },
        { text: 'A failed redeem is retried and never spends twice', missing: true },
      ],
      question: 'Can a customer use more than one gift card on one order?',
    },
    {
      id: 'data',
      title: 'Two new tables, one new column',
      text: 'The gift card database keeps each card and each hold. The balance on `gift_cards` is the truth; a hold lowers what can be spent, not the balance. The order keeps how much a gift card paid, for refunds and receipts.',
      view: 'gift-card-data',
      focus: ['dataType:gift-cards', 'dataType:gift-card-holds', 'dataType:orders#gift_card_cents'],
      callouts: [
        { target: 'dataType:gift-card-holds', text: 'One row per order. Its status says held, redeemed or released.' },
        { target: 'dataType:orders#gift_card_cents', text: 'New column, default 0, so old orders stay valid.' },
      ],
      question: 'On a refund, does the money go back to the gift card, to the card, or does the customer choose?',
    },
    {
      id: 'lifecycle',
      title: 'A gift card from issue to use',
      text: 'An operator issues a card in the back office. It is active until it is used up, it expires, or an operator cancels it. A hold moves it to *Partly held* while a checkout is in progress.',
      view: 'gift-card-lifecycle',
      callouts: [
        { target: 'transition:gift-card-lifecycle:gc-t-release', text: 'A decline, or a hold that expires, gives the balance back.' },
        { target: 'state:gift-card-lifecycle:gc-expired', text: 'The balance stays in the ledger, for accounting.' },
      ],
      question: 'Do gift cards expire? Some countries forbid it, or ask for at least five years.',
    },
  ],
}

/**
 * Kestrel Commerce with a design: "Pay with a gift card". The model is
 * Kestrel after the design; the walkthrough marks what the design adds and
 * changes. It is a document of its own, so Kestrel's document stays true to
 * Kestrel as it is.
 */
export function giftCardsDesign(): Doc {
  const doc: Doc = JSON.parse(JSON.stringify(commerce))
  doc.project = { ...doc.project, id: 'kestrel-gift-cards', name: 'Kestrel Commerce: gift cards', description: 'A design for Kestrel Commerce: customers pay with a gift card.' }
  const m = doc.model as Model
  m.entities = [...(m.entities ?? []), ...entities]
  m.relationships = [...(m.relationships ?? []), ...relationships]
  m.dataTypes = [...(m.dataTypes ?? []), ...dataTypes]
  const orders = m.dataTypes!.find((t) => t.id === 'orders')!
  orders.fields!.splice(orders.fields!.findIndex((f) => f.name === 'total_cents') + 1, 0, field('gift_card_cents', 'integer', { description: 'Paid with a gift card. The card pays the rest.' }))
  m.dataRelations = [...(m.dataRelations ?? []), { id: 'rel-giftcard-holds', from: 'gift-cards', to: 'gift-card-holds', fromCardinality: 'exactly-one', toCardinality: 'zero-or-many', label: 'is held by', via: 'gift_card_id' }]
  withGiftCards(m.behaviors!.find((b) => b.id === 'checkout') as unknown as Interaction)
  m.behaviors!.push(lifecycle)
  // The history links to the change walkthroughs of Kestrel's own document.
  for (const b of m.behaviors!) if (b.kind === 'timeline') for (const item of b.items) for (const e of item.events ?? []) (delete e.walkthrough, delete e.scene)
  doc.views = [
    ...(doc.views ?? []),
    {
      id: 'gift-card-map',
      type: 'map',
      category: 'overview',
      title: 'Gift cards at checkout',
      description: 'The parts of Kestrel that a gift card touches.',
      entities: ['customer', 'storefront', 'back-office', 'store-operator', 'api-gateway', 'order-service', 'gift-card-service', 'gift-card-db', 'payment-service', 'paystream', 'event-bus'],
      relationships: ['r-customer-storefront', 'r-operator-backoffice', 'r-storefront-gateway', 'r-backoffice-gateway', 'r-gateway-order', 'r-gateway-giftcard', 'r-order-giftcard', 'r-order-payment', 'r-payment-paystream', 'r-giftcard-db', 'r-giftcard-eventbus'],
      passThrough: ['api-gateway'],
      layout: { direction: 'right' },
    },
    { id: 'gift-card-data', type: 'erd', category: 'data', title: 'Gift card data', description: 'The new tables, and the new column on orders.', dataTypes: ['orders', 'gift-cards', 'gift-card-holds'], groupByStore: true, fieldLimit: 8 },
    { id: 'gift-card-lifecycle', type: 'state', category: 'behavior', title: 'Gift card lifecycle', description: 'From issue to a used, expired or cancelled card.', stateMachine: 'gift-card-lifecycle' },
  ]
  doc.walkthroughs = [design]
  return doc
}

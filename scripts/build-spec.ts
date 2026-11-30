/**
 * Generates the language-neutral artifacts in spec/ from the reference
 * implementation:
 *
 *   spec/poney.schema.json                     JSON Schema (draft-07) of the document shape
 *   spec/examples/kestrel-commerce.poney  the sample project, with defaults filled in
 *   spec/examples/kestrel-gift-cards.poney  a design for it, as its own document
 *
 * Run with `npm run spec`. Commit the output; other languages read it.
 */
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { documentJsonSchema, PONEY_VERSION, parseDocument, toJSON } from '@hattoriai/poney-core'
import { commerce, giftCards } from '@hattoriai/poney-examples'
import { ownership } from '@hattoriai/poney-ext-ownership'

const out = (path: string) => fileURLToPath(new URL(`../spec/${path}`, import.meta.url))

const schema = documentJsonSchema()
const document = {
  ...schema,
  $id: `urn:poney:schema:${PONEY_VERSION}`,
  title: `Poney document ${PONEY_VERSION}`,
  description:
    'Shape of a Poney document. Shape only: identifier references, extension rules and the other checks in SPEC.md section 9 are not expressible in JSON Schema and must be applied by the reader.',
}
writeFileSync(out('poney.schema.json'), `${JSON.stringify(document, null, 2)}\n`)
writeFileSync(out('examples/kestrel-commerce.poney'), toJSON(parseDocument(commerce, { extensions: [ownership] })))
writeFileSync(out('examples/kestrel-gift-cards.poney'), toJSON(parseDocument(giftCards, { extensions: [ownership] })))
console.log('Wrote spec/poney.schema.json, spec/examples/kestrel-commerce.poney and spec/examples/kestrel-gift-cards.poney')

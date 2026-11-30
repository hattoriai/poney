import { z } from 'zod'
import { PoneyDocument } from './document'

/**
 * The JSON Schema (draft-07) of the authoring form: what a writer may give,
 * so members with a default are optional. Shape only: the checks in
 * SPEC.md section 9 are not in it.
 */
export function documentJsonSchema(): Record<string, unknown> {
  const { $schema, definitions, ...document } = z.toJSONSchema(PoneyDocument, { target: 'draft-7', io: 'input', reused: 'ref' }) as Record<string, unknown>
  // The document is at definitions.PoneyDocument, as in earlier versions; the
  // parts it uses more than once, and the recursive sequence steps, are next to it.
  return { $ref: '#/definitions/PoneyDocument', definitions: { PoneyDocument: document, ...(definitions as object) }, $schema }
}

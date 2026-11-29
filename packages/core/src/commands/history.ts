import type { PoneyDocument } from '../schema/document'
import { applyCommand, type Command } from './commands'

/** Who made an edit or wrote a message. An app with one person can leave it out. */
export interface Author {
  /** Stable for the same person. */
  id: string
  name: string
}

/** One edit in a history: the command, the document before it, and who made it, when known. */
export interface HistoryEntry {
  doc: PoneyDocument
  command: Command
  author?: Author
}

/**
 * Undo/redo over immutable documents. Because commands never mutate, the
 * previous document is the undo state; structural sharing keeps it cheap.
 */
export interface History {
  past: HistoryEntry[]
  present: PoneyDocument
  future: HistoryEntry[]
}

export const createHistory = (doc: PoneyDocument): History => ({ past: [], present: doc, future: [] })

export function execute(h: History, command: Command, author?: Author): History {
  const next = applyCommand(h.present, command)
  return { past: [...h.past, { doc: h.present, command, ...(author ? { author } : {}) }], present: next, future: [] }
}

export function undo(h: History): History {
  const last = h.past[h.past.length - 1]
  if (!last) return h
  return { past: h.past.slice(0, -1), present: last.doc, future: [{ ...last, doc: h.present }, ...h.future] }
}

export function redo(h: History): History {
  const [next, ...rest] = h.future
  if (!next) return h
  return { past: [...h.past, { ...next, doc: h.present }], present: next.doc, future: rest }
}

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface Point {
  x: number
  y: number
}

/**
 * A positioned scene: the output of a layout engine and the only input of a
 * renderer. Anchors map ref keys to rectangles so the canvas can frame any
 * element by its semantic identity.
 */
export interface SceneBase {
  width: number
  height: number
  anchors: Record<string, Rect>
  /** The view's legend and notes, under the diagram. */
  footer?: SceneFooter
}

/** What a view says under its diagram: what each colour means, then its notes. */
export interface SceneFooter extends Rect {
  /** Each key, with its index in the view's `legend`. */
  legend: { x: number; y: number; tone: string; label: string; index: number }[]
  /** Each note, wrapped: the baseline of each line, and the index of its note in the view's `notes`. */
  notes: { x: number; y: number; text: string; index: number }[]
}

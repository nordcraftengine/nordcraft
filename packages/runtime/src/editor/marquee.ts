import type { Component } from '@nordcraft/core'
import {
  DATA_ATTR_COMPONENT,
  DATA_ATTR_ID,
  DATA_ATTR_NODE_TYPE,
  DATA_NODE_TYPE_TEXT,
} from './const'
import { getNodeId, stripNodeIdRepeatIndices } from './dom'
import type { Point } from './types'

export interface MarqueeRect {
  left: number
  top: number
  width: number
  height: number
}

interface Rect {
  left: number
  top: number
  right: number
  bottom: number
}

const rectsIntersect = (a: Rect, b: Rect) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top

const rectEncloses = (outer: Rect, inner: Rect) =>
  outer.left <= inner.left &&
  outer.right >= inner.right &&
  outer.top <= inner.top &&
  outer.bottom >= inner.bottom

const isAncestorPath = (ancestor: string, descendant: string) =>
  descendant.length > ancestor.length && descendant.startsWith(`${ancestor}.`)

/**
 * Fallback for when a marquee drag finishes without enclosing any element.
 * Picks the topmost selectable element at the initial press point, since a
 * small drag can easily be intended as a click and selecting the element
 * where the mouse was originally pressed is a natural fallback.
 */
const findNodeAtPoint = (point: Point, component: Component): string | null => {
  if (typeof document.elementsFromPoint !== 'function') {
    return null
  }
  const elementsAtPoint = document.elementsFromPoint(point.x, point.y)
  const isSelectable = (el: Element) => {
    const id = stripNodeIdRepeatIndices(el.getAttribute(DATA_ATTR_ID))
    if (!id || el.hasAttribute(DATA_ATTR_COMPONENT)) {
      return false
    }
    const nodeId = getNodeId(component, id.split('.').slice(1))
    return Boolean(nodeId && component.nodes?.[nodeId])
  }
  const hit = elementsAtPoint.find((el, idx) => {
    if (!isSelectable(el)) {
      return false
    }
    if (el.getAttribute(DATA_ATTR_NODE_TYPE) === DATA_NODE_TYPE_TEXT) {
      const hasParent = elementsAtPoint
        .slice(idx + 1)
        .some((parent) => parent.contains(el) && isSelectable(parent))
      return !hasParent
    }
    return true
  })
  return stripNodeIdRepeatIndices(hit?.getAttribute(DATA_ATTR_ID) ?? null)
}

export function getNodesInMarqueeRect(options: {
  rect: MarqueeRect
  component: Component | null
  fallbackPoint?: Point
  intersect?: boolean
}): string[] {
  const { rect, component, fallbackPoint, intersect = false } = options
  if (!component || rect.width <= 0 || rect.height <= 0) {
    return []
  }

  const marquee: Rect = {
    left: rect.left,
    top: rect.top,
    right: rect.left + rect.width,
    bottom: rect.top + rect.height,
  }

  const candidates: Array<{
    id: string
    enclosesMarquee: boolean
    hasChildren: boolean
  }> = []
  const seen = new Set<string>()

  const elements = document.querySelectorAll(
    `[${DATA_ATTR_ID}]:not([${DATA_ATTR_COMPONENT}])`,
  )

  for (const el of elements) {
    const rawId = el.getAttribute(DATA_ATTR_ID)
    const strippedId = stripNodeIdRepeatIndices(rawId)
    if (!strippedId || strippedId === '0' || seen.has(strippedId)) {
      continue
    }

    // Skip text nodes that have a selectable parent element
    if (el.getAttribute(DATA_ATTR_NODE_TYPE) === DATA_NODE_TYPE_TEXT) {
      const parentEl = el.parentElement
      if (
        parentEl &&
        parentEl.hasAttribute(DATA_ATTR_ID) &&
        !parentEl.hasAttribute(DATA_ATTR_COMPONENT)
      ) {
        continue
      }
    }

    const nodeId = getNodeId(component, strippedId.split('.').slice(1))
    const astNode = nodeId ? component.nodes?.[nodeId] : undefined
    if (!nodeId || !astNode) {
      continue
    }

    const elRect = el.getBoundingClientRect()
    if (elRect.width <= 0 && elRect.height <= 0) {
      continue
    }

    const isMatch = intersect
      ? rectsIntersect(elRect, marquee)
      : rectEncloses(marquee, elRect)
    if (!isMatch) {
      continue
    }

    const hasSelectableChildren =
      'children' in astNode &&
      Array.isArray(astNode.children) &&
      astNode.children.some(
        (childKey) => component.nodes?.[childKey]?.type !== 'text',
      )

    seen.add(strippedId)
    candidates.push({
      id: strippedId,
      enclosesMarquee: rectEncloses(elRect, marquee),
      hasChildren: hasSelectableChildren,
    })
  }

  const matched = (
    intersect
      ? candidates.filter((c) => !c.enclosesMarquee || !c.hasChildren)
      : candidates
  ).map((c) => c.id)

  if (matched.length === 0) {
    if (!fallbackPoint) {
      return []
    }
    const hitId = findNodeAtPoint(fallbackPoint, component)
    return hitId ? [hitId] : []
  }

  // Keep outermost only (prune any node whose ancestor is also selected)
  return matched.filter(
    (id) => !matched.some((other) => other !== id && isAncestorPath(other, id)),
  )
}

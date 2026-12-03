import type { Component } from '@nordcraft/core'
import { rectHasPoint } from '../../utils/rectHasPoint'
import { getDOMNodeFromNodeId } from '../dom'
import {
  DRAG_INSERT_CLASSNAME,
  applyDropParentStyles,
  cancelHoverInsert,
  centerGhostOnCursor,
  dragInsertEnded,
  dragInsertMove,
  dragInsertStarted,
  dropStylePropsOf,
  getPrimaryChildElements,
  isPrimaryNodeElement,
  measureReorderPermutations,
  nodeIndexFromId,
  postHighlightMessage,
} from '../helpers'
import { postMessageToEditor } from '../postMessageToEditor'
import type { DragInsertState } from '../types'
import {
  DRAG_REORDER_CLASSNAME,
  cancelReorderFlip,
  dragReorder,
} from './dragReorder'
import { setDropHighlight, setHighlightBlink } from './dropHighlight'

export const HOVER_STILL_MS = 1000
export const HOVER_BLINK_MS = 600
export const HOVER_BLINK_TICK_MS = 150

export const handleDragStarted = (
  messageData: { x: number; y: number },
  selectedNodeIdOrIds: string | readonly string[] | null,
  altKey: boolean,
): DragInsertState | null => {
  const ids = Array.isArray(selectedNodeIdOrIds)
    ? selectedNodeIdOrIds.filter((id) => id && id !== '0')
    : selectedNodeIdOrIds && selectedNodeIdOrIds !== '0'
      ? [selectedNodeIdOrIds]
      : []

  if (ids.length === 0) {
    return null
  }

  const primaryNodeId = ids[ids.length - 1]
  const draggedElement = getDOMNodeFromNodeId(primaryNodeId)
  if (
    !(draggedElement instanceof HTMLElement) ||
    !draggedElement.parentElement
  ) {
    return null
  }

  const isMultiDrag = ids.length > 1
  const multiDragElements = isMultiDrag
    ? ids
        .map((id) => getDOMNodeFromNodeId(id))
        .filter((el): el is HTMLElement => el instanceof HTMLElement)
    : undefined

  const repeatedNodes = Array.from(
    draggedElement.parentElement.children,
  ).filter(
    (node) =>
      node instanceof HTMLElement &&
      node.getAttribute('data-id')?.startsWith(primaryNodeId + '('),
  ) as HTMLElement[]

  const dragState = dragInsertStarted({
    action: 'drag',
    element: draggedElement,
    lastCursorPosition: { x: messageData.x, y: messageData.y },
    repeatedNodes,
    asCopy: altKey,
  })

  if (isMultiDrag && multiDragElements && multiDragElements.length > 1) {
    dragState.mode = 'insert'
    dragState.multiDragNodeIds = [...ids]
    dragState.multiDragElements = multiDragElements
    for (const el of multiDragElements) {
      if (el !== draggedElement) {
        if (altKey) {
          el.style.setProperty('opacity', '0.5')
        } else {
          el.style.setProperty('display', 'none')
        }
      }
    }
  }

  if (altKey) {
    const nextRect = dragState.element.getBoundingClientRect()
    dragState.offset.x += nextRect.left - dragState.initialRect.left
    dragState.offset.y += nextRect.top - dragState.initialRect.top
  }

  return dragState
}

export const handleDragMouseMove = (
  messageData: { x: number; y: number },
  dragState: DragInsertState,
  metaKey: boolean,
) => {
  const { x, y } = messageData
  dragState.lastCursorPosition = { x, y }
  dragState.metaKey = metaKey

  const isMultiDrag =
    Boolean(dragState.multiDragElements) &&
    (dragState.multiDragElements?.length ?? 0) > 1

  const containerRect = dragState.initialContainer.getBoundingClientRect()
  const tolerance = dragState.trueOrigin ? 16 : 0
  const draggingInsideContainer = rectHasPoint(
    containerRect,
    { x, y },
    tolerance,
  )
  const rect = dragState.element.getBoundingClientRect()
  if (!rectHasPoint(rect, { x, y })) {
    dragState.offset.x -= (x - (rect.left + rect.width / 2)) * 0.1
    dragState.offset.y -= (y - (rect.top + rect.height / 2)) * 0.1
  }
  // Multi-node drag always uses insert mode (never reorder) and excludes all selected elements and their subtrees.
  if (isMultiDrag) {
    dragInsertMove('drag', dragState, dragState.multiDragElements!)
  } else if (draggingInsideContainer && !metaKey && !dragState.isSoleChildDrag) {
    // Back to reordering: any hovered insert target is gone.
    cancelHoverInsert(dragState)
    void dragReorder(dragState)
  } else {
    // Insert targets exclude the current home container (reorder handles
    // placement inside it). The true origin stays eligible so a hover-rehomed
    // drag can always drop back to where it started.
    const exclude =
      metaKey || dragState.isSoleChildDrag || Boolean(dragState.copy)
        ? [dragState.element]
        : [dragState.element, dragState.initialContainer]
    dragInsertMove('drag', dragState, exclude)
  }
  dragState.element.style.setProperty(
    'translate',
    `${x - dragState.offset.x}px ${y - dragState.offset.y}px`,
  )
}

export const handleDragAltToggle = async (
  asCopy: boolean,
  dragState: DragInsertState,
): Promise<DragInsertState | null> => {
  if (dragState.destroying) {
    return null
  }
  cancelHoverInsert(dragState)
  cancelReorderFlip(dragState)

  const originContainer =
    dragState.trueOrigin?.container ?? dragState.initialContainer
  const originNextSibling = dragState.trueOrigin
    ? dragState.trueOrigin.nextSibling
    : dragState.initialNextSibling

  if (asCopy) {
    if (!dragState.copy) {
      const copy = dragState.element.cloneNode(true) as HTMLElement
      copy.style.setProperty('opacity', '0.5')
      copy.classList.remove(DRAG_REORDER_CLASSNAME)
      copy.classList.remove(DRAG_INSERT_CLASSNAME)
      copy.style.removeProperty('translate')
      for (const prop of [
        '--drag-mode--move-left',
        '--drag-mode--move-top',
        '--drag-mode--move-width',
        '--drag-mode--move-opacity',
      ]) {
        copy.style.removeProperty(prop)
      }
      originContainer.insertBefore(copy, originNextSibling)
      dragState.copy = copy

      const homeChildren = Array.from(
        dragState.initialContainer.children,
      ).filter((child) => child.hasAttribute('data-node-id'))
      const elementHome =
        dragState.element.parentElement === dragState.initialContainer
      dragState.isSoleChildDrag =
        homeChildren.length + (elementHome ? 0 : 1) === 1
    }
  } else {
    if (dragState.copy) {
      dragState.copy.remove()
      dragState.copy = undefined

      const homeChildren = Array.from(
        dragState.initialContainer.children,
      ).filter((child) => child.hasAttribute('data-node-id'))
      const elementHome =
        dragState.element.parentElement === dragState.initialContainer
      dragState.isSoleChildDrag =
        homeChildren.length + (elementHome ? 0 : 1) === 1
    }
  }

  if (dragState.multiDragElements) {
    for (const el of dragState.multiDragElements) {
      if (el !== dragState.element) {
        if (asCopy) {
          el.style.removeProperty('display')
          el.style.setProperty('opacity', '0.5')
        } else {
          el.style.removeProperty('opacity')
          el.style.setProperty('display', 'none')
        }
      }
    }
  }

  centerGhostOnCursor(dragState)

  // Recalculate reorder permutations for current container
  dragState.reorderPermutations = measureReorderPermutations(
    dragState.initialContainer,
    dragState.element,
    dragState.repeatedNodes,
  )

  // Invalidate and recalculate drop areas to account for layout shifts and eligibility
  dragState.insertAreas = undefined
  const exclude =
    dragState.multiDragElements && dragState.multiDragElements.length > 1
      ? dragState.multiDragElements
      : dragState.metaKey ||
          dragState.isSoleChildDrag ||
          Boolean(dragState.copy)
        ? [dragState.element]
        : [dragState.element, dragState.initialContainer]

  if (dragState.mode === 'insert') {
    dragInsertMove('drag', dragState, exclude)
  } else if (dragState.mode === 'reorder') {
    void dragReorder(dragState)
  }

  schedulePostLayoutRefresh(dragState)

  return dragState
}

function schedulePostLayoutRefresh(dragState: DragInsertState): void {
  if (typeof requestAnimationFrame !== 'function') {
    return
  }
  requestAnimationFrame(() => {
    if (dragState.destroying || dragState.mode !== 'insert') {
      return
    }
    // Settle glides started after the toggle before measuring.
    cancelReorderFlip(dragState)
    dragState.insertAreas = undefined
    const exclude =
      dragState.metaKey || dragState.isSoleChildDrag || Boolean(dragState.copy)
        ? [dragState.element]
        : [dragState.element, dragState.initialContainer]
    dragInsertMove(dragState.action, dragState, exclude)
  })
}

async function restartDrag(
  dragState: DragInsertState,
  init: {
    action: 'drag' | 'insert'
    asCopy: boolean
    initialContainer: HTMLElement
    initialNextSibling: Element | null
    carryAreas: boolean
    trueOrigin?: DragInsertState['trueOrigin']
  },
): Promise<DragInsertState | null> {
  const wasInsert = dragState.mode === 'insert'
  const carriedAreas =
    wasInsert && init.carryAreas ? dragState.insertAreas : undefined
  const carriedSelection =
    wasInsert && init.carryAreas ? dragState.selectedInsertAreaIndex : undefined
  const trueOrigin = init.trueOrigin ?? dragState.trueOrigin
  await dragInsertEnded(dragState, true, { instant: true })
  const newState = dragInsertStarted({
    action: init.action,
    element: dragState.element,
    lastCursorPosition: dragState.lastCursorPosition,
    repeatedNodes: dragState.repeatedNodes,
    asCopy: init.asCopy,
    initialContainer: init.initialContainer,
    initialNextSibling: init.initialNextSibling,
    trueOrigin,
  })

  newState.trueOrigin = trueOrigin
  centerGhostOnCursor(newState)
  if (carriedAreas) {
    newState.insertAreas = carriedAreas
    newState.selectedInsertAreaIndex = carriedSelection
    dragInsertMove('drag', newState, [
      newState.element,
      newState.initialContainer,
    ])
  }

  return newState
}

function parentHasElements(parent: Element): boolean {
  return Array.from(parent.children).some(isPrimaryNodeElement)
}

export function trackHoverTarget(
  dragState: DragInsertState,
  onReplace: (next: DragInsertState | null) => void,
  options?: {
    stillMs?: number
    blinkMs?: number
    metaKey?: boolean
  },
): void {
  const isMeta = options?.metaKey ?? dragState.metaKey ?? false
  if (dragState.destroying || isMeta) {
    cancelHoverInsert(dragState)
    return
  }
  const key =
    dragState.mode === 'insert' ? dragState.selectedInsertAreaIndex : undefined
  const selected = key !== undefined ? dragState.insertAreas?.[key] : undefined
  const trackedKey =
    selected &&
    !selected.slotPlaceholder &&
    !selected.bounds &&
    parentHasElements(selected.parent)
      ? key
      : undefined
  const existing = dragState.hover
  if (existing && trackedKey !== undefined && existing.key !== trackedKey) {
    const prev = dragState.insertAreas?.[existing.key]
    if (
      prev &&
      !prev.bounds &&
      prev.layout === selected?.layout &&
      Math.abs(
        (prev.layout === 'block' ? prev.center.y : prev.center.x) -
          (selected.layout === 'block' ? selected.center.y : selected.center.x),
      ) <= 8
    ) {
      existing.key = trackedKey
      return
    }
  }
  if (trackedKey === undefined || trackedKey !== dragState.hover?.key) {
    cancelHoverInsert(dragState)
    if (trackedKey === undefined) {
      return
    }
    const hover: NonNullable<DragInsertState['hover']> = (dragState.hover = {
      key: trackedKey,
      blinking: false,
    })
    const isAborted = () =>
      dragState.destroying ||
      dragState.hover !== hover ||
      (dragState.metaKey ?? false)
    const stillMs = options?.stillMs ?? HOVER_STILL_MS
    const blinkMs = options?.blinkMs ?? HOVER_BLINK_MS

    hover.timeout = setTimeout(() => {
      if (isAborted()) {
        cancelHoverInsert(dragState)
        return
      }
      hover.blinking = true
      setHighlightBlink(true, false)
      let hidden = false
      hover.interval = setInterval(() => {
        if (isAborted()) {
          cancelHoverInsert(dragState)
          return
        }
        hidden = !hidden
        setHighlightBlink(true, hidden)
      }, HOVER_BLINK_TICK_MS)
      hover.timeout = setTimeout(() => {
        if (isAborted() || dragState.selectedInsertAreaIndex !== hover.key) {
          cancelHoverInsert(dragState)
          return
        }
        void hoverInsert(dragState, onReplace).catch(() => {})
      }, blinkMs)
    }, stillMs)
  }
}

async function hoverInsert(
  dragState: DragInsertState,
  onReplace: (next: DragInsertState | null) => void,
): Promise<void> {
  const selected =
    dragState.insertAreas?.[dragState.selectedInsertAreaIndex ?? -1]
  if (!selected || dragState.destroying) {
    return
  }
  cancelHoverInsert(dragState)
  const targetSiblings = getPrimaryChildElements(selected.parent)
  const nextSibling = targetSiblings[selected.indexAll] ?? null
  const trueOrigin = dragState.trueOrigin ?? {
    container: dragState.initialContainer,
    nextSibling: dragState.initialNextSibling,
  }
  const next = await restartDrag(dragState, {
    action: dragState.action,
    asCopy: Boolean(dragState.copy),
    initialContainer: selected.parent as HTMLElement,
    initialNextSibling: nextSibling,
    carryAreas: false,
    trueOrigin,
  })
  if (!next) {
    return
  }
  const newHome = selected.parent as HTMLElement
  applyDropParentStyles(newHome, selected)
  newHome.insertBefore(next.element, nextSibling)
  centerGhostOnCursor(next)
  next.reorderPermutations = measureReorderPermutations(
    newHome,
    next.element,
    next.repeatedNodes,
  )
  next.initialRect = next.element.getBoundingClientRect()
  setDropHighlight(
    next.element,
    newHome,
    next.elementType === 'component' ? 'D946EF' : '2563EB',
  )
  postHighlightMessage(newHome)
  next.hoverPlacement = {
    parent: selected.parent,
    index: selected.index,
    slot: selected.slot,
    styleProps: dropStylePropsOf(selected),
  }
  onReplace(next)
}

export const handleDragEnded = async (
  messageData: { canceled?: boolean },
  dragState: DragInsertState,
  component: Component | null,
): Promise<DragInsertState | null> => {
  switch (dragState.mode) {
    case 'reorder': {
      const parentDataId = dragState.initialContainer.getAttribute('data-id')
      const parentNodeId =
        dragState.initialContainer.getAttribute('data-node-id')
      if (!parentDataId || !parentNodeId) {
        return dragState
      }

      const targetSiblings = getPrimaryChildElements(dragState.initialContainer)
      const myIndex = targetSiblings.indexOf(dragState.element)
      const nextValidSibling =
        myIndex !== -1
          ? targetSiblings[myIndex + 1]
          : dragState.element.nextElementSibling
      const nextSiblingId = nodeIndexFromId(
        nextValidSibling?.getAttribute('data-id'),
      )

      let resolvedIndex: number | undefined = !Number.isNaN(nextSiblingId)
        ? nextSiblingId
        : undefined
      if (resolvedIndex === undefined && myIndex > 0) {
        const prevId = nodeIndexFromId(
          targetSiblings[myIndex - 1]?.getAttribute('data-id'),
        )
        if (!Number.isNaN(prevId)) {
          resolvedIndex = prevId + 1
        }
      }
      resolvedIndex ??=
        component?.nodes?.[parentNodeId]?.children?.length ??
        (myIndex !== -1 ? myIndex : undefined)

      const nextSibling = dragState.element.nextElementSibling
      const origin = dragState.trueOrigin
      const parentChanged = origin
        ? dragState.initialContainer !== origin.container
        : false
      const anchorNextSibling = origin
        ? origin.nextSibling
        : dragState.initialNextSibling
      if (
        !messageData.canceled &&
        (parentChanged || nextSibling !== anchorNextSibling || dragState.copy)
      ) {
        await dragInsertEnded(dragState, false)
        postMessageToEditor({
          type: 'nodeMoved',
          copy: Boolean(dragState.copy),
          parent: parentDataId,
          index: resolvedIndex,
          slot: dragState.hoverPlacement?.slot,
          ...dragState.hoverPlacement?.styleProps,
        })
        return null
      } else {
        await dragInsertEnded(dragState, true)
        return null
      }
    }
    case 'insert': {
      if (dragState.multiDragElements) {
        for (const el of dragState.multiDragElements) {
          if (el !== dragState.element) {
            el.style.removeProperty('display')
            el.style.removeProperty('opacity')
          }
        }
      }
      const selectedPermutation =
        dragState.insertAreas?.[dragState.selectedInsertAreaIndex ?? -1]
      const styleProps = dropStylePropsOf(selectedPermutation)
      if (selectedPermutation && !messageData.canceled) {
        await dragInsertEnded(dragState, false)
        postMessageToEditor({
          type: 'nodeMoved',
          copy: Boolean(dragState.copy),
          ...(dragState.multiDragNodeIds
            ? { nodeIds: dragState.multiDragNodeIds }
            : {}),
          parent: selectedPermutation.parent.getAttribute('data-id'),
          index: selectedPermutation.index,
          slot: selectedPermutation.slot,
          ...styleProps,
        })
        return null
      } else {
        await dragInsertEnded(dragState, true)
        return null
      }
    }
  }
}

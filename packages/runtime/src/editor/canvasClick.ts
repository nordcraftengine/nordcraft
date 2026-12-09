import type { Component } from '@nordcraft/core'
import {
  DATA_ATTR_COMPONENT,
  DATA_ATTR_ID,
  DATA_ATTR_NODE_TYPE,
  DATA_NODE_TYPE_TEXT,
} from './const'
import {
  getDOMNodeFromNodeId,
  getNodeId,
  getRepeatNodeIndex,
  lookupNodeAndAncestors,
  stripNodeIdRepeatIndices,
} from './dom'
import { postMessageToEditor } from './postMessageToEditor'
import { getSingleSelectedNodeId } from './selection'
import type { EditorMode } from './types'

export const getElementsFromPoint = (x: number, y: number): Element[] => {
  const style = document.createElement('style')
  style.textContent = `[${DATA_ATTR_ID}] { pointer-events: auto !important; }`
  document.head.appendChild(style)
  try {
    return document.elementsFromPoint(x, y)
  } finally {
    style.remove()
  }
}

export const handleCanvasPointerEvent = (options: {
  event: {
    x: number
    y: number
    type: string
    metaKey?: boolean
    shiftKey?: boolean
  }
  mode: EditorMode
  component: Component | null
  selectedNodeId?: string | null
  selectedNodeIds?: readonly string[]
  highlightedNodeId: string | null
  exactHighlightedNodeId?: string | null
  metaKey: boolean
  shiftKey?: boolean
  onHighlight?: (highlightedNodeId: string | null) => void
}) => {
  const {
    event,
    mode,
    component,
    selectedNodeId,
    selectedNodeIds,
    highlightedNodeId,
    exactHighlightedNodeId,
    metaKey,
    shiftKey = false,
  } = options

  if (mode === 'test' || !component) {
    return
  }

  const resolvedSelectedNodeIds =
    selectedNodeIds ?? (selectedNodeId ? [selectedNodeId] : [])
  const singleSelectedNodeId = getSingleSelectedNodeId(resolvedSelectedNodeIds)

  const { x, y, type } = event
  const isMeta = Boolean(event.metaKey ?? metaKey)
  const isShift = Boolean(event.shiftKey ?? shiftKey)
  const elementsAtPoint = getElementsFromPoint(x, y)
  const isSelectable = (elem: Element): boolean => {
    const id = elem.getAttribute(DATA_ATTR_ID)
    if (
      typeof id !== 'string' ||
      component === null ||
      elem.getAttribute(DATA_ATTR_COMPONENT)
    ) {
      return false
    }
    const nodeId = getNodeId(component, id.split('.').slice(1))
    const node = nodeId ? component?.nodes?.[nodeId] : undefined
    return Boolean(node)
  }

  const element = elementsAtPoint.find((elem) => {
    if (!isSelectable(elem)) {
      return false
    }
    if (elem.getAttribute(DATA_ATTR_NODE_TYPE) === DATA_NODE_TYPE_TEXT) {
      if ((isMeta && !isShift) || type === 'dblclick') {
        return true
      }
      const elemIndex = elementsAtPoint.indexOf(elem)
      const hasParent = elementsAtPoint
        .slice(elemIndex + 1)
        .some((parent) => parent.contains(elem) && isSelectable(parent))
      return !hasParent
    }
    return true
  })

  const id = element?.getAttribute(DATA_ATTR_ID) ?? null
  const nodeLookup = lookupNodeAndAncestors(component, id)
  const repeatNodeIndex = getRepeatNodeIndex(id, nodeLookup?.node ?? element)
  const elementIsSameAsSingleSelected =
    Boolean(singleSelectedNodeId) &&
    Boolean(id) &&
    (id === singleSelectedNodeId ||
      stripNodeIdRepeatIndices(id) ===
        stripNodeIdRepeatIndices(singleSelectedNodeId))
  if (
    elementIsSameAsSingleSelected &&
    !isShift &&
    element?.getAttribute(DATA_ATTR_NODE_TYPE) === DATA_NODE_TYPE_TEXT
  ) {
    if (type === 'mousemove' && highlightedNodeId !== null) {
      postMessageToEditor({
        type: 'highlight',
        highlightedNodeId: null,
        exactHighlightedNodeId: null,
        repeatNodeIndex: null,
      })
      options.onHighlight?.(null)
    }
    return
  }

  if (type === 'click') {
    if (isShift) {
      if (id) {
        postMessageToEditor({
          type: 'selection',
          selectedNodeId: stripNodeIdRepeatIndices(id),
          repeatNodeIndex,
          mode: 'toggle',
        })
      }
    } else if (isMeta) {
      // Figure out if the clicked element is a text element
      // or if one of its descendants is a text element
      if (nodeLookup?.node.type === 'text') {
        postMessageToEditor({
          type: 'selection',
          selectedNodeId: stripNodeIdRepeatIndices(id),
          repeatNodeIndex,
          mode: 'replace',
        })
      } else {
        const firstTextChild =
          nodeLookup?.node.type === 'element'
            ? nodeLookup.node.children?.find(
                (c) => component?.nodes?.[c]?.type === 'text',
              )
            : undefined
        if (firstTextChild) {
          postMessageToEditor({
            type: 'selection',
            selectedNodeId: stripNodeIdRepeatIndices(`${id}.0`),
            repeatNodeIndex,
            mode: 'replace',
          })
        }
      }
    } else {
      postMessageToEditor({
        type: 'selection',
        selectedNodeId: stripNodeIdRepeatIndices(id),
        repeatNodeIndex,
        mode: 'replace',
      })
    }
  } else if (
    type === 'mousemove' &&
    id !== (exactHighlightedNodeId ?? highlightedNodeId)
  ) {
    // Do not send highlight if cursor is inside current selectedElement and current selected element is a text type
    const selectedNode = getDOMNodeFromNodeId(singleSelectedNodeId)
    const selectedNodeIsText =
      selectedNode?.getAttribute(DATA_ATTR_NODE_TYPE) === DATA_NODE_TYPE_TEXT
    const cursorInsideSelectedElement =
      selectedNode instanceof HTMLElement &&
      selectedNode.contains(elementsAtPoint[0] ?? null)
    if (selectedNodeIsText && cursorInsideSelectedElement) {
      if (highlightedNodeId !== null) {
        postMessageToEditor({
          type: 'highlight',
          highlightedNodeId: null,
          exactHighlightedNodeId: null,
          repeatNodeIndex: null,
        })
        options.onHighlight?.(null)
      }
      return
    }

    postMessageToEditor({
      type: 'highlight',
      highlightedNodeId: stripNodeIdRepeatIndices(id),
      exactHighlightedNodeId: id,
      repeatNodeIndex,
    })
    options.onHighlight?.(id)
  } else if (
    type === 'dblclick' &&
    id &&
    // We only allow dblclick --> navigation if we're not in test mode
    mode === 'design'
  ) {
    // Figure out if the clicked element is a component
    if (nodeLookup?.node.type === 'component' && nodeLookup.node.name) {
      postMessageToEditor({
        type: 'navigate',
        name: nodeLookup.node.name,
      })
    }
    // Double click on text node should select the text node for editing
    else if (nodeLookup?.node.type === 'text') {
      postMessageToEditor({
        type: 'selection',
        selectedNodeId: stripNodeIdRepeatIndices(id),
        repeatNodeIndex,
        mode: 'replace',
      })
    }
  }
}

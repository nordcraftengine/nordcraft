import type { Component } from '@nordcraft/core'
import { afterEach, beforeEach, describe, expect, it, test } from 'bun:test'
import { signal } from '../signal/signal'
import { handleCanvasPointerEvent } from './canvasClick'
import { DATA_ATTR_SELECTED } from './const'
import {
  getCurrentComponent,
  getRepeatNodeIndex,
  markHighlightedTextNode,
  NC_EDITOR_HIGHLIGHTED_CLASS,
  stripNodeIdRepeatIndices,
  updateConditionalElements,
} from './dom'
import type { EditorPostMessageType } from './types'

describe('markHighlightedTextNode', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <div id="App">
        <span data-id="0.1" data-node-type="text">Hello Text</span>
        <div data-id="0.2">Div Element</div>
        <button data-id="0.3">Button Element</button>
        <span data-id="0.4" data-node-type="text">Another Text</span>
      </div>
    `
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  test('gives the span class nc-editor-highlighted when a text node is highlighted and not selected', () => {
    markHighlightedTextNode({
      highlightedNodeId: '0.1',
      selectedNodeId: null,
    })

    const textSpan = document.querySelector('[data-id="0.1"]')
    expect(textSpan?.classList.contains(NC_EDITOR_HIGHLIGHTED_CLASS)).toBe(true)
  })

  test('does not give class nc-editor-highlighted when the text node is selected', () => {
    markHighlightedTextNode({
      highlightedNodeId: '0.1',
      selectedNodeId: '0.1',
    })

    const textSpan = document.querySelector('[data-id="0.1"]')
    expect(textSpan?.classList.contains(NC_EDITOR_HIGHLIGHTED_CLASS)).toBe(
      false,
    )
  })

  test('does not give class nc-editor-highlighted when the text node has data-selected="true"', () => {
    const textSpan = document.querySelector('[data-id="0.1"]')
    textSpan?.setAttribute(DATA_ATTR_SELECTED, 'true')

    markHighlightedTextNode({
      highlightedNodeId: '0.1',
      selectedNodeId: null,
    })

    expect(textSpan?.classList.contains(NC_EDITOR_HIGHLIGHTED_CLASS)).toBe(
      false,
    )
  })

  test('does not give class nc-editor-highlighted to non-text element types (div, button)', () => {
    markHighlightedTextNode({
      highlightedNodeId: '0.2',
      selectedNodeId: null,
    })

    const divElem = document.querySelector('[data-id="0.2"]')
    expect(divElem?.classList.contains(NC_EDITOR_HIGHLIGHTED_CLASS)).toBe(false)

    markHighlightedTextNode({
      highlightedNodeId: '0.3',
      selectedNodeId: null,
    })

    const buttonElem = document.querySelector('[data-id="0.3"]')
    expect(buttonElem?.classList.contains(NC_EDITOR_HIGHLIGHTED_CLASS)).toBe(
      false,
    )
  })

  test('removes nc-editor-highlighted from previous text node when a new node is highlighted', () => {
    markHighlightedTextNode({
      highlightedNodeId: '0.1',
      selectedNodeId: null,
    })

    const textSpan1 = document.querySelector('[data-id="0.1"]')
    expect(textSpan1?.classList.contains(NC_EDITOR_HIGHLIGHTED_CLASS)).toBe(
      true,
    )

    markHighlightedTextNode({
      highlightedNodeId: '0.4',
      selectedNodeId: null,
    })

    const textSpan2 = document.querySelector('[data-id="0.4"]')
    expect(textSpan1?.classList.contains(NC_EDITOR_HIGHLIGHTED_CLASS)).toBe(
      false,
    )
    expect(textSpan2?.classList.contains(NC_EDITOR_HIGHLIGHTED_CLASS)).toBe(
      true,
    )
  })

  test('removes nc-editor-highlighted when highlightedNodeId is null', () => {
    markHighlightedTextNode({
      highlightedNodeId: '0.1',
      selectedNodeId: null,
    })

    const textSpan = document.querySelector('[data-id="0.1"]')
    expect(textSpan?.classList.contains(NC_EDITOR_HIGHLIGHTED_CLASS)).toBe(true)

    markHighlightedTextNode({
      highlightedNodeId: null,
      selectedNodeId: null,
    })

    expect(textSpan?.classList.contains(NC_EDITOR_HIGHLIGHTED_CLASS)).toBe(
      false,
    )
  })

  test('does not highlight text node when mode is test', () => {
    markHighlightedTextNode({
      highlightedNodeId: '0.1',
      selectedNodeId: null,
      mode: 'test',
    })

    const textSpan = document.querySelector('[data-id="0.1"]')
    expect(textSpan?.classList.contains(NC_EDITOR_HIGHLIGHTED_CLASS)).toBe(
      false,
    )
  })
})

describe('handleCanvasPointerEvent hover highlighting', () => {
  const mockComponent: Component = {
    name: 'test-comp',
    nodes: {
      root: {
        type: 'element',
        tag: 'div',
        children: ['text1', 'div1'],
      },
      text1: {
        type: 'text',
        value: { type: 'value', value: 'Hello' },
      },
      div1: {
        type: 'element',
        tag: 'div',
      },
    },
  }

  beforeEach(() => {
    document.body.innerHTML = `
      <div id="App">
        <span data-id="0.0" data-node-type="text">Hello</span>
        <div data-id="0.1">World</div>
      </div>
    `
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  test('highlights text node on hover when not selected', () => {
    const textSpan = document.querySelector('[data-id="0.0"]')!
    document.elementsFromPoint = () => [textSpan]

    let highlighted: string | null = null
    handleCanvasPointerEvent({
      event: { x: 10, y: 10, type: 'mousemove' },
      mode: 'design',
      component: mockComponent,
      selectedNodeId: null,
      highlightedNodeId: null,
      metaKey: false,
      onHighlight: (id) => {
        highlighted = id
        markHighlightedTextNode({
          highlightedNodeId: id,
          selectedNodeId: null,
        })
      },
    })

    expect<string | null>(highlighted).toBe('0.0')
    expect(textSpan.classList.contains(NC_EDITOR_HIGHLIGHTED_CLASS)).toBe(true)
  })

  test('removes nc-editor-highlighted from text node when hovering over another element', () => {
    const textSpan = document.querySelector('[data-id="0.0"]')!
    const divElem = document.querySelector('[data-id="0.1"]')!

    // 1. Hover text node
    document.elementsFromPoint = () => [textSpan]
    let currentHighlighted: string | null = null
    handleCanvasPointerEvent({
      event: { x: 10, y: 10, type: 'mousemove' },
      mode: 'design',
      component: mockComponent,
      selectedNodeId: null,
      highlightedNodeId: currentHighlighted,
      metaKey: false,
      onHighlight: (id) => {
        currentHighlighted = id
        markHighlightedTextNode({
          highlightedNodeId: id,
          selectedNodeId: null,
        })
      },
    })

    expect(textSpan.classList.contains(NC_EDITOR_HIGHLIGHTED_CLASS)).toBe(true)

    // 2. Hover div element
    document.elementsFromPoint = () => [divElem]
    handleCanvasPointerEvent({
      event: { x: 50, y: 50, type: 'mousemove' },
      mode: 'design',
      component: mockComponent,
      selectedNodeId: null,
      highlightedNodeId: currentHighlighted,
      metaKey: false,
      onHighlight: (id) => {
        currentHighlighted = id
        markHighlightedTextNode({
          highlightedNodeId: id,
          selectedNodeId: null,
        })
      },
    })

    expect<string | null>(currentHighlighted).toBe('0.1')
    expect(textSpan.classList.contains(NC_EDITOR_HIGHLIGHTED_CLASS)).toBe(false)
    expect(divElem.classList.contains(NC_EDITOR_HIGHLIGHTED_CLASS)).toBe(false)
  })

  test('does not highlight text node on hover when it is already selected', () => {
    const textSpan = document.querySelector('[data-id="0.0"]')!
    document.elementsFromPoint = () => [textSpan]

    let highlightCalled = false
    handleCanvasPointerEvent({
      event: { x: 10, y: 10, type: 'mousemove' },
      mode: 'design',
      component: mockComponent,
      selectedNodeId: '0.0',
      highlightedNodeId: null,
      metaKey: false,
      onHighlight: (id) => {
        highlightCalled = true
        markHighlightedTextNode({
          highlightedNodeId: id,
          selectedNodeId: '0.0',
        })
      },
    })

    expect(highlightCalled).toBe(false)
    expect(textSpan.classList.contains(NC_EDITOR_HIGHLIGHTED_CLASS)).toBe(false)
  })

  test('sends repeatNodeIndex when hovering and clicking repeat elements', () => {
    const repeatComponent: Component = {
      name: 'repeat-comp',
      nodes: {
        root: {
          type: 'element',
          tag: 'div',
          children: ['repeatItem'],
        },
        repeatItem: {
          type: 'element',
          tag: 'div',
          repeat: { type: 'value', value: [1, 2, 3] },
        },
      },
    }

    document.body.innerHTML = `
      <div id="App">
        <div data-id="0.0">Item 0</div>
        <div data-id="0.0(1)">Item 1</div>
        <div data-id="0.0(2)">Item 2</div>
      </div>
    `

    const item1 = document.querySelector('[data-id="0.0(1)"]')!
    const item0 = document.querySelector('[data-id="0.0"]')!

    const postedMessages: any[] = []
    const originalPostMessage = window.parent.postMessage
    window.parent.postMessage = (msg: any) => {
      postedMessages.push(msg)
    }

    try {
      // 1. Hover item 1 (0.0(1))
      document.elementsFromPoint = () => [item1]
      handleCanvasPointerEvent({
        event: { x: 10, y: 10, type: 'mousemove' },
        mode: 'design',
        component: repeatComponent,
        selectedNodeId: null,
        highlightedNodeId: null,
        metaKey: false,
      })

      const highlightMsg1 = postedMessages.find((m) => m.type === 'highlight')
      expect(highlightMsg1).toBeDefined()
      expect(highlightMsg1.highlightedNodeId).toBe('0.0')
      expect(highlightMsg1.exactHighlightedNodeId).toBe('0.0(1)')
      expect(highlightMsg1.repeatNodeIndex).toBe(1)

      // 2. Click item 1 (0.0(1))
      handleCanvasPointerEvent({
        event: { x: 10, y: 10, type: 'click' },
        mode: 'design',
        component: repeatComponent,
        selectedNodeId: null,
        highlightedNodeId: '0.0',
        metaKey: false,
      })

      const selectMsg1 = postedMessages.find((m) => m.type === 'selection')
      expect(selectMsg1).toBeDefined()
      expect(selectMsg1.selectedNodeId).toBe('0.0')
      expect(selectMsg1.repeatNodeIndex).toBe(1)

      // 3. Hover item 0 (0.0)
      postedMessages.length = 0
      document.elementsFromPoint = () => [item0]
      handleCanvasPointerEvent({
        event: { x: 10, y: 10, type: 'mousemove' },
        mode: 'design',
        component: repeatComponent,
        selectedNodeId: null,
        highlightedNodeId: null,
        exactHighlightedNodeId: '0.0(1)',
        metaKey: false,
      })

      const highlightMsg0 = postedMessages.find((m) => m.type === 'highlight')
      expect(highlightMsg0).toBeDefined()
      expect(highlightMsg0.highlightedNodeId).toBe('0.0')
      expect(highlightMsg0.exactHighlightedNodeId).toBe('0.0')
      expect(highlightMsg0.repeatNodeIndex).toBe(0)

      // 4. Click item 0 (0.0)
      handleCanvasPointerEvent({
        event: { x: 10, y: 10, type: 'click' },
        mode: 'design',
        component: repeatComponent,
        selectedNodeId: null,
        highlightedNodeId: '0.0',
        metaKey: false,
      })

      const selectMsg0 = postedMessages.find((m) => m.type === 'selection')
      expect(selectMsg0).toBeDefined()
      expect(selectMsg0.selectedNodeId).toBe('0.0')
      expect(selectMsg0.repeatNodeIndex).toBe(0)
    } finally {
      window.parent.postMessage = originalPostMessage
    }
  })
})

describe('stripNodeIdRepeatIndices', () => {
  it('should return null if nodeId is null', () => {
    expect(stripNodeIdRepeatIndices(null)).toBeNull()
  })

  it('should return null if nodeId is undefined', () => {
    // @ts-expect-error testing undefined input
    expect(stripNodeIdRepeatIndices(undefined)).toBeNull()
  })

  it('should return the same string if there are no repeat indices', () => {
    expect(stripNodeIdRepeatIndices('1.2.3')).toBe('1.2.3')
  })

  it('should strip repeat indices from a single part', () => {
    expect(stripNodeIdRepeatIndices('1(0)')).toBe('1')
  })

  it('should strip repeat indices from multiple parts', () => {
    expect(stripNodeIdRepeatIndices('1.2(3).4(5)')).toBe('1.2.4')
  })

  it('should handle mixed parts with and without repeat indices', () => {
    expect(stripNodeIdRepeatIndices('1.2(3).4.5(6)')).toBe('1.2.4.5')
  })

  it('should handle parts with multiple parentheses', () => {
    expect(stripNodeIdRepeatIndices('1(0(1)).2(3)')).toBe('1.2')
  })

  it('should handle nodeId with only repeat indices', () => {
    expect(stripNodeIdRepeatIndices('(0)')).toBe('')
  })

  it('should handle nodeId with repeat and slot indices', () => {
    expect(stripNodeIdRepeatIndices('{0}(0)')).toBe('')
  })
})

describe('getRepeatNodeIndex', () => {
  it('should return null for null or undefined nodeId', () => {
    expect(getRepeatNodeIndex(null)).toBeNull()
    expect(getRepeatNodeIndex(undefined)).toBeNull()
    expect(getRepeatNodeIndex('')).toBeNull()
  })

  it('should extract repeat index from nodeId with repeat index', () => {
    expect(getRepeatNodeIndex('0.0(1)')).toBe(1)
    expect(getRepeatNodeIndex('0.0(2)')).toBe(2)
    expect(getRepeatNodeIndex('0.0(0)')).toBe(0)
    expect(getRepeatNodeIndex('1.2(5).3')).toBe(5)
    expect(getRepeatNodeIndex('1.2(3).4(7)')).toBe(7)
  })

  it('should return 0 for unindexed nodeId if node has repeat property', () => {
    const repeatNode = {
      type: 'element' as const,
      tag: 'div',
      repeat: { type: 'value' as const, value: [1, 2, 3] },
    }
    expect(getRepeatNodeIndex('0.0', repeatNode)).toBe(0)
  })

  it('should return null for unindexed nodeId if node does not have repeat property', () => {
    const nonRepeatNode = {
      type: 'element' as const,
      tag: 'div',
    }
    expect(getRepeatNodeIndex('0.0', nonRepeatNode)).toBeNull()
  })

  it('should return 0 for unindexed element if it has repeat siblings in DOM', () => {
    const parent = document.createElement('div')
    const item0 = document.createElement('div')
    item0.setAttribute('data-id', '0.0')
    const item1 = document.createElement('div')
    item1.setAttribute('data-id', '0.0(1)')
    parent.appendChild(item0)
    parent.appendChild(item1)
    document.body.appendChild(parent)

    expect(getRepeatNodeIndex('0.0', item0)).toBe(0)

    document.body.removeChild(parent)
  })

  it('should return null for element without repeat siblings or repeat definition', () => {
    const parent = document.createElement('div')
    const item = document.createElement('div')
    item.setAttribute('data-id', '0.0')
    const other = document.createElement('div')
    other.setAttribute('data-id', '0.1')
    parent.appendChild(item)
    parent.appendChild(other)
    document.body.appendChild(parent)

    expect(getRepeatNodeIndex('0.0', item)).toBeNull()

    document.body.removeChild(parent)
  })
})

describe('multi-select support', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  test('getCurrentComponent clears conditions on all selected nodes and their ancestors in design mode', () => {
    const component: Component = {
      name: 'conditional-comp',
      nodes: {
        root: {
          type: 'element',
          tag: 'div',
          children: ['branchA', 'branchB', 'branchC'],
        },
        branchA: {
          type: 'element',
          tag: 'div',
          condition: { type: 'value', value: false },
          children: ['leafA'],
        },
        leafA: {
          type: 'element',
          tag: 'span',
          condition: { type: 'value', value: false },
        },
        branchB: {
          type: 'element',
          tag: 'div',
          condition: { type: 'value', value: false },
        },
        branchC: {
          type: 'element',
          tag: 'div',
          condition: { type: 'value', value: false },
        },
      },
    }

    const result = getCurrentComponent(component, ['0.0.0', '0.1'], 'design')
    expect(result).toEqual({
      name: 'conditional-comp',
      nodes: {
        root: {
          type: 'element',
          tag: 'div',
          children: ['branchA', 'branchB', 'branchC'],
        },
        branchA: {
          type: 'element',
          tag: 'div',
          condition: undefined,
          children: ['leafA'],
        },
        leafA: {
          type: 'element',
          tag: 'span',
          condition: undefined,
        },
        branchB: {
          type: 'element',
          tag: 'div',
          condition: undefined,
        },
        branchC: {
          type: 'element',
          tag: 'div',
          condition: { type: 'value', value: false },
        },
      },
    })
  })

  test('updateConditionalElements collects deduplicated union of conditional nodes for all selectedNodeIds', () => {
    const component: Component = {
      name: 'conditional-comp',
      nodes: {
        root: {
          type: 'element',
          tag: 'div',
          children: ['branchA', 'branchB'],
        },
        branchA: {
          type: 'element',
          tag: 'div',
          condition: { type: 'value', value: false },
          children: ['leafA1', 'leafA2'],
        },
        leafA1: {
          type: 'element',
          tag: 'span',
          condition: { type: 'value', value: false },
        },
        leafA2: {
          type: 'element',
          tag: 'span',
        },
        branchB: {
          type: 'element',
          tag: 'div',
          condition: { type: 'value', value: false },
        },
      },
    }

    const showSignal = signal<{ displayedNodes: string[]; testMode: boolean }>({
      displayedNodes: [],
      testMode: false,
    })

    updateConditionalElements({
      selectedNodeIds: ['0.0.0', '0.0.1', '0.1'],
      component,
      mode: 'design',
      showSignal,
    })

    expect(showSignal.get()).toEqual({
      displayedNodes: ['0.0.0', '0.0', '0.0.1', '0.1'],
      testMode: false,
    })
  })

  test('markHighlightedTextNode does not highlight a text node included in selectedNodeIds', () => {
    document.body.innerHTML = `
      <div id="App">
        <span data-id="0.1" data-node-type="text">First</span>
        <span data-id="0.2" data-node-type="text">Second</span>
      </div>
    `

    markHighlightedTextNode({
      highlightedNodeId: '0.2',
      selectedNodeIds: ['0.1', '0.2'],
    })

    const span2 = document.querySelector('[data-id="0.2"]')
    expect(span2?.classList.contains(NC_EDITOR_HIGHLIGHTED_CLASS)).toBe(false)
  })

  test('handleCanvasPointerEvent sends toggle selection on Shift+Click and ignores Shift+Click on empty area', () => {
    const comp: Component = {
      name: 'multi-comp',
      nodes: {
        root: {
          type: 'element',
          tag: 'div',
          children: ['box1', 'box2'],
        },
        box1: {
          type: 'element',
          tag: 'div',
          children: ['label1'],
        },
        label1: {
          type: 'text',
          value: { type: 'value', value: 'Hello' },
        },
        box2: {
          type: 'element',
          tag: 'div',
        },
      },
    }

    document.body.innerHTML = `
      <div id="App">
        <div data-id="0">
          <div data-id="0.0"><span data-id="0.0.0" data-node-type="text">Hello</span></div>
          <div data-id="0.1">Box 2</div>
        </div>
      </div>
    `

    const box1 = document.querySelector('[data-id="0.0"]')!
    const box2 = document.querySelector('[data-id="0.1"]')!

    const postedMessages: EditorPostMessageType[] = []
    const originalPostMessage = window.parent.postMessage
    window.parent.postMessage = ((msg: EditorPostMessageType) => {
      postedMessages.push(msg)
    }) as typeof window.parent.postMessage

    try {
      // Shift+Click on box2 sends mode: 'toggle'
      document.elementsFromPoint = () => [box2]
      handleCanvasPointerEvent({
        event: { x: 10, y: 10, type: 'click', shiftKey: true },
        mode: 'design',
        component: comp,
        selectedNodeIds: ['0.0'],
        highlightedNodeId: '0.1',
        metaKey: false,
      })

      // Shift+Meta+Click on box1 still toggles box1 (does not drill into text child)
      document.elementsFromPoint = () => [box1]
      handleCanvasPointerEvent({
        event: { x: 10, y: 10, type: 'click', shiftKey: true, metaKey: true },
        mode: 'design',
        component: comp,
        selectedNodeIds: ['0.0', '0.1'],
        highlightedNodeId: '0.0',
        metaKey: true,
      })

      // Shift+Click on empty area posts nothing
      document.elementsFromPoint = () => []
      handleCanvasPointerEvent({
        event: { x: 10, y: 10, type: 'click', shiftKey: true },
        mode: 'design',
        component: comp,
        selectedNodeIds: ['0.0'],
        highlightedNodeId: null,
        metaKey: false,
      })

      // Plain click on box2 sends mode: 'replace'
      document.elementsFromPoint = () => [box2]
      handleCanvasPointerEvent({
        event: { x: 10, y: 10, type: 'click', shiftKey: false },
        mode: 'design',
        component: comp,
        selectedNodeIds: ['0.0', '0.1'],
        highlightedNodeId: '0.1',
        metaKey: false,
      })

      expect(postedMessages).toEqual([
        {
          type: 'selection',
          selectedNodeId: '0.1',
          repeatNodeIndex: null,
          mode: 'toggle',
        },
        {
          type: 'selection',
          selectedNodeId: '0.0',
          repeatNodeIndex: null,
          mode: 'toggle',
        },
        {
          type: 'selection',
          selectedNodeId: '0.1',
          repeatNodeIndex: null,
          mode: 'replace',
        },
      ])
    } finally {
      window.parent.postMessage = originalPostMessage
    }
  })
})

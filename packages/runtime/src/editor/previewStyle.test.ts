import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test'
import '../happydom'
import { SELECTOR_SELECTED_NODE_STYLES } from './const'
import { applyPreviewStyle } from './previewStyle'

describe('applyPreviewStyle', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <div id="App" style="height: 400px;">
        <div data-id="test-node" style="margin-top: 10px;">Test Node</div>
      </div>
    `
  })

  afterEach(() => {
    document.body.innerHTML = ''
    document.head.querySelector(SELECTOR_SELECTED_NODE_STYLES)?.remove()
  })

  test('applies preview style and syncs overlay rects in same turn without resizing canvas', () => {
    const executionOrder: string[] = []
    const syncOverlayRects = mock(() => {
      executionOrder.push('syncOverlayRects')
      // At this point, the style tag should already be applied
      const styleTag = document.head.querySelector(
        SELECTOR_SELECTED_NODE_STYLES,
      )
      expect(styleTag).not.toBeNull()
      expect(styleTag?.textContent).toContain('margin-top: 25px !important;')
    })

    applyPreviewStyle({
      data: { styles: { 'margin-top': '25px' } },
      selectedNodeId: 'test-node',
      component: null,
      styleVariantSelection: null,
      syncOverlayRects,
    })

    expect(syncOverlayRects).toHaveBeenCalledTimes(1)
    expect(executionOrder).toEqual(['syncOverlayRects'])
  })

  test('cleans up style and syncs overlay rects when styles are null', () => {
    // First apply style
    applyPreviewStyle({
      data: { styles: { 'margin-top': '20px' } },
      selectedNodeId: 'test-node',
      component: null,
      styleVariantSelection: null,
      syncOverlayRects: () => {},
    })

    expect(
      document.head.querySelector(SELECTOR_SELECTED_NODE_STYLES),
    ).not.toBeNull()

    const syncOverlayRects = mock(() => {
      expect(
        document.head.querySelector(SELECTOR_SELECTED_NODE_STYLES),
      ).toBeNull()
    })

    applyPreviewStyle({
      data: { styles: null },
      selectedNodeId: 'test-node',
      component: null,
      styleVariantSelection: null,
      syncOverlayRects,
    })

    expect(syncOverlayRects).toHaveBeenCalledTimes(1)
  })

  test('cleans up style and syncs overlay rects when styles are empty object', () => {
    // First apply style
    applyPreviewStyle({
      data: { styles: { 'margin-top': '20px' } },
      selectedNodeId: 'test-node',
      component: null,
      styleVariantSelection: null,
      syncOverlayRects: () => {},
    })

    expect(
      document.head.querySelector(SELECTOR_SELECTED_NODE_STYLES),
    ).not.toBeNull()

    const syncOverlayRects = mock(() => {
      expect(
        document.head.querySelector(SELECTOR_SELECTED_NODE_STYLES),
      ).toBeNull()
    })

    applyPreviewStyle({
      data: { styles: {} },
      selectedNodeId: 'test-node',
      component: null,
      styleVariantSelection: null,
      syncOverlayRects,
    })

    expect(syncOverlayRects).toHaveBeenCalledTimes(1)
  })

  test('applies preview styles to all selectedNodeIds and their repeat siblings', () => {
    const syncOverlayRects = mock(() => {})

    applyPreviewStyle({
      data: { styles: { 'border-radius': '12px' } },
      selectedNodeIds: ['0.0', '0.1'],
      component: null,
      styleVariantSelection: null,
      syncOverlayRects,
    })

    const styleTag = document.head.querySelector(SELECTOR_SELECTED_NODE_STYLES)
    expect(styleTag?.textContent).toBe(
      `[data-id="0.0"], [data-id="0.0"] ~ [data-id^="0.0("], [data-id="0.1"], [data-id="0.1"] ~ [data-id^="0.1("] {\n    border-radius: 12px !important;\n    transition: none !important;\n  }`,
    )
    expect(syncOverlayRects).toHaveBeenCalledTimes(1)
  })

  test('applies perNodeStyles rules individually for each nodeId', () => {
    const syncOverlayRects = mock(() => {})

    applyPreviewStyle({
      data: {
        styles: null,
        perNodeStyles: {
          '0.0': { translate: '20px 10px' },
          '0.1': { translate: '30px 15px' },
        },
      },
      selectedNodeIds: ['0.0', '0.1'],
      component: null,
      styleVariantSelection: null,
      syncOverlayRects,
    })

    const styleTag = document.head.querySelector(SELECTOR_SELECTED_NODE_STYLES)
    expect(styleTag?.textContent).toBe(
      `[data-id="0.0"], [data-id="0.0"] ~ [data-id^="0.0("] {\n    translate: 20px 10px !important;\n    transition: none !important;\n  }\n[data-id="0.1"], [data-id="0.1"] ~ [data-id^="0.1("] {\n    translate: 30px 15px !important;\n    transition: none !important;\n  }`,
    )
    expect(syncOverlayRects).toHaveBeenCalledTimes(1)
  })
})

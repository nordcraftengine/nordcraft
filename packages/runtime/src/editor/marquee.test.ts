import type { Component } from '@nordcraft/core'
import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { getNodesInMarqueeRect } from './marquee'

const mockRect = (
  el: Element,
  rect: { left: number; top: number; width: number; height: number },
) => {
  el.getBoundingClientRect = () =>
    ({
      ...rect,
      x: rect.left,
      y: rect.top,
      right: rect.left + rect.width,
      bottom: rect.top + rect.height,
      toJSON: () => ({}),
    }) as DOMRect
}

describe('getNodesInMarqueeRect', () => {
  const component: Component = {
    name: 'marquee-test',
    nodes: {
      root: {
        type: 'element',
        tag: 'div',
        children: ['sectionA', 'boxB', 'boxC'],
      },
      sectionA: {
        type: 'element',
        tag: 'div',
        children: ['card1', 'card2'],
      },
      card1: {
        type: 'element',
        tag: 'div',
        children: ['card1Text'],
      },
      card1Text: {
        type: 'text',
        value: { type: 'value', value: 'Card 1' },
      },
      card2: {
        type: 'element',
        tag: 'div',
      },
      boxB: {
        type: 'element',
        tag: 'div',
      },
      boxC: {
        type: 'element',
        tag: 'div',
      },
    },
  }

  beforeEach(() => {
    document.body.innerHTML = `
      <div id="App">
        <div data-id="0">
          <div data-id="0.0">
            <div data-id="0.0.0"><span data-id="0.0.0.0" data-node-type="text">Card 1</span></div>
            <div data-id="0.0.1">Card 2</div>
          </div>
          <div data-id="0.1">Box B</div>
          <div data-id="0.2">Box C</div>
        </div>
      </div>
    `
    mockRect(document.querySelector('[data-id="0"]')!, {
      left: 0,
      top: 0,
      width: 800,
      height: 600,
    })
    mockRect(document.querySelector('[data-id="0.0"]')!, {
      left: 10,
      top: 10,
      width: 400,
      height: 200,
    })
    mockRect(document.querySelector('[data-id="0.0.0"]')!, {
      left: 20,
      top: 20,
      width: 100,
      height: 80,
    })
    mockRect(document.querySelector('[data-id="0.0.0.0"]')!, {
      left: 25,
      top: 25,
      width: 50,
      height: 20,
    })
    mockRect(document.querySelector('[data-id="0.0.1"]')!, {
      left: 150,
      top: 20,
      width: 100,
      height: 80,
    })
    mockRect(document.querySelector('[data-id="0.1"]')!, {
      left: 20,
      top: 250,
      width: 100,
      height: 80,
    })
    mockRect(document.querySelector('[data-id="0.2"]')!, {
      left: 500,
      top: 400,
      width: 100,
      height: 80,
    })
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  test('selects only elements fully encapsulated by the marquee rect (Excalidraw behavior)', () => {
    // card1 (20..120, 20..100) is fully inside (15..200, 15..110), while card2 (150..250, 20..100) only partially overlaps
    const ids = getNodesInMarqueeRect({
      component,
      rect: { left: 15, top: 15, width: 185, height: 95 },
    })

    expect(ids).toEqual(['0.0.0'])
  })

  test('selects multiple elements when all are fully encapsulated inside an enclosing container', () => {
    // Dragging inside sectionA (10..410, 10..210) fully enclosing both card1 (20..120, 20..100) and card2 (150..250, 20..100)
    const ids = getNodesInMarqueeRect({
      component,
      rect: { left: 15, top: 15, width: 250, height: 95 },
    })

    expect(ids).toEqual(['0.0.0', '0.0.1'])
  })

  test('prunes descendants when an outer container itself is fully encapsulated by the marquee', () => {
    // Dragging across all of sectionA (10..410, 10..210) and boxB (20..120, 250..330)
    const ids = getNodesInMarqueeRect({
      component,
      rect: { left: 0, top: 0, width: 420, height: 350 },
    })

    expect(ids).toEqual(['0.0', '0.1'])
  })

  test('returns empty array when marquee rect intersects nothing except root', () => {
    const ids = getNodesInMarqueeRect({
      component,
      rect: { left: 650, top: 500, width: 50, height: 50 },
    })

    expect(ids).toEqual([])
  })

  test('falls back to element at initial press point via elementsFromPoint when 0 elements are encapsulated and fallbackPoint is provided', () => {
    const card1 = document.querySelector('[data-id="0.0.0"]')!
    const card1Text = document.querySelector('[data-id="0.0.0.0"]')!
    const originalElementsFromPoint = document.elementsFromPoint
    const queriedPoints: Array<[number, number]> = []
    document.elementsFromPoint = (x: number, y: number) => {
      queriedPoints.push([x, y])
      return [card1Text, card1]
    }

    try {
      // Small accidental marquee dragged up-left from (40, 40) to (30, 30) inside card1
      const ids = getNodesInMarqueeRect({
        component,
        rect: { left: 30, top: 30, width: 10, height: 10 },
        fallbackPoint: { x: 40, y: 40 },
      })

      expect(queriedPoints).toEqual([[40, 40]])
      expect(ids).toEqual(['0.0.0'])
    } finally {
      document.elementsFromPoint = originalElementsFromPoint
    }
  })

  test('selects all intersecting elements when intersect mode is true (Alt/Option toggle)', () => {
    // card1 (20..120, 20..100) is fully inside and card2 (150..250, 20..100) only partially overlaps (15..180, 15..110)
    const ids = getNodesInMarqueeRect({
      component,
      rect: { left: 15, top: 15, width: 165, height: 95 },
      intersect: true,
    })

    expect(ids).toEqual(['0.0.0', '0.0.1'])
  })

  test('selects leaf element when marquee is inside it in intersect mode', () => {
    // Marquee (160..190, 30..60) is completely inside leaf card2 (150..250, 20..100)
    const ids = getNodesInMarqueeRect({
      component,
      rect: { left: 160, top: 30, width: 30, height: 30 },
      intersect: true,
    })

    expect(ids).toEqual(['0.0.1'])
  })
})

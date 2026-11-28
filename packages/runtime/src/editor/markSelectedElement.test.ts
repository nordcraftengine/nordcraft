import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import {
  DATA_ATTR_REPEAT_SELECTED,
  DATA_ATTR_SELECTED,
  SELECTOR_REPEAT_SELECTED,
  SELECTOR_SELECTED,
} from './const'
import {
  markSelectedElement,
  markSelectedElements,
} from './markSelectedElement'

describe('markSelectedElement', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <div id="App">
        <div data-id="node-1">First</div>
        <div data-id="node-2">Second</div>
        <div data-id="node-2(0)">Second repeat 0</div>
        <div data-id="node-2(1)">Second repeat 1</div>
      </div>
    `
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  test('marks element as selected and marks repeated elements', () => {
    const node2 = document.querySelector('[data-id="node-2"]')
    markSelectedElement(node2)

    expect(node2?.getAttribute(DATA_ATTR_SELECTED)).toBe('true')
    expect(
      document
        .querySelector('[data-id="node-2(0)"]')
        ?.getAttribute(DATA_ATTR_REPEAT_SELECTED),
    ).toBe('true')
    expect(
      document
        .querySelector('[data-id="node-2(1)"]')
        ?.getAttribute(DATA_ATTR_REPEAT_SELECTED),
    ).toBe('true')
  })

  test('clears previous selection when selecting a new element', () => {
    const node2 = document.querySelector('[data-id="node-2"]')
    const node1 = document.querySelector('[data-id="node-1"]')

    markSelectedElement(node2)
    expect(node2?.getAttribute(DATA_ATTR_SELECTED)).toBe('true')

    markSelectedElement(node1)
    expect(node2?.hasAttribute(DATA_ATTR_SELECTED)).toBe(false)
    expect(
      document
        .querySelector('[data-id="node-2(0)"]')
        ?.hasAttribute(DATA_ATTR_REPEAT_SELECTED),
    ).toBe(false)
    expect(node1?.getAttribute(DATA_ATTR_SELECTED)).toBe('true')
  })

  test('clears data-selected and data-repeat-selected when node is null', () => {
    const node2 = document.querySelector('[data-id="node-2"]')

    markSelectedElement(node2)
    expect(node2?.getAttribute(DATA_ATTR_SELECTED)).toBe('true')
    expect(
      document
        .querySelector('[data-id="node-2(0)"]')
        ?.getAttribute(DATA_ATTR_REPEAT_SELECTED),
    ).toBe('true')

    markSelectedElement(null)

    expect(node2?.hasAttribute(DATA_ATTR_SELECTED)).toBe(false)
    expect(document.querySelector(SELECTOR_SELECTED)).toBeNull()
    expect(
      document
        .querySelector('[data-id="node-2(0)"]')
        ?.hasAttribute(DATA_ATTR_REPEAT_SELECTED),
    ).toBe(false)
    expect(document.querySelector(SELECTOR_REPEAT_SELECTED)).toBeNull()
  })
})

describe('markSelectedElements', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <div id="App">
        <div data-id="node-1">First</div>
        <div data-id="node-2">Second</div>
        <div data-id="node-2(0)">Second repeat 0</div>
        <div data-id="node-2(1)">Second repeat 1</div>
        <div data-id="node-3">Third</div>
      </div>
    `
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  test('marks multiple elements and their repeat siblings as selected', () => {
    const node1 = document.querySelector('[data-id="node-1"]')!
    const node2 = document.querySelector('[data-id="node-2"]')!

    markSelectedElements([node1, node2])

    expect(
      Array.from(document.querySelectorAll(SELECTOR_SELECTED)).map((el) =>
        el.getAttribute('data-id'),
      ),
    ).toEqual(['node-1', 'node-2'])
    expect(
      Array.from(document.querySelectorAll(SELECTOR_REPEAT_SELECTED)).map(
        (el) => el.getAttribute('data-id'),
      ),
    ).toEqual(['node-2(0)', 'node-2(1)'])
  })

  test('updates selection when adding and removing elements', () => {
    const node1 = document.querySelector('[data-id="node-1"]')!
    const node2 = document.querySelector('[data-id="node-2"]')!
    const node3 = document.querySelector('[data-id="node-3"]')!

    markSelectedElements([node1, node2])
    markSelectedElements([node1, node3])

    expect(
      Array.from(document.querySelectorAll(SELECTOR_SELECTED)).map((el) =>
        el.getAttribute('data-id'),
      ),
    ).toEqual(['node-1', 'node-3'])
    expect(
      Array.from(document.querySelectorAll(SELECTOR_REPEAT_SELECTED)).map(
        (el) => el.getAttribute('data-id'),
      ),
    ).toEqual([])
  })

  test('clears all selected elements when given an empty array', () => {
    const node1 = document.querySelector('[data-id="node-1"]')!
    const node2 = document.querySelector('[data-id="node-2"]')!

    markSelectedElements([node1, node2])
    markSelectedElements([])

    expect(
      Array.from(document.querySelectorAll(SELECTOR_SELECTED)),
    ).toEqual([])
    expect(
      Array.from(document.querySelectorAll(SELECTOR_REPEAT_SELECTED)),
    ).toEqual([])
  })
})

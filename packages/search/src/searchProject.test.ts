import type { Component } from '@nordcraft/core'
import { describe, expect, test } from 'bun:test'
import { searchProject } from './searchProject'
import type { SearchRule } from './types'

const createComponent = (name: string): Component => ({
  name,
  attributes: {},
  variables: {},
  apis: {},
  formulas: {},
  events: [{ name: 'change', dummyEvent: null }],
  nodes: {
    root: {
      type: 'element',
      tag: 'div',
      attrs: {},
      style: { color: 'red' },
      children: [],
      events: {},
    },
  },
})

const files = {
  formulas: {},
  components: {
    Button: createComponent('Button'),
    Card: createComponent('Card'),
  },
}

/** Reports the path of every visited node */
const visitedPathsRule: SearchRule = {
  nodeTypes: [
    'component',
    'component-event',
    'component-node',
    'style-declaration',
  ],
  visit: (report, { path }) => report({ path }),
}

const getVisitedPaths = (
  options: { pathsToVisit?: string[][]; useExactPaths?: boolean } = {},
) =>
  Array.from(
    searchProject({ files, rules: [visitedPathsRule], ...options }),
    ({ path }) => path,
  )

const BUTTON_PATHS = [
  ['components', 'Button'],
  ['components', 'Button', 'events', 0],
  ['components', 'Button', 'nodes', 'root'],
  ['components', 'Button', 'nodes', 'root', 'style', 'color'],
]

const CARD_PATHS = [
  ['components', 'Card'],
  ['components', 'Card', 'events', 0],
  ['components', 'Card', 'nodes', 'root'],
  ['components', 'Card', 'nodes', 'root', 'style', 'color'],
]

describe('searchProject pathsToVisit', () => {
  test('should visit everything when no paths are listed', () => {
    expect({
      omitted: getVisitedPaths(),
      empty: getVisitedPaths({ pathsToVisit: [] }),
    }).toEqual({
      omitted: [...BUTTON_PATHS, ...CARD_PATHS],
      empty: [...BUTTON_PATHS, ...CARD_PATHS],
    })
  })

  test('should visit everything when an empty path is listed', () => {
    expect(getVisitedPaths({ pathsToVisit: [[]] })).toEqual([
      ...BUTTON_PATHS,
      ...CARD_PATHS,
    ])
  })

  test('should only visit listed files', () => {
    expect(
      getVisitedPaths({
        pathsToVisit: [
          ['components', 'Card'],
          ['components', 'missing'],
        ],
      }),
    ).toEqual(CARD_PATHS)
  })

  test('should visit ancestors and descendants of a deep path', () => {
    expect(
      getVisitedPaths({
        pathsToVisit: [['components', 'Button', 'nodes', 'root']],
      }),
    ).toEqual([
      ['components', 'Button'],
      ['components', 'Button', 'nodes', 'root'],
      ['components', 'Button', 'nodes', 'root', 'style', 'color'],
    ])
  })

  test('should visit nodes once and in project order for unordered, overlapping and duplicate paths', () => {
    expect(
      getVisitedPaths({
        pathsToVisit: [
          ['components', 'Card'],
          ['components', 'Button', 'nodes', 'root'],
          ['components', 'Button'],
          ['components', 'Card'],
        ],
      }),
    ).toEqual([...BUTTON_PATHS, ...CARD_PATHS])
  })

  test('should not match an array index against a string segment', () => {
    expect(
      getVisitedPaths({
        pathsToVisit: [['components', 'Button', 'events', '0']],
      }),
    ).toEqual([['components', 'Button']])
  })
})

describe('searchProject useExactPaths', () => {
  test('should report nothing when no paths are listed', () => {
    expect(getVisitedPaths({ pathsToVisit: [], useExactPaths: true })).toEqual(
      [],
    )
  })

  test('should only report exact matches, including a path and its descendant', () => {
    expect(
      getVisitedPaths({
        pathsToVisit: [
          ['components', 'Button'],
          ['components', 'Button', 'nodes', 'root', 'style', 'color'],
          ['components', 'Card', 'nodes'],
        ],
        useExactPaths: true,
      }),
    ).toEqual([
      ['components', 'Button'],
      ['components', 'Button', 'nodes', 'root', 'style', 'color'],
    ])
  })
})

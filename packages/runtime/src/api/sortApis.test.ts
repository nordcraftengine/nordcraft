import type { ApiRequest } from '@nordcraft/core'
import { ApiMethod, valueFormula } from '@nordcraft/core'
import { describe, expect, test } from 'bun:test'
import { sortApiEntries, sortApis } from './sortApis'

const createApi = (name: string, dependsOn?: string[]): ApiRequest => ({
  name,
  version: 2,
  type: 'http',
  url: valueFormula(`https://example.com/${name}`),
  method: ApiMethod.GET,
  inputs: {},
  ...(dependsOn !== undefined ? { dependsOn } : {}),
})

describe('runtime API dependency sorting', () => {
  test('sortApis topologically orders dependent APIs separated by unrelated entries', () => {
    const apiC = createApi('C', ['B'])
    const apiD = createApi('D', ['A'])
    const apiB = createApi('B', ['A'])

    const sorted = sortApis([
      ['C', apiC],
      ['D', apiD],
      ['B', apiB],
    ])

    expect(sorted).toEqual([
      ['B', apiB],
      ['C', apiC],
      ['D', apiD],
    ])
  })

  test('sortApiEntries filters nullish values and topologically orders remaining APIs', () => {
    const apiC = createApi('C', ['B'])
    const apiD = createApi('D', ['A'])
    const apiB = createApi('B', ['A'])
    const apiA = createApi('A', [])

    const sorted = sortApiEntries({
      C: apiC,
      missing: undefined,
      D: apiD,
      empty: null,
      B: apiB,
      A: apiA,
    })

    expect(sorted).toEqual([
      ['A', apiA],
      ['B', apiB],
      ['C', apiC],
      ['D', apiD],
    ])
  })

  test('sortApiEntries returns an empty array for nullish input', () => {
    expect({
      forNull: sortApiEntries(null),
      forUndefined: sortApiEntries(undefined),
    }).toEqual({
      forNull: [],
      forUndefined: [],
    })
  })

  test('sortApiEntries preserves cyclic APIs without infinite recursion while ordering acyclic APIs', () => {
    const apiX = createApi('X', ['Y'])
    const apiY = createApi('Y', ['X'])
    const apiZ = createApi('Z', ['A'])
    const apiA = createApi('A', [])

    const sorted = sortApiEntries({
      X: apiX,
      Y: apiY,
      Z: apiZ,
      A: apiA,
    })

    expect(sorted).toEqual([
      ['Y', apiY],
      ['X', apiX],
      ['A', apiA],
      ['Z', apiZ],
    ])
  })
})

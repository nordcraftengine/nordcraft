import { describe, expect, test } from 'bun:test'
import { valueFormula } from '../formula/valueFormula'
import type { Nullable } from '../types'
import type { ApiRequest, ComponentAPI } from './apiTypes'
import { ApiMethod } from './apiTypes'
import { sortApiEntries } from './sortApis'

const createApi = (name: string, dependsOn?: string[]): ApiRequest => ({
  name,
  version: 2,
  type: 'http',
  url: valueFormula(`https://example.com/${name}`),
  method: ApiMethod.GET,
  inputs: {},
  ...(dependsOn !== undefined ? { dependsOn } : {}),
})

describe('sortApiEntries', () => {
  test('orders dependent APIs when an unrelated API separates a dependent from its dependency', () => {
    const apiC = createApi('C', ['B'])
    const apiD = createApi('D', ['A'])
    const apiB = createApi('B', ['A'])

    const result = sortApiEntries([
      ['C', apiC],
      ['D', apiD],
      ['B', apiB],
    ])

    expect(result).toEqual([
      ['B', apiB],
      ['C', apiC],
      ['D', apiD],
    ])
  })

  test('orders dependent APIs with root dependency present', () => {
    const apiC = createApi('C', ['B'])
    const apiD = createApi('D', ['A'])
    const apiB = createApi('B', ['A'])
    const apiA = createApi('A', [])

    const result = sortApiEntries([
      ['C', apiC],
      ['D', apiD],
      ['B', apiB],
      ['A', apiA],
    ])

    expect(result).toEqual([
      ['A', apiA],
      ['B', apiB],
      ['C', apiC],
      ['D', apiD],
    ])
  })

  test('orders a reversed deep dependency chain', () => {
    const apiE = createApi('E', ['D'])
    const apiD = createApi('D', ['C'])
    const apiC = createApi('C', ['B'])
    const apiB = createApi('B', ['A'])
    const apiA = createApi('A', [])

    const result = sortApiEntries([
      ['E', apiE],
      ['D', apiD],
      ['C', apiC],
      ['B', apiB],
      ['A', apiA],
    ])

    expect(result).toEqual([
      ['A', apiA],
      ['B', apiB],
      ['C', apiC],
      ['D', apiD],
      ['E', apiE],
    ])
  })

  test('orders diamond dependencies so shared prerequisites come before dependents', () => {
    const apiD = createApi('D', ['B', 'C'])
    const apiC = createApi('C', ['A'])
    const apiB = createApi('B', ['A'])
    const apiA = createApi('A', [])

    const result = sortApiEntries([
      ['D', apiD],
      ['C', apiC],
      ['B', apiB],
      ['A', apiA],
    ])

    expect(result).toEqual([
      ['A', apiA],
      ['B', apiB],
      ['C', apiC],
      ['D', apiD],
    ])
  })

  test('preserves original order for independent APIs without mutating input', () => {
    const first = createApi('first')
    const second = createApi('second', [])
    const third = createApi('third')
    const input: Array<[string, ApiRequest]> = [
      ['first', first],
      ['second', second],
      ['third', third],
    ]

    const result = sortApiEntries(input)

    expect({
      result,
      input,
      isDistinctArray: result !== input,
    }).toEqual({
      result: [
        ['first', first],
        ['second', second],
        ['third', third],
      ],
      input: [
        ['first', first],
        ['second', second],
        ['third', third],
      ],
      isDistinctArray: true,
    })
  })

  test('ignores missing dependencies, self-dependencies, and duplicate entries in dependsOn', () => {
    const apiB = createApi('B', ['A', 'A', 'B', 'deletedApi'])
    const apiA = createApi('A', ['unknownApi'])

    const result = sortApiEntries([
      ['B', apiB],
      ['A', apiA],
    ])

    expect(result).toEqual([
      ['A', apiA],
      ['B', apiB],
    ])
  })

  test('preserves cyclic APIs without infinite recursion while ordering acyclic APIs', () => {
    const apiX = createApi('X', ['Y'])
    const apiY = createApi('Y', ['X'])
    const apiZ = createApi('Z', ['A'])
    const apiA = createApi('A', [])

    const result = sortApiEntries([
      ['X', apiX],
      ['Y', apiY],
      ['Z', apiZ],
      ['A', apiA],
    ])

    expect(result).toEqual([
      ['Y', apiY],
      ['X', apiX],
      ['A', apiA],
      ['Z', apiZ],
    ])
  })

  test('moves null and undefined entries to the end while preserving their relative order', () => {
    const apiC = createApi('C', ['B'])
    const apiB = createApi('B', [])
    const input: Array<[string, Nullable<ComponentAPI>]> = [
      ['C', apiC],
      ['missing', undefined],
      ['B', apiB],
      ['empty', null],
    ]

    const result = sortApiEntries(input)

    expect(result).toEqual([
      ['B', apiB],
      ['C', apiC],
      ['missing', undefined],
      ['empty', null],
    ])
  })

  test('resolves dependencies by entry key when key differs from api.name', () => {
    const apiB = createApi('Display B', ['keyA'])
    const apiA = createApi('Display A', [])

    const result = sortApiEntries([
      ['keyB', apiB],
      ['keyA', apiA],
    ])

    expect(result).toEqual([
      ['keyA', apiA],
      ['keyB', apiB],
    ])
  })

  test('handles empty and single-element arrays', () => {
    const apiA = createApi('A', [])

    expect({
      empty: sortApiEntries([]),
      single: sortApiEntries([['A', apiA]]),
    }).toEqual({
      empty: [],
      single: [['A', apiA]],
    })
  })
})

import type { ApiRequest, ComponentAPI, Nullable } from '@nordcraft/core'
import { ApiMethod, valueFormula } from '@nordcraft/core'
import { describe, expect, test } from 'bun:test'
import { sortApiEntries } from './api'

const createApi = (name: string, dependsOn?: string[]): ApiRequest => ({
  name,
  version: 2,
  type: 'http',
  url: valueFormula(`https://example.com/${name}`),
  method: ApiMethod.GET,
  inputs: {},
  ...(dependsOn !== undefined ? { dependsOn } : {}),
})

describe('SSR sortApiEntries', () => {
  test('topologically orders dependent APIs even when separated by unrelated entries', () => {
    const apiC = createApi('C', ['B'])
    const apiD = createApi('D', ['A'])
    const apiB = createApi('B', ['A'])
    const apiA = createApi('A', [])

    const sorted = sortApiEntries([
      ['C', apiC],
      ['D', apiD],
      ['B', apiB],
      ['A', apiA],
    ])

    expect(sorted).toEqual([
      ['A', apiA],
      ['D', apiD],
      ['B', apiB],
      ['C', apiC],
    ])
  })

  test('places nullish entries after sorted APIs', () => {
    const apiC = createApi('C', ['B'])
    const apiB = createApi('B', [])
    const entries: Array<[string, Nullable<ComponentAPI>]> = [
      ['C', apiC],
      ['missing', undefined],
      ['B', apiB],
      ['empty', null],
    ]

    const sorted = sortApiEntries(entries)

    expect(sorted).toEqual([
      ['B', apiB],
      ['C', apiC],
      ['missing', undefined],
      ['empty', null],
    ])
  })

  test('preserves cyclic APIs without dropping entries', () => {
    const apiX = createApi('X', ['Y'])
    const apiY = createApi('Y', ['X'])
    const apiA = createApi('A', [])

    const sorted = sortApiEntries([
      ['X', apiX],
      ['Y', apiY],
      ['A', apiA],
    ])

    expect(sorted).toEqual([
      ['A', apiA],
      ['X', apiX],
      ['Y', apiY],
    ])
  })
})

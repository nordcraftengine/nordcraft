import { describe, expect, it } from 'bun:test'
import type { Location } from '../types'
import { getLocationUrl } from './url'

const baseLocation: Location = {
  route: {
    path: [
      { type: 'static', name: 'items' },
      { type: 'param', name: 'id', testValue: '1' },
    ],
    query: {
      ref: { name: 'ref', testValue: '' },
    },
  },
  path: '/items/1',
  params: { id: '2' },
  query: { ref: 'abc' },
  hash: 'top',
}

describe('getLocationUrl', () => {
  it('places the query string before the fragment', () => {
    expect(getLocationUrl(baseLocation)).toBe('/items/2?ref=abc#top')
  })

  it('keeps a fragment when there are no query parameters', () => {
    expect(getLocationUrl({ ...baseLocation, query: {} })).toBe('/items/2#top')
  })

  it('keeps a query string when there is no fragment', () => {
    expect(getLocationUrl({ ...baseLocation, hash: undefined })).toBe(
      '/items/2?ref=abc',
    )
  })

  it('builds a page URL with query parameters before the fragment', () => {
    expect(
      getLocationUrl({
        route: undefined,
        page: '/items/:id',
        path: '/items/1',
        params: { id: '2' },
        query: { ref: 'abc' },
        hash: 'top',
      }),
    ).toBe('/items/2?ref=abc#top')
  })
})

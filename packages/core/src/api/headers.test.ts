import { describe, expect, test } from 'bun:test'
import type { ApiStatus } from './apiTypes'
import {
  filterApiStatusHeaders,
  filterSerializedHeaders,
  mapHeadersToObject,
} from './headers'

describe('mapHeadersToObject()', () => {
  test('it maps Headers to a plain object', () => {
    const headers = mapHeadersToObject(
      new Headers([
        ['accept', 'application/json'],
        ['origin', 'my.origin.com'],
        ['set-cookie', 'sessionId=12345'],
        ['set-cookie', 'userId=67890'],
      ]),
    )
    expect(headers['accept']).toEqual('application/json')
    expect(headers['origin']).toEqual('my.origin.com')
    expect(headers['set-cookie']).toBe('sessionId=12345, userId=67890')
  })
})

describe('filterSerializedHeaders()', () => {
  const sampleHeaders: Record<string, string> = {
    'content-type': 'application/json',
    'x-total-count': '42',
    'set-cookie': 'session=secret',
    etag: '"abc"',
  }

  test('returns all headers when serializedHeaders is undefined', () => {
    expect(filterSerializedHeaders(sampleHeaders, undefined)).toEqual({
      'content-type': 'application/json',
      'x-total-count': '42',
      'set-cookie': 'session=secret',
      etag: '"abc"',
    })
  })

  test('returns all headers when serializedHeaders is null', () => {
    expect(filterSerializedHeaders(sampleHeaders, null)).toEqual({
      'content-type': 'application/json',
      'x-total-count': '42',
      'set-cookie': 'session=secret',
      etag: '"abc"',
    })
  })

  test('returns undefined when serializedHeaders is empty', () => {
    expect(filterSerializedHeaders(sampleHeaders, [])).toBe(undefined)
  })

  test('filters headers case-insensitively according to allowlist', () => {
    expect(
      filterSerializedHeaders(sampleHeaders, ['X-Total-Count', 'ETag']),
    ).toEqual({
      'x-total-count': '42',
      etag: '"abc"',
    })
  })

  test('returns undefined when allowlist matches no headers', () => {
    expect(filterSerializedHeaders(sampleHeaders, ['x-missing'])).toBe(
      undefined,
    )
  })
})

describe('filterApiStatusHeaders()', () => {
  const baseStatus: ApiStatus = {
    data: { ok: true },
    isLoading: false,
    error: null,
    response: {
      status: 200,
      headers: {
        'content-type': 'application/json',
        'x-total-count': '42',
        'set-cookie': 'session=secret',
      },
      performance: {
        requestStart: 1000,
        responseStart: 1000,
        responseEnd: 1000,
      },
    },
  }

  test('returns status unchanged when serializedHeaders is undefined', () => {
    expect(filterApiStatusHeaders(baseStatus, undefined)).toEqual(baseStatus)
  })

  test('omits response.headers when serializedHeaders is empty', () => {
    expect(filterApiStatusHeaders(baseStatus, [])).toEqual({
      data: { ok: true },
      isLoading: false,
      error: null,
      response: {
        status: 200,
        performance: {
          requestStart: 1000,
          responseStart: 1000,
          responseEnd: 1000,
        },
      },
    } satisfies ApiStatus)
  })

  test('filters response.headers case-insensitively according to allowlist', () => {
    expect(filterApiStatusHeaders(baseStatus, ['X-Total-Count'])).toEqual({
      data: { ok: true },
      isLoading: false,
      error: null,
      response: {
        status: 200,
        headers: {
          'x-total-count': '42',
        },
        performance: {
          requestStart: 1000,
          responseStart: 1000,
          responseEnd: 1000,
        },
      },
    } satisfies ApiStatus)
  })
})

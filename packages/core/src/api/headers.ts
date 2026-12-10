import type { Nullable } from '../types'
import { isDefined } from '../utils/util'
import type { ApiStatus } from './apiTypes'

/**
 * Checks if a header is a json (content-type) header
 * Also supports edge cases like application/vnd.api+json and application/vnd.contentful.delivery.v1+json
 * See https://jsonapi.org/#mime-types
 */
export const isJsonHeader = (header?: Nullable<string>) => {
  if (typeof header !== 'string') {
    return false
  }
  return /^application\/(json|.*\+json)/.test(header)
}

export const isTextHeader = (header?: Nullable<string>) => {
  if (typeof header !== 'string') {
    return false
  }
  return /^(text\/|application\/x-www-form-urlencoded|application\/(xml|.*\+xml))/.test(
    header,
  )
}

export const isEventStreamHeader = (header?: Nullable<string>) => {
  if (typeof header !== 'string') {
    return false
  }
  return /^text\/event-stream/.test(header)
}

export const isJsonStreamHeader = (header?: Nullable<string>) => {
  if (typeof header !== 'string') {
    return false
  }
  return /^(application\/stream\+json|application\/x-ndjson)/.test(header)
}

export const isImageHeader = (header?: Nullable<string>) => {
  if (typeof header !== 'string') {
    return false
  }
  return /^image\//.test(header)
}

/**
 * Returns an object with headers from a Headers object
 * Duplicate header values (set-cookie for instance) are encoded as a comma-separated string
 */
export const mapHeadersToObject = (headers: Headers) => {
  const headersObject: Record<string, string> = {}
  for (const [key, value] of headers.entries()) {
    if (headersObject[key]) {
      headersObject[key] += `, ${value}`
    } else {
      headersObject[key] = value
    }
  }
  return headersObject
}

/**
 * Filters a response headers object against an optional allowlist of header names.
 * - When `serializedHeaders` is nullish (`undefined` or `null`), all headers are returned (legacy behavior).
 * - When `serializedHeaders` is an empty array, `undefined` is returned (no headers serialized).
 * - When `serializedHeaders` is a non-empty array, matching headers (case-insensitive) are returned,
 *   or `undefined` if no headers match.
 */
export const filterSerializedHeaders = (
  headers: Record<string, string>,
  serializedHeaders?: Nullable<string[]>,
) => {
  if (!isDefined(serializedHeaders)) {
    return headers
  }
  if (serializedHeaders.length === 0) {
    return undefined
  }
  const allowed = new Set(serializedHeaders.map((h) => h.toLowerCase()))
  const filtered: Record<string, string> = {}
  let hasMatch = false
  for (const [key, value] of Object.entries(headers)) {
    if (allowed.has(key.toLowerCase())) {
      filtered[key] = value
      hasMatch = true
    }
  }
  return hasMatch ? filtered : undefined
}

/**
 * Returns a copy of `status` with `response.headers` filtered against `serializedHeaders`.
 * Returns `status` unchanged if `serializedHeaders` is nullish or `response.headers` is not set.
 */
export const filterApiStatusHeaders = (
  status: ApiStatus,
  serializedHeaders?: Nullable<string[]>,
) => {
  if (!status.response?.headers || !isDefined(serializedHeaders)) {
    return status
  }
  const filteredHeaders = filterSerializedHeaders(
    status.response.headers,
    serializedHeaders,
  )
  const { headers: _headers, ...restResponse } = status.response
  return {
    ...status,
    response: filteredHeaders
      ? { ...restResponse, headers: filteredHeaders }
      : restResponse,
  }
}

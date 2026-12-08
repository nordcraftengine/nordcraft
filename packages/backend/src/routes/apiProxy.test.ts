import {
  PROXY_TEMPLATES_IN_BODY,
  PROXY_URL_HEADER,
  STRING_TEMPLATE,
} from '@nordcraft/core'
import { afterAll, beforeEach, describe, expect, it, spyOn } from 'bun:test'
import { Hono } from 'hono'
import { testClient } from 'hono/testing'
import { normalizeIP, proxyRequestHandler } from './apiProxy'

const spyFetch = spyOn(globalThis, 'fetch')

const fakeProxy = proxyRequestHandler(() => ({
  remote: {
    address: '127.0.0.1',
  },
}))

describe('API proxy', () => {
  beforeEach(() => {
    spyFetch.mockReset()
  })
  afterAll(() => {
    spyFetch.mockRestore()
  })
  it('Should proxy a request to the correct url', async () => {
    // Create the test client from the app instance
    const client = testClient(
      new Hono().get(
        '.toddle/omvej/components/:componentName/apis/:apiName',
        fakeProxy,
      ),
    )
    const targetUrl = new URL(
      'https://example.com/api?param1=value1&param2=value2',
    )
    const mockGetExample = async (req: Request) => {
      const url = new URL(req.url)
      expect(url.pathname).toBe(targetUrl.pathname)
      expect(url.searchParams.get('param1')).toBe(
        targetUrl.searchParams.get('param1'),
      )
      expect(url.searchParams.get('param2')).toBe(
        targetUrl.searchParams.get('param2'),
      )
      // The PROXY_URL_HEADER should be removed from the request headers
      expect(req.headers.get(PROXY_URL_HEADER)).toBeNull()
      expect(req.headers.get(PROXY_TEMPLATES_IN_BODY)).toBeNull()
      expect(req.headers.get('Authorization')).toBe(`Bearer my_value`)
      return new Response(`{"success":true}`)
    }

    spyFetch.mockImplementation(mockGetExample as any)
    const res = await client['.toddle'].omvej.components[':componentName'].apis[
      ':apiName'
    ].$get(
      {
        param: {
          componentName: 'MyComponent',
          apiName: 'MyApi',
        },
      },
      {
        headers: {
          [PROXY_URL_HEADER]: targetUrl.href,
          Authorization: `Bearer ${STRING_TEMPLATE('cookies', 'my_cookie')}`,
          Cookie: `my_cookie=my_value; other_cookie=other_value`,
        },
      },
    )
    expect(res.status).toBe(200)
  })
  it('Should replace the request body with template values', async () => {
    // Create the test client from the app instance
    const client = testClient(
      new Hono().post(
        '.toddle/omvej/components/:componentName/apis/:apiName',
        fakeProxy,
      ),
    )
    const targetUrl = new URL('https://example.com/api')

    // The mockPostExample represents the target server's response
    // This means that it's not the proxy server's fetch call, but the destination server's fetch call
    const mockPostExample = async (req: Request) => {
      const url = new URL(req.url)
      expect(url.pathname).toBe(targetUrl.pathname)
      expect(req.method).toBe('POST')
      const body = await req.json()
      expect(body).toEqual({ myToken: 'my_refresh_token' }) // The body should have been updated with the template value
      // The PROXY_URL_HEADER should be removed from the request headers
      expect(req.headers.get(PROXY_URL_HEADER)).toBeNull()
      expect(req.headers.get(PROXY_TEMPLATES_IN_BODY)).toBeNull()
      return new Response(`{"success":true}`, { status: 200 })
    }

    spyFetch.mockImplementation(mockPostExample as any)
    const res = await client['.toddle']['omvej']['components'][
      ':componentName'
    ]['apis'][':apiName'].$post(
      {
        param: {
          componentName: 'MyComponent',
          apiName: 'MyApi',
        },
      },
      {
        headers: {
          // The destination url
          [PROXY_URL_HEADER]: targetUrl.href,
          // Indicates that the body should be read and template values applied
          [PROXY_TEMPLATES_IN_BODY]: 'true',
          Cookie: 'refresh_token=my_refresh_token; Path=/; HttpOnly',
          ['Content-Type']: 'application/json',
        },
        init: {
          body: JSON.stringify({
            myToken: STRING_TEMPLATE('cookies', 'refresh_token'),
          }),
        },
      },
    )
    expect(res.status).toBe(200)
  })
  it("Should proxy the request's body untouched if the special header is not set", async () => {
    // Create the test client from the app instance
    const client = testClient(
      new Hono().post(
        '.toddle/omvej/components/:componentName/apis/:apiName',
        fakeProxy,
      ),
    )
    const targetUrl = new URL('https://example.com/api')

    // The mockPostExample represents the target server's response
    // This means that it's not the proxy server's fetch call, but the destination server's fetch call
    const mockPostExample = async (req: Request) => {
      const url = new URL(req.url)
      expect(url.pathname).toBe(targetUrl.pathname)
      expect(req.method).toBe('POST')
      const body = await req.json()
      // The body should not have been touched/updated by the proxy
      expect(body).toEqual({
        myToken: STRING_TEMPLATE('cookies', 'refresh_token'),
      })
      // The PROXY_URL_HEADER should be removed from the request headers
      expect(req.headers.get(PROXY_URL_HEADER)).toBeNull()
      expect(req.headers.get(PROXY_TEMPLATES_IN_BODY)).toBeNull()
      return new Response(`{"success":true}`, { status: 200 })
    }

    spyFetch.mockImplementation(mockPostExample as any)
    const res = await client['.toddle']['omvej']['components'][
      ':componentName'
    ]['apis'][':apiName'].$post(
      {
        param: {
          componentName: 'MyComponent',
          apiName: 'MyApi',
        },
      },
      {
        headers: {
          // The destination url
          [PROXY_URL_HEADER]: targetUrl.href,
          Cookie: 'refresh_token=my_refresh_token; Path=/; HttpOnly',
          ['Content-Type']: 'application/json',
        },
        init: {
          body: JSON.stringify({
            myToken: STRING_TEMPLATE('cookies', 'refresh_token'),
          }),
        },
      },
    )
    expect(res.status).toBe(200)
  })
  it('Should replace form-urlencoded request body with template values', async () => {
    // Create the test client from the app instance
    const client = testClient(
      new Hono().post(
        '.toddle/omvej/components/:componentName/apis/:apiName',
        fakeProxy,
      ),
    )
    const targetUrl = new URL('https://example.com/api')

    // The mockPostExample represents the target server's response
    const mockPostExample = async (req: Request) => {
      const url = new URL(req.url)
      expect(url.pathname).toBe(targetUrl.pathname)
      expect(req.method).toBe('POST')
      const body = await req.text()
      // The form data should have been updated with template values
      const params = new URLSearchParams(body)
      expect(params.get('username')).toBe('test_user')
      expect(params.get('token')).toBe('my_refresh_token') // Template value applied
      expect(params.get('action')).toBe('login')
      // The PROXY_URL_HEADER should be removed from the request headers
      expect(req.headers.get(PROXY_URL_HEADER)).toBeNull()
      expect(req.headers.get(PROXY_TEMPLATES_IN_BODY)).toBeNull()
      return new Response(`{"success":true}`, { status: 200 })
    }

    spyFetch.mockImplementation(mockPostExample as any)
    const formData = new URLSearchParams()
    formData.append('username', 'test_user')
    formData.append('token', STRING_TEMPLATE('cookies', 'refresh_token'))
    formData.append('action', 'login')

    const res = await client['.toddle']['omvej']['components'][
      ':componentName'
    ]['apis'][':apiName'].$post(
      {
        param: {
          componentName: 'MyComponent',
          apiName: 'MyApi',
        },
      },
      {
        headers: {
          // The destination url
          [PROXY_URL_HEADER]: targetUrl.href,
          // Indicates that the body should be read and template values applied
          [PROXY_TEMPLATES_IN_BODY]: 'true',
          Cookie: 'refresh_token=my_refresh_token; Path=/; HttpOnly',
          ['Content-Type']: 'application/x-www-form-urlencoded',
        },
        init: {
          body: formData.toString(),
        },
      },
    )
    expect(res.status).toBe(200)
  })
  it('Should respect Vary headers and append relevant header in Vary header value', async () => {
    // Create the test client from the app instance
    const client = testClient(
      new Hono().get(
        '.toddle/omvej/components/:componentName/apis/:apiName',
        fakeProxy,
      ),
    )
    const targetUrl = new URL(
      'https://example.com/api?param1=value1&param2=value2',
    )
    const mockGetExample = async () => {
      return new Response(`{"success":true}`, {
        headers: {
          Vary: 'Accept-Encoding',
          'Content-Type': 'application/json',
        },
      })
    }
    spyFetch.mockImplementation(mockGetExample as any)
    const res = await client['.toddle'].omvej.components[':componentName'].apis[
      ':apiName'
    ].$get(
      {
        param: {
          componentName: 'MyComponent',
          apiName: 'MyApi',
        },
      },
      {
        headers: {
          [PROXY_URL_HEADER]: targetUrl.href,
        },
      },
    )
    expect(res.status).toBe(200)
    expect(res.headers.get('Vary')).toBe(`Accept-Encoding, ${PROXY_URL_HEADER}`)
  })

  it('Should handle fetch rejections including non-Error values without throwing in c.json', async () => {
    const client = testClient(
      new Hono().get(
        '.toddle/omvej/components/:componentName/apis/:apiName',
        fakeProxy,
      ),
    )
    const targetUrl = new URL('https://example.com/api')

    const timeoutError = new Error('Request timed out')
    timeoutError.name = 'TimeoutError'
    spyFetch.mockRejectedValueOnce(timeoutError)

    const timeoutRes = await client['.toddle'].omvej.components[
      ':componentName'
    ].apis[':apiName'].$get(
      {
        param: {
          componentName: 'MyComponent',
          apiName: 'MyApi',
        },
      },
      {
        headers: {
          [PROXY_URL_HEADER]: targetUrl.href,
        },
      },
    )

    spyFetch.mockRejectedValueOnce('network failure')

    const nonErrorRes = await client['.toddle'].omvej.components[
      ':componentName'
    ].apis[':apiName'].$get(
      {
        param: {
          componentName: 'MyComponent',
          apiName: 'MyApi',
        },
      },
      {
        headers: {
          [PROXY_URL_HEADER]: targetUrl.href,
        },
      },
    )

    expect({
      timeout: {
        status: timeoutRes.status,
        body: await timeoutRes.json(),
      },
      nonError: {
        status: nonErrorRes.status,
        body: await nonErrorRes.json(),
      },
    }).toEqual({
      timeout: {
        status: 504,
        body: 'Request timed out',
      },
      nonError: {
        status: 500,
        body: 'network failure',
      },
    })
  })

  describe('normalizeIP', () => {
    it('should remove ::ffff: prefix from IPv4-mapped IPv6 addresses', () => {
      expect(normalizeIP('::ffff:127.0.0.1')).toBe('127.0.0.1')
      expect(normalizeIP('::ffff:192.168.1.1')).toBe('192.168.1.1')
    })

    it('should return the address unchanged if no prefix is present', () => {
      expect(normalizeIP('127.0.0.1')).toBe('127.0.0.1')
      expect(normalizeIP('2001:db8::1')).toBe('2001:db8::1')
    })

    it('should return undefined if address is undefined', () => {
      expect(normalizeIP(undefined)).toBe(undefined)
    })

    it('should return an empty string if address is an empty string', () => {
      expect(normalizeIP('')).toBe('')
    })
  })
})

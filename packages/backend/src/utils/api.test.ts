import type {
  ApiStatus,
  Component,
  ComponentData,
  FormulaContext,
  ToddleServerEnv,
} from '@nordcraft/core'
import {
  ApiMethod,
  pathFormula,
  requestHash,
  ToddleApiV2,
  valueFormula,
} from '@nordcraft/core'
import type { ApiCache } from '@nordcraft/ssr'
import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test'
import { evaluateComponentApis, RedirectError } from './api'

const spyFetch = spyOn(globalThis, 'fetch')

describe('evaluateComponentApis', () => {
  beforeEach(() => {
    spyFetch.mockReset()
  })

  const createTestFormulaContext = () => ({
    formulaContext: {
      component: { name: 'TestComponent' },
      package: null,
      toddle: {
        getFormula: () => undefined,
        getCustomFormula: () => undefined,
        errors: [],
      },
      env: {
        branchName: 'main',
        isServer: true,
        request: {
          headers: {},
          cookies: {},
          url: 'http://localhost:3000',
        },
        logErrors: false,
      } as ToddleServerEnv,
    } as FormulaContext,
    data: {
      Apis: {},
      Variables: {},
      Attributes: {},
      Contexts: {},
    } as ComponentData,
  })

  it('should fetch enabled and auto-fetched APIs', async () => {
    const mockApi = new ToddleApiV2(
      {
        name: 'testApi',
        version: 2,
        type: 'http',
        url: { type: 'value', value: 'https://example.com/api' },
        method: ApiMethod.GET,
        inputs: {},
        autoFetch: { type: 'value', value: true },
        server: {
          ssr: {
            enabled: { formula: valueFormula(true) },
          },
        },
      },
      'testApi',
      {},
    )

    const { formulaContext, data } = createTestFormulaContext()

    const mockResponse = async () =>
      new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })

    spyFetch.mockImplementation(mockResponse as any)

    const result = await evaluateComponentApis({
      component: {
        name: 'TestComponent',
        apis: {
          testApi: mockApi,
        },
      } as any,
      formulaContext,
      data,
      req: new Request('http://localhost:3000'),
      apiCache: {},
      updateApiCache: () => {},
    })

    expect(result['testApi']?.data).toEqual({ success: true })
    expect(spyFetch).toHaveBeenCalled()
  })

  it('should not fetch APIs where SSR is disabled', async () => {
    const mockApi = new ToddleApiV2(
      {
        name: 'disabledApi',
        version: 2,
        type: 'http',
        url: { type: 'value', value: 'https://example.com/api' },
        method: ApiMethod.GET,
        inputs: {},
        autoFetch: { type: 'value', value: true },
        server: {
          ssr: {
            enabled: { formula: valueFormula(false) },
          },
        },
      },
      'disabledApi',
      {},
    )

    const { formulaContext, data } = createTestFormulaContext()

    const result = await evaluateComponentApis({
      component: {
        name: 'TestComponent',
        apis: {
          disabledApi: mockApi,
        },
      } as any,
      formulaContext,
      data,
      req: new Request('http://localhost:3000'),
      apiCache: {},
      updateApiCache: () => {},
    })

    expect(result['disabledApi']?.data).toBeNull()
    expect(result['disabledApi']?.isLoading).toBe(true)
    expect(spyFetch).not.toHaveBeenCalled()
  })

  it('should handle dependent APIs in order', async () => {
    const api1 = new ToddleApiV2(
      {
        name: 'api1',
        version: 2,
        type: 'http',
        url: { type: 'value', value: 'https://example.com/api1' },
        method: ApiMethod.GET,
        inputs: {},
        autoFetch: { type: 'value', value: true },
        server: { ssr: { enabled: { formula: valueFormula(true) } } },
      },
      'api1',
      {},
    )

    const api2 = new ToddleApiV2(
      {
        name: 'api2',
        version: 2,
        type: 'http',
        url: { type: 'value', value: 'https://example.com/api2' },
        method: ApiMethod.GET,
        inputs: {},
        autoFetch: { type: 'value', value: true },
        server: { ssr: { enabled: { formula: valueFormula(true) } } },
      },
      'api2',
      {},
    )

    Object.defineProperty(api2, 'apiReferences', {
      get: () => new Set(['api1']),
    })

    const { formulaContext, data } = createTestFormulaContext()

    let callCount = 0

    const mockResponse = async (req: Request) => {
      callCount++
      const url = typeof req === 'string' ? req : (req as Request).url
      if (url.includes('api1')) {
        return new Response(JSON.stringify({ id: 1 }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      }
      if (url.includes('api2')) {
        return new Response(JSON.stringify({ id: 2 }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      }
      return new Response('Not Found', { status: 404 })
    }

    spyFetch.mockImplementation(mockResponse as any)

    const result = await evaluateComponentApis({
      component: {
        name: 'TestComponent',
        apis: {
          api1,
          api2,
        },
      } as any,
      formulaContext,
      data,
      req: new Request('http://localhost:3000'),
      apiCache: {},
      updateApiCache: () => {},
    })

    expect(result['api1']?.data).toEqual({ id: 1 })
    expect(result['api2']?.data).toEqual({ id: 2 })
    expect(callCount).toBe(2)
  })

  it('should replace request body template value with cookie value', async () => {
    const mockApi = new ToddleApiV2(
      {
        name: 'testApi',
        version: 2,
        type: 'http',
        url: valueFormula('https://example.com/api'),
        method: ApiMethod.POST,
        inputs: {},
        autoFetch: valueFormula(true),
        server: {
          ssr: {
            enabled: { formula: valueFormula(true) },
          },
          proxy: {
            enabled: { formula: valueFormula(true) },
            useTemplatesInBody: { formula: valueFormula(true) },
          },
        },
        body: valueFormula('{"token": "{{ cookies.session_id }}"}'),
      },
      'testApi',
      {},
    )

    const { formulaContext, data } = createTestFormulaContext()
    formulaContext.env = {
      ...formulaContext.env!,
      request: {
        headers: {},
        cookies: { session_id: 'my-session-id' } as Record<string, string>,
        url: 'http://localhost:3000',
      },
    } as ToddleServerEnv

    const mockPostResponse = async (req: Request) => {
      const actualReq = req as Request
      const bodyText = await actualReq.text()
      const body = JSON.parse(
        typeof bodyText === 'string' ? JSON.parse(bodyText) : bodyText,
      )
      return new Response(
        JSON.stringify({ success: true, receivedToken: body.token }),
        {
          status: 200,
          headers: { 'content-type': 'application/json' },
        },
      )
    }

    spyFetch.mockImplementation(mockPostResponse as any)

    const result = await evaluateComponentApis({
      component: {
        name: 'TestComponent',
        apis: { testApi: mockApi },
      } as any,
      formulaContext,
      data,
      req: new Request('http://localhost:3000'),
      apiCache: {},
      updateApiCache: () => {},
    })

    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    expect(result['testApi']?.data).toEqual({
      success: true,
      receivedToken: 'my-session-id',
    })
    expect(spyFetch).toHaveBeenCalled()
  })

  it('should trigger redirect if redirectRule returns a string', async () => {
    const mockApi = new ToddleApiV2(
      {
        name: 'testApi',
        version: 2,
        type: 'http',
        url: { type: 'value', value: 'https://example.com/api' },
        method: ApiMethod.GET,
        inputs: {},
        autoFetch: { type: 'value', value: true },
        server: {
          ssr: { enabled: { formula: valueFormula(true) } },
        },
        redirectRules: {
          rule1: {
            formula: { type: 'value', value: '/login' },
            index: 0,
          },
        },
      },
      'testApi',
      {},
    )

    const { formulaContext, data } = createTestFormulaContext()
    formulaContext.env = {
      ...formulaContext.env!,
      request: {
        headers: {},
        cookies: {},
        url: 'http://localhost:3000/page',
      },
    } as ToddleServerEnv

    const mockResponse = async () =>
      new Response(JSON.stringify({ redirect: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }) as any

    spyFetch.mockImplementation(mockResponse as any)

    try {
      await evaluateComponentApis({
        component: {
          name: 'TestComponent',
          apis: { testApi: mockApi },
        } as any,
        formulaContext,
        data,
        req: new Request('http://localhost:3000/page'),
        apiCache: {},
        updateApiCache: () => {},
      })
      throw new Error('Should have thrown RedirectError')
    } catch (e) {
      expect(e).toBeInstanceOf(RedirectError)
      const redirectError = e as RedirectError
      expect(redirectError.redirect.url.href).toBe(
        'http://localhost:3000/login',
      )
      expect(redirectError.redirect.statusCode).toBe(302)
    }
  })

  it('should use numeric status code in redirectRule', async () => {
    const mockApi = new ToddleApiV2(
      {
        name: 'testApi',
        version: 2,
        type: 'http',
        url: { type: 'value', value: 'https://example.com/api' },
        method: ApiMethod.GET,
        inputs: {},
        autoFetch: { type: 'value', value: true },
        server: {
          ssr: { enabled: { formula: valueFormula(true) } },
        },
        redirectRules: {
          rule1: {
            formula: { type: 'value', value: '/login' },
            index: 0,
            statusCode: valueFormula(301),
          },
        },
      },
      'testApi',
      {},
    )

    const { formulaContext, data } = createTestFormulaContext()
    formulaContext.env = {
      ...formulaContext.env!,
      request: {
        headers: {},
        cookies: {},
        url: 'http://localhost:3000/page',
      },
    } as ToddleServerEnv

    const mockResponse = async () =>
      new Response(JSON.stringify({ redirect: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }) as any

    spyFetch.mockImplementation(mockResponse as any)

    try {
      await evaluateComponentApis({
        component: {
          name: 'TestComponent',
          apis: { testApi: mockApi },
        } as any,
        formulaContext,
        data,
        req: new Request('http://localhost:3000/page'),
        apiCache: {},
        updateApiCache: () => {},
      })
      throw new Error('Should have thrown RedirectError')
    } catch (e) {
      expect(e).toBeInstanceOf(RedirectError)
      const redirectError = e as RedirectError
      expect(redirectError.redirect.url.href).toBe(
        'http://localhost:3000/login',
      )
      expect(redirectError.redirect.statusCode).toBe(301)
    }
  })

  it('should support formula for redirectRule status code', async () => {
    const mockApi = new ToddleApiV2(
      {
        name: 'testApi',
        version: 2,
        type: 'http',
        url: { type: 'value', value: 'https://example.com/api' },
        method: ApiMethod.GET,
        inputs: {},
        autoFetch: { type: 'value', value: true },
        server: {
          ssr: { enabled: { formula: valueFormula(true) } },
        },
        redirectRules: {
          rule1: {
            formula: { type: 'value', value: '/login' },
            index: 0,
            statusCode: {
              type: 'path',
              path: ['Apis', 'testApi', 'response', 'status'],
            } as any,
          },
        },
      },
      'testApi',
      {},
    )

    const { formulaContext, data } = createTestFormulaContext()
    formulaContext.env = {
      ...formulaContext.env!,
      request: {
        headers: {},
        cookies: {},
        url: 'http://localhost:3000/page',
      },
    } as ToddleServerEnv

    const mockResponse = async () =>
      new Response(JSON.stringify({ redirect: true }), {
        status: 307,
        headers: {
          'content-type': 'application/json',
        },
      }) as any

    spyFetch.mockImplementation(mockResponse as any)

    try {
      await evaluateComponentApis({
        component: {
          name: 'TestComponent',
          apis: { testApi: mockApi },
        } as any,
        formulaContext,
        data,
        req: new Request('http://localhost:3000/page'),
        apiCache: {},
        updateApiCache: () => {},
      })
      throw new Error('Should have thrown RedirectError')
    } catch (e) {
      expect(e).toBeInstanceOf(RedirectError)
      const redirectError = e as RedirectError
      expect(redirectError.redirect.url.href).toBe(
        'http://localhost:3000/login',
      )
      expect(redirectError.redirect.statusCode).toBe(307)
    }
  })

  describe('SSR serializedHeaders filtering', () => {
    let mockNow: ReturnType<typeof spyOn>

    beforeEach(() => {
      mockNow = spyOn(Date, 'now').mockReturnValue(1000)
    })

    afterEach(() => {
      mockNow.mockRestore()
    })

    const mockFetch = (fn: () => Promise<Response>): typeof fetch =>
      Object.assign(fn, { preconnect: fetch.preconnect })

    const createComponent = (apis: Record<string, ToddleApiV2<string>>) =>
      ({
        name: 'TestComponent',
        nodes: {},
        apis,
      }) satisfies Component

    it('serializes all response headers when serializedHeaders is omitted (legacy)', async () => {
      const mockApi = new ToddleApiV2(
        {
          name: 'legacyApi',
          version: 2,
          type: 'http',
          url: valueFormula('https://example.com/api'),
          method: ApiMethod.GET,
          inputs: {},
          autoFetch: valueFormula(true),
          server: {
            ssr: {
              enabled: { formula: valueFormula(true) },
            },
          },
        },
        'legacyApi',
        {},
      )

      const { formulaContext, data } = createTestFormulaContext()
      spyFetch.mockImplementation(
        mockFetch(
          async () =>
            new Response(JSON.stringify({ ok: true }), {
              status: 200,
              headers: {
                'content-type': 'application/json',
                'x-total-count': '42',
                'x-secret': 'sensitive',
              },
            }),
        ),
      )

      const apiCache: ApiCache = {}
      const result = await evaluateComponentApis({
        component: createComponent({ legacyApi: mockApi }),
        formulaContext,
        data,
        req: new Request('http://localhost:3000'),
        apiCache,
        updateApiCache: (key, value) => {
          apiCache[key] = value
        },
      })

      const expectedStatus = {
        data: { ok: true },
        isLoading: false,
        error: null,
        response: {
          status: 200,
          headers: {
            'content-type': 'application/json',
            'x-total-count': '42',
            'x-secret': 'sensitive',
          },
          performance: {
            requestStart: 1000,
            responseStart: 1000,
            responseEnd: 1000,
          },
        },
      } satisfies ApiStatus

      const expectedCacheKey = String(
        requestHash(new URL('https://example.com/api'), {
          method: ApiMethod.GET,
          headers: new Headers(),
        }),
      )

      expect({ result, apiCache }).toEqual({
        result: { legacyApi: expectedStatus },
        apiCache: { [expectedCacheKey]: expectedStatus },
      })
    })

    it('omits response.headers (undefined) when serializedHeaders is empty', async () => {
      const mockApi = new ToddleApiV2(
        {
          name: 'newApi',
          version: 2,
          type: 'http',
          url: valueFormula('https://example.com/api'),
          method: ApiMethod.GET,
          inputs: {},
          autoFetch: valueFormula(true),
          server: {
            ssr: {
              enabled: { formula: valueFormula(true) },
              serializedHeaders: [],
            },
          },
        },
        'newApi',
        {},
      )

      const { formulaContext, data } = createTestFormulaContext()
      spyFetch.mockImplementation(
        mockFetch(
          async () =>
            new Response(JSON.stringify({ ok: true }), {
              status: 200,
              headers: {
                'content-type': 'application/json',
                'x-total-count': '42',
              },
            }),
        ),
      )

      const apiCache: ApiCache = {}
      const recordedCacheCalls: Array<{
        key: string
        serializedHeaders?: string[] | null
      }> = []
      const result = await evaluateComponentApis({
        component: createComponent({ newApi: mockApi }),
        formulaContext,
        data,
        req: new Request('http://localhost:3000'),
        apiCache,
        updateApiCache: (key, value, serializedHeaders) => {
          apiCache[key] = value
          recordedCacheCalls.push({ key, serializedHeaders })
        },
      })

      const expectedCacheKey = String(
        requestHash(new URL('https://example.com/api'), {
          method: ApiMethod.GET,
          headers: new Headers(),
        }),
      )

      expect({ result, recordedCacheCalls }).toEqual({
        result: {
          newApi: {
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
          },
        },
        recordedCacheCalls: [
          {
            key: expectedCacheKey,
            serializedHeaders: [],
          },
        ],
      })
    })

    it('serializes only allowlisted headers case-insensitively', async () => {
      const mockApi = new ToddleApiV2(
        {
          name: 'filteredApi',
          version: 2,
          type: 'http',
          url: valueFormula('https://example.com/api'),
          method: ApiMethod.GET,
          inputs: {},
          autoFetch: valueFormula(true),
          server: {
            ssr: {
              enabled: { formula: valueFormula(true) },
              serializedHeaders: ['X-Total-Count'],
            },
          },
        },
        'filteredApi',
        {},
      )

      const { formulaContext, data } = createTestFormulaContext()
      spyFetch.mockImplementation(
        mockFetch(
          async () =>
            new Response(JSON.stringify({ items: [] }), {
              status: 200,
              headers: {
                'content-type': 'application/json',
                'x-total-count': '42',
                'set-cookie': 'session=secret',
              },
            }),
        ),
      )

      const apiCache: ApiCache = {}
      const recordedCacheCalls: Array<{
        key: string
        serializedHeaders?: string[] | null
      }> = []
      const result = await evaluateComponentApis({
        component: createComponent({ filteredApi: mockApi }),
        formulaContext,
        data,
        req: new Request('http://localhost:3000'),
        apiCache,
        updateApiCache: (key, value, serializedHeaders) => {
          apiCache[key] = value
          recordedCacheCalls.push({ key, serializedHeaders })
        },
      })

      const expectedCacheKey = String(
        requestHash(new URL('https://example.com/api'), {
          method: ApiMethod.GET,
          headers: new Headers(),
        }),
      )

      expect({ result, recordedCacheCalls }).toEqual({
        result: {
          filteredApi: {
            data: { items: [] },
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
          },
        },
        recordedCacheCalls: [
          {
            key: expectedCacheKey,
            serializedHeaders: ['X-Total-Count'],
          },
        ],
      })
    })

    it('omits response.headers when allowlist matches no response headers', async () => {
      const mockApi = new ToddleApiV2(
        {
          name: 'noMatchApi',
          version: 2,
          type: 'http',
          url: valueFormula('https://example.com/api'),
          method: ApiMethod.GET,
          inputs: {},
          autoFetch: valueFormula(true),
          server: {
            ssr: {
              enabled: { formula: valueFormula(true) },
              serializedHeaders: ['x-missing'],
            },
          },
        },
        'noMatchApi',
        {},
      )

      const { formulaContext, data } = createTestFormulaContext()
      spyFetch.mockImplementation(
        mockFetch(
          async () =>
            new Response(JSON.stringify({ ok: true }), {
              status: 200,
              headers: {
                'content-type': 'application/json',
              },
            }),
        ),
      )

      const apiCache: ApiCache = {}
      const result = await evaluateComponentApis({
        component: createComponent({ noMatchApi: mockApi }),
        formulaContext,
        data,
        req: new Request('http://localhost:3000'),
        apiCache,
        updateApiCache: (key, value) => {
          apiCache[key] = value
        },
      })

      expect(result).toEqual({
        noMatchApi: {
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
        },
      })
    })

    it('still provides full headers to isError and redirectRules when serializedHeaders is empty', async () => {
      const errorApi = new ToddleApiV2(
        {
          name: 'errorApi',
          version: 2,
          type: 'http',
          url: valueFormula('https://example.com/error'),
          method: ApiMethod.GET,
          inputs: {},
          autoFetch: valueFormula(true),
          isError: {
            formula: pathFormula([
              'Apis',
              'errorApi',
              'response',
              'headers',
              'x-is-error',
            ]),
          },
          server: {
            ssr: {
              enabled: { formula: valueFormula(true) },
              serializedHeaders: [],
            },
          },
        },
        'errorApi',
        {},
      )

      const { formulaContext, data } = createTestFormulaContext()
      spyFetch.mockImplementation(
        mockFetch(
          async () =>
            new Response(JSON.stringify({ message: 'flagged' }), {
              status: 200,
              headers: {
                'content-type': 'application/json',
                'x-is-error': 'true',
              },
            }),
        ),
      )

      const result = await evaluateComponentApis({
        component: createComponent({ errorApi }),
        formulaContext,
        data,
        req: new Request('http://localhost:3000'),
        apiCache: {},
        updateApiCache: () => {},
      })

      expect(result).toEqual({
        errorApi: {
          data: null,
          isLoading: false,
          error: { message: 'flagged' },
          response: {
            status: 200,
            performance: {
              requestStart: 1000,
              responseStart: 1000,
              responseEnd: 1000,
            },
          },
        },
      })

      const redirectApi = new ToddleApiV2(
        {
          name: 'redirectApi',
          version: 2,
          type: 'http',
          url: valueFormula('https://example.com/redirect'),
          method: ApiMethod.GET,
          inputs: {},
          autoFetch: valueFormula(true),
          redirectRules: {
            rule1: {
              index: 0,
              formula: pathFormula([
                'Apis',
                'redirectApi',
                'response',
                'headers',
                'x-redirect-path',
              ]),
            },
          },
          server: {
            ssr: {
              enabled: { formula: valueFormula(true) },
              serializedHeaders: [],
            },
          },
        },
        'redirectApi',
        {},
      )

      spyFetch.mockImplementation(
        mockFetch(
          async () =>
            new Response(JSON.stringify({ ok: true }), {
              status: 200,
              headers: {
                'content-type': 'application/json',
                'x-redirect-path': '/target',
              },
            }),
        ),
      )

      let caughtRedirect: RedirectError['redirect'] | undefined
      try {
        await evaluateComponentApis({
          component: createComponent({ redirectApi }),
          formulaContext,
          data,
          req: new Request('http://localhost:3000/page'),
          apiCache: {},
          updateApiCache: () => {},
        })
      } catch (e) {
        if (e instanceof RedirectError) {
          caughtRedirect = e.redirect
        }
      }

      expect(caughtRedirect).toEqual({
        url: new URL('http://localhost:3000/target'),
        statusCode: 302,
        componentName: 'TestComponent',
        apiName: 'redirectApi',
      })
    })

    it('applies serializedHeaders filtering on response body parse errors', async () => {
      const mockApi = new ToddleApiV2(
        {
          name: 'badJsonApi',
          version: 2,
          type: 'http',
          url: valueFormula('https://example.com/bad'),
          method: ApiMethod.GET,
          inputs: {},
          autoFetch: valueFormula(true),
          server: {
            ssr: {
              enabled: { formula: valueFormula(true) },
              serializedHeaders: [],
            },
          },
        },
        'badJsonApi',
        {},
      )

      const { formulaContext, data } = createTestFormulaContext()
      spyFetch.mockImplementation(
        mockFetch(
          async () =>
            new Response('not-json', {
              status: 200,
              headers: {
                'content-type': 'application/json',
                'x-secret': 'sensitive',
              },
            }),
        ),
      )

      const result = await evaluateComponentApis({
        component: createComponent({ badJsonApi: mockApi }),
        formulaContext,
        data,
        req: new Request('http://localhost:3000'),
        apiCache: {},
        updateApiCache: () => {},
      })

      expect(result['badJsonApi']?.response).toEqual({
        status: 500,
      })
    })

    it('deduplicates shared cache keys without filter info and merges allowed headers per consumer', async () => {
      const apiA = new ToddleApiV2(
        {
          name: 'apiA',
          version: 2,
          type: 'http',
          url: valueFormula('https://example.com/shared'),
          method: ApiMethod.GET,
          inputs: {},
          autoFetch: valueFormula(true),
          server: {
            ssr: {
              enabled: { formula: valueFormula(true) },
              serializedHeaders: [],
            },
          },
        },
        'apiA',
        {},
      )

      const apiB = new ToddleApiV2(
        {
          name: 'apiB',
          version: 2,
          type: 'http',
          url: valueFormula('https://example.com/shared'),
          method: ApiMethod.GET,
          inputs: {},
          autoFetch: valueFormula(true),
          server: {
            ssr: {
              enabled: { formula: valueFormula(true) },
              serializedHeaders: ['x-total-count'],
            },
          },
        },
        'apiB',
        {},
      )

      const { formulaContext, data } = createTestFormulaContext()
      let fetchCount = 0
      spyFetch.mockImplementation(
        mockFetch(async () => {
          fetchCount++
          return new Response(JSON.stringify({ shared: true }), {
            status: 200,
            headers: {
              'content-type': 'application/json',
              'x-total-count': '99',
              'x-secret': 'sensitive',
            },
          })
        }),
      )

      const apiCache: ApiCache = {}
      const recordedCacheCalls: Array<{
        key: string
        serializedHeaders?: string[] | null
      }> = []
      const updateApiCache = (
        key: string,
        value: ApiStatus,
        serializedHeaders?: string[] | null,
      ) => {
        apiCache[key] = value
        recordedCacheCalls.push({ key, serializedHeaders })
      }

      const resultA = await evaluateComponentApis({
        component: createComponent({ apiA }),
        formulaContext,
        data,
        req: new Request('http://localhost:3000'),
        apiCache,
        updateApiCache,
      })

      const resultB = await evaluateComponentApis({
        component: createComponent({ apiB }),
        formulaContext,
        data,
        req: new Request('http://localhost:3000'),
        apiCache,
        updateApiCache,
      })

      const expectedCacheKey = String(
        requestHash(new URL('https://example.com/shared'), {
          method: ApiMethod.GET,
          headers: new Headers(),
        }),
      )

      expect({ fetchCount, resultA, resultB, recordedCacheCalls }).toEqual({
        fetchCount: 1,
        resultA: {
          apiA: {
            data: { shared: true },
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
          },
        },
        resultB: {
          apiB: {
            data: { shared: true },
            isLoading: false,
            error: null,
            response: {
              status: 200,
              headers: {
                'x-total-count': '99',
              },
              performance: {
                requestStart: 1000,
                responseStart: 1000,
                responseEnd: 1000,
              },
            },
          },
        },
        recordedCacheCalls: [
          { key: expectedCacheKey, serializedHeaders: [] },
          { key: expectedCacheKey, serializedHeaders: ['x-total-count'] },
        ],
      })
    })
  })
})

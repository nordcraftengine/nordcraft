import type {
  ApiRequest,
  ApiStatus,
  Component,
  ComponentData,
  FormulaContext,
  LegacyComponentAPI,
  ToddleServerEnv,
} from '@nordcraft/core'
import { ApiMethod, ToddleApiV2, valueFormula } from '@nordcraft/core'
import { processComponentApis } from '@nordcraft/ssr'
import { beforeEach, describe, expect, it, spyOn } from 'bun:test'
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

  it('should evaluate plain v2 ApiRequest objects from processComponentApis and skip legacy APIs', async () => {
    const nowSpy = spyOn(Date, 'now').mockReturnValue(1_700_000_000_000)
    try {
      const getPostsApi: ApiRequest = {
        name: 'getPosts',
        version: 2,
        type: 'http',
        url: valueFormula('https://example.com/posts'),
        method: ApiMethod.GET,
        inputs: {},
        autoFetch: valueFormula(true),
        server: {
          ssr: {
            enabled: { formula: valueFormula(true) },
          },
        },
      }
      const getAuthorApi: ApiRequest = {
        name: 'getAuthor',
        version: 2,
        type: 'http',
        url: valueFormula('https://example.com/authors'),
        queryParams: {
          authorId: {
            formula: {
              type: 'path',
              path: ['Apis', 'getPosts', 'data', 'authorId'],
            },
          },
        },
        method: ApiMethod.GET,
        inputs: {},
        autoFetch: valueFormula(true),
        server: {
          ssr: {
            enabled: { formula: valueFormula(true) },
          },
        },
      }
      const legacyApi: LegacyComponentAPI = {
        name: 'legacyApi',
        type: 'REST',
        url: valueFormula('https://example.com/legacy'),
        method: 'GET',
        autoFetch: valueFormula(true),
      }
      const rawComponent: Component = {
        name: 'HomePage',
        nodes: {},
        apis: {
          getPosts: getPostsApi,
          getAuthor: getAuthorApi,
          legacyApi,
        },
      }
      const processedComponent = processComponentApis(rawComponent, {
        components: { HomePage: rawComponent },
      })

      const { formulaContext, data } = createTestFormulaContext()
      const fetchedUrls: string[] = []
      const apiCache: Record<string, ApiStatus> = {}

      spyFetch.mockImplementation(
        Object.assign(
          async (input: Request | string | URL) => {
            const url = input instanceof Request ? input.url : String(input)
            fetchedUrls.push(url)
            if (url === 'https://example.com/posts') {
              return new Response(JSON.stringify({ authorId: 'author-42' }), {
                status: 200,
                headers: { 'content-type': 'application/json' },
              })
            }
            if (url === 'https://example.com/authors?authorId=author-42') {
              return new Response(JSON.stringify({ name: 'Ada' }), {
                status: 200,
                headers: { 'content-type': 'application/json' },
              })
            }
            return new Response('Not Found', { status: 404 })
          },
          { preconnect: () => {} },
        ),
      )

      const result = await evaluateComponentApis({
        component: processedComponent,
        formulaContext,
        data,
        req: new Request('http://localhost:3000'),
        apiCache,
        updateApiCache: (key, value) => {
          apiCache[key] = value
        },
      })

      const expectedPostsStatus: ApiStatus = {
        data: { authorId: 'author-42' },
        isLoading: false,
        error: null,
        response: {
          status: 200,
          headers: { 'content-type': 'application/json' },
          performance: {
            requestStart: 1_700_000_000_000,
            responseStart: 1_700_000_000_000,
            responseEnd: 1_700_000_000_000,
          },
        },
      }
      const expectedAuthorStatus: ApiStatus = {
        data: { name: 'Ada' },
        isLoading: false,
        error: null,
        response: {
          status: 200,
          headers: { 'content-type': 'application/json' },
          performance: {
            requestStart: 1_700_000_000_000,
            responseStart: 1_700_000_000_000,
            responseEnd: 1_700_000_000_000,
          },
        },
      }

      expect({
        fetchedUrls,
        result,
        cachedValues: Object.values(apiCache),
      }).toEqual({
        fetchedUrls: [
          'https://example.com/posts',
          'https://example.com/authors?authorId=author-42',
        ],
        result: {
          getPosts: expectedPostsStatus,
          getAuthor: expectedAuthorStatus,
        },
        cachedValues: [expectedPostsStatus, expectedAuthorStatus],
      })
    } finally {
      nowSpy.mockRestore()
    }
  })

  it('should evaluate plain v2 ApiRequest objects even when dependsOn is undefined', async () => {
    const nowSpy = spyOn(Date, 'now').mockReturnValue(1_700_000_000_000)
    try {
      const plainApi: ApiRequest = {
        name: 'getPosts',
        version: 2,
        type: 'http',
        url: valueFormula('https://example.com/posts'),
        method: ApiMethod.GET,
        inputs: {},
        autoFetch: valueFormula(true),
        server: {
          ssr: {
            enabled: { formula: valueFormula(true) },
          },
        },
      }
      const component: Component = {
        name: 'HomePage',
        nodes: {},
        apis: {
          getPosts: plainApi,
        },
      }
      const { formulaContext, data } = createTestFormulaContext()

      spyFetch.mockImplementation(
        Object.assign(
          async () =>
            new Response(JSON.stringify({ ok: true }), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            }),
          { preconnect: () => {} },
        ),
      )

      const result = await evaluateComponentApis({
        component,
        formulaContext,
        data,
        req: new Request('http://localhost:3000'),
        apiCache: {},
        updateApiCache: () => {},
      })

      expect(result).toEqual({
        getPosts: {
          data: { ok: true },
          isLoading: false,
          error: null,
          response: {
            status: 200,
            headers: { 'content-type': 'application/json' },
            performance: {
              requestStart: 1_700_000_000_000,
              responseStart: 1_700_000_000_000,
              responseEnd: 1_700_000_000_000,
            },
          },
        },
      })
    } finally {
      nowSpy.mockRestore()
    }
  })
})

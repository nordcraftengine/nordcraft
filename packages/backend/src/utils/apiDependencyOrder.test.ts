import type {
  ApiStatus,
  Component,
  ComponentData,
  FormulaContext,
  ToddleServerEnv,
} from '@nordcraft/core'
import { ApiMethod, ToddleApiV2, valueFormula } from '@nordcraft/core'
import { afterEach, describe, expect, spyOn, test } from 'bun:test'
import { evaluateComponentApis } from './api'

const createTestFormulaContext = (): {
  formulaContext: FormulaContext
  data: ComponentData
} => {
  const data: ComponentData = {
    Attributes: {},
    Variables: {},
    Apis: {},
    Location: {
      page: '/',
      path: '/',
      params: {},
      query: {},
      hash: '',
    },
  }

  const env = {
    branchName: 'main',
    isServer: true,
    request: {
      headers: {},
      cookies: {},
      url: 'http://localhost:3000',
    },
    logErrors: false,
  } as ToddleServerEnv

  const formulaContext: FormulaContext = {
    component: {
      name: 'TestComponent',
      nodes: {},
    },
    package: null,
    env,
    toddle: {
      getFormula: () => undefined,
      getCustomFormula: () => undefined,
      errors: [],
    },
  }

  return { formulaContext, data }
}

const createSsrApi = (
  name: string,
  url: string,
  queryParams?: ConstructorParameters<typeof ToddleApiV2>[0]['queryParams'],
) =>
  new ToddleApiV2(
    {
      name,
      version: 2,
      type: 'http',
      url: valueFormula(url),
      method: ApiMethod.GET,
      inputs: {},
      queryParams,
      autoFetch: valueFormula(true),
      server: {
        ssr: {
          enabled: { formula: valueFormula(true) },
        },
      },
    },
    name,
    {},
  )

describe('evaluateComponentApis dependency ordering', () => {
  let fetchSpy: ReturnType<typeof spyOn<typeof globalThis, 'fetch'>> | undefined
  let nowSpy: ReturnType<typeof spyOn<typeof Date, 'now'>> | undefined

  afterEach(() => {
    fetchSpy?.mockRestore()
    nowSpy?.mockRestore()
  })

  test('fetches dependent APIs after their dependencies even when key order is [C -> B, D -> A, B -> A, A]', async () => {
    nowSpy = spyOn(Date, 'now').mockReturnValue(1_700_000_000_000)

    const apiC = createSsrApi('C', 'https://example.com/c', {
      id: {
        formula: {
          type: 'path',
          path: ['Apis', 'B', 'data', 'cId'],
        },
      },
    })
    const apiD = createSsrApi('D', 'https://example.com/d', {
      id: {
        formula: {
          type: 'path',
          path: ['Apis', 'A', 'data', 'dId'],
        },
      },
    })
    const apiB = createSsrApi('B', 'https://example.com/b', {
      id: {
        formula: {
          type: 'path',
          path: ['Apis', 'A', 'data', 'bId'],
        },
      },
    })
    const apiA = createSsrApi('A', 'https://example.com/a')

    const component: Component = {
      name: 'TestComponent',
      nodes: {},
      apis: {
        C: apiC,
        D: apiD,
        B: apiB,
        A: apiA,
      },
    }

    const fetchedUrls: string[] = []
    fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(
      Object.assign(
        async (input: Request | string | URL) => {
          const url = input instanceof Request ? input.url : String(input)
          fetchedUrls.push(url)
          if (url === 'https://example.com/a') {
            return new Response(JSON.stringify({ bId: 'b-1', dId: 'd-1' }), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            })
          }
          if (url === 'https://example.com/d?id=d-1') {
            return new Response(JSON.stringify({ ok: 'd' }), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            })
          }
          if (url === 'https://example.com/b?id=b-1') {
            return new Response(JSON.stringify({ cId: 'c-1' }), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            })
          }
          if (url === 'https://example.com/c?id=c-1') {
            return new Response(JSON.stringify({ ok: 'c' }), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            })
          }
          return new Response('Not Found', { status: 404 })
        },
        { preconnect: () => {} },
      ),
    )

    const { formulaContext, data } = createTestFormulaContext()
    const apiCache: Record<string, ApiStatus> = {}

    const result = await evaluateComponentApis({
      component,
      formulaContext,
      data,
      req: new Request('http://localhost:3000'),
      apiCache,
      updateApiCache: (key, value) => {
        apiCache[key] = value
      },
    })

    const expectedPerformance = {
      requestStart: 1_700_000_000_000,
      responseStart: 1_700_000_000_000,
      responseEnd: 1_700_000_000_000,
    }

    expect({
      fetchedUrls,
      result,
    }).toEqual({
      fetchedUrls: [
        'https://example.com/a',
        'https://example.com/b?id=b-1',
        'https://example.com/c?id=c-1',
        'https://example.com/d?id=d-1',
      ],
      result: {
        A: {
          data: { bId: 'b-1', dId: 'd-1' },
          isLoading: false,
          error: null,
          response: {
            status: 200,
            headers: { 'content-type': 'application/json' },
            performance: expectedPerformance,
          },
        },
        D: {
          data: { ok: 'd' },
          isLoading: false,
          error: null,
          response: {
            status: 200,
            headers: { 'content-type': 'application/json' },
            performance: expectedPerformance,
          },
        },
        B: {
          data: { cId: 'c-1' },
          isLoading: false,
          error: null,
          response: {
            status: 200,
            headers: { 'content-type': 'application/json' },
            performance: expectedPerformance,
          },
        },
        C: {
          data: { ok: 'c' },
          isLoading: false,
          error: null,
          response: {
            status: 200,
            headers: { 'content-type': 'application/json' },
            performance: expectedPerformance,
          },
        },
      },
    })
  })
})

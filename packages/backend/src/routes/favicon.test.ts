import { getConnInfo } from '@hono/bun'
import { valueFormula } from '@nordcraft/core'
import type { ProjectFiles, Routes, ToddleProject } from '@nordcraft/ssr'
import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test'
import { getApp } from '../app'

const createProject = (): ToddleProject => ({
  id: 'proj-1',
  name: 'Test Project',
  short_id: 'test_project',
  type: 'app',
})

const createRoutes = (): Routes => ({
  pages: {},
  routes: {},
})

const createTestApp = (config?: ProjectFiles['config']) =>
  getApp({
    getConnInfo,
    fileLoaders: [
      async (c, next) => {
        c.set('routes', createRoutes())
        c.set('project', createProject())
        c.set('config', config)
        return next()
      },
    ],
    pageLoader: {
      loader: () => undefined,
      urls: {
        pageStylesheetUrl: (name) => `/.toddle/stylesheet/${name}.css`,
        customCodeUrl: (name) => `/.toddle/custom-code/${name}.js`,
        pageComponentsUrl: (name) => `/.toddle/components/${name}.json`,
      },
    },
  })

describe('favicon route', () => {
  const fetchedUrls: string[] = []
  let mockResponse: Response
  let fetchSpy: ReturnType<typeof spyOn<typeof globalThis, 'fetch'>> | undefined

  beforeEach(() => {
    fetchedUrls.length = 0
    mockResponse = new Response('png-bytes', {
      status: 200,
      headers: { 'content-type': 'image/png' },
    })
    fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(
      Object.assign(
        async (input: Request | string | URL) => {
          const url = input instanceof Request ? input.url : String(input)
          fetchedUrls.push(url)
          return mockResponse.clone()
        },
        { preconnect: () => {} },
      ),
    )
  })

  afterEach(() => {
    fetchSpy?.mockRestore()
  })

  it('fetches Cloudflare Images icons from imagedelivery.net instead of same-origin /cdn-cgi/imagedelivery/', async () => {
    const relativeApp = createTestApp({
      meta: {
        icon: {
          formula: valueFormula(
            '/cdn-cgi/imagedelivery/ZIty0Vhmkm0nD-fBKJrTZQ/nordcraft:favicon.png/16',
          ),
        },
      },
    })
    const absoluteApp = createTestApp({
      meta: {
        icon: {
          formula: valueFormula(
            'https://docs.nordcraft.com/cdn-cgi/imagedelivery/ZIty0Vhmkm0nD-fBKJrTZQ/docs:favicon.webp/48',
          ),
        },
      },
    })

    const relativeRes = await relativeApp.request(
      'https://nordcraft.com/favicon.ico',
    )
    const absoluteRes = await absoluteApp.request(
      'https://docs.nordcraft.com/favicon.ico',
    )

    expect({
      fetchedUrls,
      relative: {
        status: relativeRes.status,
        contentType: relativeRes.headers.get('content-type'),
        cacheControl: relativeRes.headers.get('cache-control'),
        body: await relativeRes.text(),
      },
      absolute: {
        status: absoluteRes.status,
        contentType: absoluteRes.headers.get('content-type'),
        cacheControl: absoluteRes.headers.get('cache-control'),
        body: await absoluteRes.text(),
      },
    }).toEqual({
      fetchedUrls: [
        'https://imagedelivery.net/ZIty0Vhmkm0nD-fBKJrTZQ/nordcraft:favicon.png/16',
        'https://imagedelivery.net/ZIty0Vhmkm0nD-fBKJrTZQ/docs:favicon.webp/48',
      ],
      relative: {
        status: 200,
        contentType: 'image/png',
        cacheControl: 'public, max-age=3600',
        body: 'png-bytes',
      },
      absolute: {
        status: 200,
        contentType: 'image/png',
        cacheControl: 'public, max-age=3600',
        body: 'png-bytes',
      },
    })
  })

  it('fetches non-Cloudflare icon URLs unchanged and returns 404 image/x-icon on missing or failed icon', async () => {
    const externalApp = createTestApp({
      meta: {
        icon: {
          formula: valueFormula('https://cdn.example.com/icon.svg'),
        },
      },
    })
    const missingIconApp = createTestApp({})

    const externalRes = await externalApp.request(
      'https://example.com/favicon.ico',
    )
    mockResponse = new Response(null, { status: 404 })
    const failedRes = await externalApp.request(
      'https://example.com/favicon.ico',
    )
    const missingRes = await missingIconApp.request(
      'https://example.com/favicon.ico',
    )

    expect({
      fetchedUrls,
      external: {
        status: externalRes.status,
        contentType: externalRes.headers.get('content-type'),
        cacheControl: externalRes.headers.get('cache-control'),
        body: await externalRes.text(),
      },
      failed: {
        status: failedRes.status,
        contentType: failedRes.headers.get('content-type'),
        body: await failedRes.text(),
      },
      missing: {
        status: missingRes.status,
        contentType: missingRes.headers.get('content-type'),
        body: await missingRes.text(),
      },
    }).toEqual({
      fetchedUrls: [
        'https://cdn.example.com/icon.svg',
        'https://cdn.example.com/icon.svg',
      ],
      external: {
        status: 200,
        contentType: 'image/png',
        cacheControl: 'public, max-age=3600',
        body: 'png-bytes',
      },
      failed: {
        status: 404,
        contentType: 'image/x-icon',
        body: '',
      },
      missing: {
        status: 404,
        contentType: 'image/x-icon',
        body: '',
      },
    })
  })
})

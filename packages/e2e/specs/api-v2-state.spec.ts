import type { PageStateData } from '@nordcraft/core/dist/index'
import { PAGE_STATE_SCRIPT_ID, requestHash } from '@nordcraft/core/dist/index'
import { expect, test } from '@playwright/test'
import {
  API_RESPONSE_ITEMS,
  FIXTURE_ROUTES_ENV,
  SSR_API_FILES_PATH,
} from '../fixtures/constants'
import { openFixture } from './open-fixture'

test.describe('API v2 state', () => {
  test('auto-fetches when the autoFetch formula becomes true', async ({
    page,
  }) => {
    await openFixture(page, 'api-state')

    await expect(page.getByTestId('files')).toHaveText('null')

    const responsePromise = page.waitForResponse((response) =>
      response.url().endsWith('/api/files'),
    )
    await page.getByTestId('start-fetch').click()
    const response = await responsePromise

    expect(response.ok()).toBe(true)
    await expect(page.getByTestId('files')).toHaveText('file1.json,file2.json')
  })

  test('onCompleted actions read the latest component state', async ({
    page,
  }) => {
    const requestPromise = page.waitForRequest((request) =>
      request.url().endsWith('/api/files'),
    )
    await openFixture(page, 'api-state-in-flight')
    await requestPromise

    // Update a variable while the API request is still in flight
    await page.getByTestId('update-other').click()

    await expect(page.getByTestId('combined-files')).toHaveText(
      'file1.json,file2.json',
    )
    await expect(page.getByTestId('combined-other')).toHaveText(
      'updated-while-in-flight',
    )
  })

  test('serializes SSR API responses into page state and hydrates without refetching', async ({
    page,
    baseURL,
  }) => {
    const usesFixtureRoutes = process.env[FIXTURE_ROUTES_ENV] === '1'
    const fixturePath = usesFixtureRoutes
      ? '/api-state-ssr'
      : '/?fixture=api-state-ssr'

    const ssrResponse = await page.request.get(fixturePath)
    const ssrHtml = await ssrResponse.text()
    const stateMatch = ssrHtml.match(
      new RegExp(
        `<script[^>]*id="${PAGE_STATE_SCRIPT_ID}"[^>]*>([\\s\\S]*?)<\\/script>`,
      ),
    )
    const parsedState = stateMatch?.[1]
      ? (JSON.parse(stateMatch[1]) as PageStateData)
      : null
    const expectedCacheKey = String(
      requestHash(new URL(SSR_API_FILES_PATH, baseURL), {
        method: 'GET',
        headers: new Headers(),
      }),
    )
    const ssrApiEntry = parsedState?.pageState.Apis?.[expectedCacheKey]

    const clientApiRequests: string[] = []
    page.on('request', (request) => {
      if (request.url().includes(SSR_API_FILES_PATH)) {
        clientApiRequests.push(request.url())
      }
    })

    await openFixture(page, 'api-state-ssr')
    const hydratedFilesText = await page.getByTestId('files').textContent()
    const hydratedApiEntry = await page.evaluate(
      (cacheKey) => window.__toddle?.pageState?.Apis?.[cacheKey] ?? null,
      expectedCacheKey,
    )

    expect({
      ssrStatus: ssrResponse.status(),
      ssrHtmlContainsItems: ssrHtml.includes(API_RESPONSE_ITEMS.join(',')),
      ssrApiKeys: Object.keys(parsedState?.pageState.Apis ?? {}),
      ssrApiData: ssrApiEntry?.data ?? null,
      ssrApiIsLoading: ssrApiEntry?.isLoading ?? null,
      ssrApiError: ssrApiEntry?.error ?? null,
      ssrApiStatus: ssrApiEntry?.response?.status ?? null,
      hydratedFilesText,
      hydratedApiData: hydratedApiEntry?.data ?? null,
      clientApiRequests,
    }).toEqual({
      ssrStatus: 200,
      ssrHtmlContainsItems: true,
      ssrApiKeys: [expectedCacheKey],
      ssrApiData: { items: API_RESPONSE_ITEMS },
      ssrApiIsLoading: false,
      ssrApiError: null,
      ssrApiStatus: 200,
      hydratedFilesText: API_RESPONSE_ITEMS.join(','),
      hydratedApiData: { items: API_RESPONSE_ITEMS },
      clientApiRequests: [],
    })
  })
})

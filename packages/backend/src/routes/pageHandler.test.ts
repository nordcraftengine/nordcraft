import { getConnInfo } from '@hono/bun'
import type { FormulaHandlerV2, PageStateData } from '@nordcraft/core'
import { PAGE_STATE_SCRIPT_ID, requestHash } from '@nordcraft/core'
import type {
  ProjectFiles,
  ProjectFilesWithCustomCode,
  ToddleProject,
} from '@nordcraft/ssr'
import { generateComponentFile, splitRoutes } from '@nordcraft/ssr'
import { describe, expect, spyOn, test } from 'bun:test'
import fs from 'node:fs'
import path from 'node:path'
import { getApp } from '../app'

describe('backend SSR template project rendering', () => {
  test('evaluates v2 project JS formulas and serializes SSR API responses from __project__/project.json', async () => {
    const projectJsonPath = path.resolve(
      import.meta.dir,
      '../../__project__/project.json',
    )
    const rawProject = JSON.parse(fs.readFileSync(projectJsonPath, 'utf8')) as {
      files: ProjectFiles
      project: ToddleProject
    }
    const { project, routes, files } = splitRoutes({
      branchName: 'main',
      files: rawProject.files,
      project: rawProject.project,
    })

    const wowApiUrl = 'https://owen-wilson-wow-api.onrender.com/wows/random'
    const wowApiPayload = [
      {
        movie: 'Cars',
        year: 2006,
        director: 'John Lasseter',
      },
    ]
    const fetchedUrls: string[] = []
    const nowSpy = spyOn(Date, 'now').mockReturnValue(1_700_000_000_000)
    const fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(
      Object.assign(
        async (input: Request | string | URL) => {
          const url = input instanceof Request ? input.url : String(input)
          fetchedUrls.push(url)
          if (url === wowApiUrl) {
            return new Response(JSON.stringify(wowApiPayload), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            })
          }
          return new Response('Not Found', { status: 404 })
        },
        { preconnect: () => {} },
      ),
    )

    const tempDir = fs.mkdtempSync(
      path.join(import.meta.dir, '.tmp-component-module-'),
    )
    try {
      const homeFile = files['HomePage']
      if (!homeFile) {
        throw new Error('Expected HomePage in splitRoutes output')
      }
      const componentModulePath = path.join(tempDir, 'homepage.mjs')
      fs.writeFileSync(componentModulePath, generateComponentFile(homeFile))
      const loadedHomePage = (await import(componentModulePath))
        .default as ProjectFilesWithCustomCode<FormulaHandlerV2 | string>

      const app = getApp({
        getConnInfo,
        fileLoaders: [
          async (c, next) => {
            c.set('routes', routes)
            c.set('project', project.project)
            c.set('config', project.config)
            return next()
          },
        ],
        pageLoader: {
          loader: ({ name }) =>
            name === 'HomePage' ? loadedHomePage : files[name],
          urls: {
            pageStylesheetUrl: (name) => `/_static/${name}.css`,
            customCodeUrl: (name) => `/_static/cc_${name}.js`,
          },
        },
      })

      const res = await app.request('http://localhost/')
      const html = await res.text()
      const standardFormulaMatch = html.match(
        /<span[^>]*data-node-id="bUkvJ60vvTXHpWTqY-z7g"[^>]*>([^<]*)<\/span>/,
      )
      const jsFormulaMatch = html.match(
        /<span[^>]*data-node-id="lCgA10rmUvQnTvxZqCfjI"[^>]*>([^<]*)<\/span>/,
      )
      const ssrApiMatch = html.match(
        /<span[^>]*data-node-id="wnZL1kvMevNKga0XZwmKE"[^>]*>([^<]*)<\/span>/,
      )
      const stateMatch = html.match(
        new RegExp(
          `<script[^>]*id="${PAGE_STATE_SCRIPT_ID}"[^>]*>([\\s\\S]*?)<\\/script>`,
        ),
      )
      const parsedState = stateMatch?.[1]
        ? (JSON.parse(stateMatch[1]) as PageStateData)
        : null
      const expectedCacheKey = String(
        requestHash(new URL(wowApiUrl), {
          method: 'GET',
          headers: new Headers(),
        }),
      )

      expect({
        status: res.status,
        standardFormulaNodeText: standardFormulaMatch?.[1],
        jsFormulaNodeText: jsFormulaMatch?.[1],
        ssrApiNodeText: ssrApiMatch?.[1],
        fetchedUrls,
        serializedApis: parsedState?.pageState.Apis,
      }).toEqual({
        status: 200,
        standardFormulaNodeText: '42',
        jsFormulaNodeText: '24',
        ssrApiNodeText: 'Cars from 2006 (John Lasseter)',
        fetchedUrls: [wowApiUrl],
        serializedApis: {
          [expectedCacheKey]: {
            data: wowApiPayload,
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
        },
      })
    } finally {
      fetchSpy.mockRestore()
      nowSpy.mockRestore()
      fs.rmSync(tempDir, { recursive: true, force: true })
    }
  })
})

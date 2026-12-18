import { HeadTagTypes, valueFormula, type PageComponent } from '@nordcraft/core'
import type { ProjectFiles, ToddleProject } from '@nordcraft/ssr'
import { describe, expect, test } from 'bun:test'
import previewApp from './preview.index'

const createPage = ({
  name,
  path,
  withIndexFollowRobots = false,
}: {
  name: string
  path: PageComponent['route']['path']
  withIndexFollowRobots?: boolean
}): PageComponent => ({
  name,
  route: {
    path,
    query: {},
    info: withIndexFollowRobots
      ? {
          meta: {
            customRobots: {
              tag: HeadTagTypes.Meta,
              attrs: {
                name: valueFormula('robots'),
                content: valueFormula('index, follow'),
              },
            },
          },
        }
      : undefined,
  },
  attributes: {},
  variables: {},
  formulas: {},
  apis: {},
  events: [],
  nodes: {
    root: {
      type: 'element',
      tag: 'div',
      attrs: {},
      style: {},
      events: {},
      classes: {},
      children: [],
    },
  },
})

describe('preview runtime', () => {
  test('adds default noindex, nofollow robots meta tag on preview pages while preserving custom page robots meta', async () => {
    const project: ToddleProject = {
      id: 'proj-1',
      short_id: 'demo',
      name: 'Demo',
      type: 'app',
    }
    const files: ProjectFiles = {
      components: {
        Home: createPage({
          name: 'Home',
          path: [],
        }),
        CustomRobots: createPage({
          name: 'CustomRobots',
          path: [{ type: 'static', name: 'custom-robots' }],
          withIndexFollowRobots: true,
        }),
        '404': createPage({
          name: '404',
          path: [{ type: 'static', name: '404' }],
        }),
      },
      formulas: {},
      actions: {},
      packages: {},
      themes: {},
    }
    const env = {
      PROJECT_SHORT_ID: 'demo',
      BRANCH_NAME: 'feature-preview',
      BRANCH_STATE: {
        idFromName: (name: string) => name,
        get: () => ({
          getFiles: async () => ({ project, files }),
        }),
      },
    }

    const homeRes = await previewApp.fetch(
      new Request('https://feature-preview-demo.nordcraft.site/'),
      env as never,
    )
    const homeHtml = await homeRes.text()
    const customRes = await previewApp.fetch(
      new Request('https://feature-preview-demo.nordcraft.site/custom-robots'),
      env as never,
    )
    const customHtml = await customRes.text()
    const notFoundRes = await previewApp.fetch(
      new Request('https://feature-preview-demo.nordcraft.site/does-not-exist'),
      env as never,
    )
    const notFoundHtml = await notFoundRes.text()
    const faviconRes = await previewApp.fetch(
      new Request('https://feature-preview-demo.nordcraft.site/favicon.ico'),
      env as never,
    )

    expect({
      homeStatus: homeRes.status,
      homeRobotsTags: homeHtml.match(/<meta[^>]*name="robots"[^>]*>/gi) ?? [],
      customStatus: customRes.status,
      customRobotsTags:
        customHtml.match(/<meta[^>]*name="robots"[^>]*>/gi) ?? [],
      notFoundStatus: notFoundRes.status,
      notFoundRobotsTags:
        notFoundHtml.match(/<meta[^>]*name="robots"[^>]*>/gi) ?? [],
      favicon: {
        status: faviconRes.status,
        contentType: faviconRes.headers.get('content-type'),
        cacheControl: faviconRes.headers.get('cache-control'),
        body: await faviconRes.text(),
      },
    }).toEqual({
      homeStatus: 200,
      homeRobotsTags: ['<meta name="robots" content="noindex, nofollow" />'],
      customStatus: 200,
      customRobotsTags: [
        '<meta data-toddle-id="customRobots" name="robots" content="index, follow" />',
      ],
      notFoundStatus: 404,
      notFoundRobotsTags: [
        '<meta name="robots" content="noindex, nofollow" />',
      ],
      favicon: {
        status: 404,
        contentType: 'image/x-icon',
        cacheControl: null,
        body: '',
      },
    })
  })
})

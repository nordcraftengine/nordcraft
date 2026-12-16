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
  test('sets noindex, nofollow robots meta tag on preview page and 404 page responses', async () => {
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
    const notFoundRes = await previewApp.fetch(
      new Request('https://feature-preview-demo.nordcraft.site/does-not-exist'),
      env as never,
    )
    const notFoundHtml = await notFoundRes.text()

    expect({
      homeStatus: homeRes.status,
      homeRobotsTags: homeHtml.match(/<meta[^>]*name="robots"[^>]*>/g) ?? [],
      notFoundStatus: notFoundRes.status,
      notFoundRobotsTags:
        notFoundHtml.match(/<meta[^>]*name="robots"[^>]*>/g) ?? [],
    }).toEqual({
      homeStatus: 200,
      homeRobotsTags: ['<meta name="robots" content="noindex, nofollow" />'],
      notFoundStatus: 404,
      notFoundRobotsTags: [
        '<meta name="robots" content="noindex, nofollow" />',
      ],
    })
  })
})

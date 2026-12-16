import { getConnInfo } from '@hono/bun'
import type { PageComponent } from '@nordcraft/core'
import {
  splitRoutes,
  type ProjectFiles,
  type ToddleProject,
} from '@nordcraft/ssr'
import { afterEach, describe, expect, spyOn, test } from 'bun:test'
import { Hono } from 'hono'
import { timing } from 'hono/timing'
import type { HonoEnv, HonoProject } from '../hono'
import { getApp } from './app'
import * as jsLoader from './middleware/jsLoader'
import { loadProjectInfo } from './middleware/projectInfo'

const createPage = (
  name: string,
  path: PageComponent['route']['path'],
): PageComponent => ({
  name,
  route: { path, query: {} },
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

const createFixture = () => {
  const project: ToddleProject = {
    id: 'proj-1',
    short_id: 'demo',
    name: 'Demo',
    type: 'app',
  }
  const files: ProjectFiles = {
    components: {
      Home: createPage('Home', []),
      '404': createPage('404', [{ type: 'static', name: '404' }]),
    },
    formulas: {},
    actions: {},
    packages: {},
    themes: {},
  }
  return splitRoutes({
    branchName: 'main',
    files,
    project,
  })
}

describe('bodyEndHtml injection', () => {
  let loadJsFileSpy: ReturnType<typeof spyOn> | undefined

  afterEach(() => {
    loadJsFileSpy?.mockRestore()
    loadJsFileSpy = undefined
  })

  test('injects bodyEndHtml from HonoProject context at the bottom of body for pages and 404 pages', async () => {
    const { project, routes, files } = createFixture()
    const brandingHtml =
      '<div class="nordcraft:root"><a href="https://nordcraft.com">Built in Nordcraft</a></div>'

    const app = getApp({
      getConnInfo,
      fileLoaders: [
        async (c, next) => {
          c.set('routes', routes)
          c.set('project', project.project)
          c.set('config', project.config)
          c.set('bodyEndHtml', brandingHtml)
          return next()
        },
      ],
      pageLoader: {
        loader: ({ name }) => files[name],
        urls: {
          pageStylesheetUrl: (name) => `/_static/${name}.css`,
          customCodeUrl: (name) => `/_static/cc_${name}.js`,
        },
      },
    })

    const homeRes = await app.request('http://localhost/')
    const homeHtml = await homeRes.text()
    const notFoundRes = await app.request('http://localhost/missing')
    const notFoundHtml = await notFoundRes.text()
    const homeBody = homeHtml.match(/<body>([\s\S]*?)<\/body>/)?.[1] ?? ''
    const notFoundBody =
      notFoundHtml.match(/<body>([\s\S]*?)<\/body>/)?.[1] ?? ''

    expect({
      homeStatus: homeRes.status,
      homeEndsWithBranding: homeBody.trim().endsWith(brandingHtml),
      notFoundStatus: notFoundRes.status,
      notFoundEndsWithBranding: notFoundBody.trim().endsWith(brandingHtml),
    }).toEqual({
      homeStatus: 200,
      homeEndsWithBranding: true,
      notFoundStatus: 404,
      notFoundEndsWithBranding: true,
    })
  })

  test('supports bodyEndHtml option on getApp and lets HonoProject context override it', async () => {
    const { project, routes, files } = createFixture()
    const defaultHtml = '<div id="default-branding">Default</div>'
    const contextHtml = '<div id="context-branding">Context</div>'

    const appWithOptionOnly = getApp({
      getConnInfo,
      bodyEndHtml: defaultHtml,
      fileLoaders: [
        async (c, next) => {
          c.set('routes', routes)
          c.set('project', project.project)
          c.set('config', project.config)
          return next()
        },
      ],
      pageLoader: {
        loader: ({ name }) => files[name],
        urls: {
          pageStylesheetUrl: (name) => `/_static/${name}.css`,
          customCodeUrl: (name) => `/_static/cc_${name}.js`,
        },
      },
    })

    const appWithOverride = getApp({
      getConnInfo,
      bodyEndHtml: defaultHtml,
      fileLoaders: [
        async (c, next) => {
          c.set('routes', routes)
          c.set('project', project.project)
          c.set('config', project.config)
          c.set('bodyEndHtml', contextHtml)
          return next()
        },
      ],
      pageLoader: {
        loader: ({ name }) => files[name],
        urls: {
          pageStylesheetUrl: (name) => `/_static/${name}.css`,
          customCodeUrl: (name) => `/_static/cc_${name}.js`,
        },
      },
    })

    const optionBody =
      (
        await (await appWithOptionOnly.request('http://localhost/')).text()
      ).match(/<body>([\s\S]*?)<\/body>/)?.[1] ?? ''
    const overrideBody =
      (await (await appWithOverride.request('http://localhost/')).text()).match(
        /<body>([\s\S]*?)<\/body>/,
      )?.[1] ?? ''

    expect({
      optionEndsWithDefault: optionBody.trim().endsWith(defaultHtml),
      overrideEndsWithContext: overrideBody.trim().endsWith(contextHtml),
      overrideContainsDefault: overrideBody.includes(defaultHtml),
    }).toEqual({
      optionEndsWithDefault: true,
      overrideEndsWithContext: true,
      overrideContainsDefault: false,
    })
  })

  test('loadProjectInfo forwards bodyEndHtml from project.js into Hono context', async () => {
    const brandingHtml = '<div class="badge">Built in Nordcraft</div>'
    loadJsFileSpy = spyOn(jsLoader, 'loadJsFile').mockResolvedValue({
      project: {
        id: 'proj-1',
        short_id: 'demo',
        name: 'Demo',
        type: 'app',
      },
      config: undefined,
      bodyEndHtml: brandingHtml,
    })

    const app = new Hono<HonoEnv<HonoProject>>()
    app.use('*', timing())
    app.use('*', loadProjectInfo)
    app.get('/', (c) =>
      c.json({
        shortId: c.var.project.short_id,
        bodyEndHtml: c.var.bodyEndHtml,
      }),
    )

    const res = await app.request('http://localhost/')

    expect({
      status: res.status,
      body: await res.json(),
    }).toEqual({
      status: 200,
      body: {
        shortId: 'demo',
        bodyEndHtml: brandingHtml,
      },
    })
  })
})

import {
  HeadTagTypes,
  valueFormula,
  type FormulaContext,
  type PageComponent,
} from '@nordcraft/core'
import { describe, expect, test } from 'bun:test'
import type { ProjectFiles, ToddleProject } from '../ssr.types'
import { serverEnv } from './formulaContext'
import { getHeadItems, urlWithCacheBuster } from './head'

const createFormulaContext = (component: PageComponent): FormulaContext => ({
  component,
  env: serverEnv({
    branchName: 'feature-1',
    req: new Request('https://feature-1-demo.nordcraft.site/'),
    logErrors: false,
  }),
  package: null,
  toddle: {
    errors: [],
    getCustomFormula: () => undefined,
    getFormula: () => undefined,
  },
})

const createPage = (
  meta?: NonNullable<PageComponent['route']['info']>['meta'],
): PageComponent => ({
  name: 'Home',
  route: {
    path: [],
    query: {},
    info: meta ? { meta } : undefined,
  },
  attributes: {},
  variables: {},
  formulas: {},
  apis: {},
  events: [],
  nodes: {},
})

describe('urlWithCacheBuster', () => {
  test('appends or replaces v query param using URL for relative, absolute, and hash URLs', () => {
    expect({
      unchanged: urlWithCacheBuster('/_static/reset.css'),
      plainUrl: urlWithCacheBuster('/_static/reset.css', 'sha-123'),
      existingQuery: urlWithCacheBuster(
        '/.nordcraft/components/HomePage.js?fixture=basic',
        'sha-123',
      ),
      existingVersion: urlWithCacheBuster(
        '/_static/reset.css?v=old',
        'sha-123',
      ),
      trailingQuestionMark: urlWithCacheBuster(
        '/_static/reset.css?',
        'sha-123',
      ),
      hashFragment: urlWithCacheBuster('/_static/reset.css#section', 'sha-123'),
      absoluteUrl: urlWithCacheBuster(
        'https://cdn.example.com/cc_Home.js?foo=1#top',
        'sha-123',
      ),
      protocolRelativeUrl: urlWithCacheBuster(
        '//cdn.example.com/cc_Home.js?foo=1',
        'sha-123',
      ),
    }).toEqual({
      unchanged: '/_static/reset.css',
      plainUrl: '/_static/reset.css?v=sha-123',
      existingQuery:
        '/.nordcraft/components/HomePage.js?fixture=basic&v=sha-123',
      existingVersion: '/_static/reset.css?v=sha-123',
      trailingQuestionMark: '/_static/reset.css?v=sha-123',
      hashFragment: '/_static/reset.css?v=sha-123#section',
      absoluteUrl: 'https://cdn.example.com/cc_Home.js?foo=1&v=sha-123#top',
      protocolRelativeUrl: '//cdn.example.com/cc_Home.js?foo=1&v=sha-123',
    })
  })
})

describe('getHeadItems noIndex', () => {
  test('adds default noindex, nofollow robots meta tag only when page has no custom robots meta', () => {
    const project: ToddleProject = {
      id: 'proj-1',
      short_id: 'demo',
      name: 'Demo',
      type: 'app',
    }
    const url = new URL('https://feature-1-demo.nordcraft.site/')
    const plainPage = createPage()
    const pageWithRobots = createPage({
      customRobots: {
        tag: HeadTagTypes.Meta,
        index: 10,
        attrs: {
          name: valueFormula('Robots'),
          content: valueFormula('index, follow'),
        },
      },
    })
    const files: ProjectFiles = {
      components: { Home: plainPage },
      formulas: {},
      actions: {},
      packages: {},
      themes: {},
    }

    const defaultPlain = getHeadItems({
      url,
      page: plainPage,
      files,
      project,
      context: createFormulaContext(plainPage),
      data: {},
      themes: {},
      customProperties: [],
    })
    const noIndexPlain = getHeadItems({
      url,
      page: plainPage,
      files,
      project,
      context: createFormulaContext(plainPage),
      data: {},
      themes: {},
      customProperties: [],
      noIndex: true,
    })
    const defaultCustom = getHeadItems({
      url,
      page: pageWithRobots,
      files,
      project,
      context: createFormulaContext(pageWithRobots),
      data: {},
      themes: {},
      customProperties: [],
    })
    const noIndexCustom = getHeadItems({
      url,
      page: pageWithRobots,
      files,
      project,
      context: createFormulaContext(pageWithRobots),
      data: {},
      themes: {},
      customProperties: [],
      noIndex: true,
    })

    const getRobotsEntries = (items: Map<string, string>) =>
      [...items.entries()].filter(
        ([key]) => key.toLowerCase() === 'meta:robots',
      )

    expect({
      defaultPlain: getRobotsEntries(defaultPlain),
      noIndexPlain: getRobotsEntries(noIndexPlain),
      defaultCustom: getRobotsEntries(defaultCustom),
      noIndexCustom: getRobotsEntries(noIndexCustom),
    }).toEqual({
      defaultPlain: [],
      noIndexPlain: [
        ['meta:robots', '<meta name="robots" content="noindex, nofollow" />'],
      ],
      defaultCustom: [
        [
          'meta:Robots',
          '<meta data-toddle-id="customRobots" name="Robots" content="index, follow" />',
        ],
      ],
      noIndexCustom: [
        [
          'meta:Robots',
          '<meta data-toddle-id="customRobots" name="Robots" content="index, follow" />',
        ],
      ],
    })
  })
})

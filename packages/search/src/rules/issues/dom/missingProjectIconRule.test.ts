import { HeadTagTypes, valueFormula, type Component } from '@nordcraft/core'
import { describe, expect, test } from 'bun:test'
import { searchProject } from '../../../searchProject'
import type { IssueResult } from '../../../types'
import { missingProjectIconRule } from './missingProjectIconRule'

const EXPECTED_ISSUE = {
  path: ['config', 'meta', 'icon'],
  code: 'missing project icon',
  category: 'SEO',
  level: 'warning',
  info: {
    title: 'Missing project icon',
    description:
      'This project has no icon configured. Add a project icon in project settings or declare an icon `<link>` tag in the head of every page.',
  },
} satisfies IssueResult

const createComponent = (name: string): Component => ({
  name,
  nodes: {},
  formulas: {},
  apis: {},
  attributes: {},
  variables: {},
})

const createPage = (
  name: string,
  meta?: NonNullable<NonNullable<Component['route']>['info']>['meta'],
): Component => ({
  ...createComponent(name),
  route: {
    path: [],
    query: {},
    info: meta ? { meta } : {},
  },
})

describe('missingProjectIconRule', () => {
  test('flags a warning when a project has at least one page and no project icon', () => {
    const missingConfig = Array.from(
      searchProject({
        files: {
          formulas: {},
          components: {
            Home: createPage('Home'),
          },
        },
        rules: [missingProjectIconRule],
      }),
    )
    const emptyIcon = Array.from(
      searchProject({
        files: {
          formulas: {},
          config: {
            meta: {
              icon: { formula: valueFormula('') },
            },
          },
          components: {
            Home: createPage('Home'),
          },
        },
        rules: [missingProjectIconRule],
      }),
    )
    const whitespaceIcon = Array.from(
      searchProject({
        files: {
          formulas: {},
          config: {
            meta: {
              icon: { formula: valueFormula('   ') },
            },
          },
          components: {
            Home: createPage('Home'),
          },
        },
        rules: [missingProjectIconRule],
      }),
    )
    const nullIcon = Array.from(
      searchProject({
        files: {
          formulas: {},
          config: {
            meta: {
              icon: { formula: valueFormula(null) },
            },
          },
          components: {
            Home: createPage('Home'),
          },
        },
        rules: [missingProjectIconRule],
      }),
    )

    expect({
      missingConfig,
      emptyIcon,
      whitespaceIcon,
      nullIcon,
    }).toEqual({
      missingConfig: [EXPECTED_ISSUE],
      emptyIcon: [EXPECTED_ISSUE],
      whitespaceIcon: [EXPECTED_ISSUE],
      nullIcon: [EXPECTED_ISSUE],
    })
  })

  test('does not flag projects without any pages declared', () => {
    const emptyProject = Array.from(
      searchProject({
        files: {
          formulas: {},
          components: {},
        },
        rules: [missingProjectIconRule],
      }),
    )
    const componentOnlyProject = Array.from(
      searchProject({
        files: {
          formulas: {},
          components: {
            Button: createComponent('Button'),
            Card: createComponent('Card'),
          },
        },
        rules: [missingProjectIconRule],
      }),
    )

    expect({
      emptyProject,
      componentOnlyProject,
    }).toEqual({
      emptyProject: [],
      componentOnlyProject: [],
    })
  })

  test('does not flag when project config declares an icon', () => {
    const valueIcon = Array.from(
      searchProject({
        files: {
          formulas: {},
          config: {
            meta: {
              icon: {
                formula: valueFormula(
                  '/cdn-cgi/imagedelivery/account/my-icon/32',
                ),
              },
            },
          },
          components: {
            Home: createPage('Home'),
          },
        },
        rules: [missingProjectIconRule],
      }),
    )
    const dynamicIcon = Array.from(
      searchProject({
        files: {
          formulas: {},
          config: {
            meta: {
              icon: {
                formula: { type: 'path', path: ['Attributes', 'icon'] },
              },
            },
          },
          components: {
            Home: createPage('Home'),
          },
        },
        rules: [missingProjectIconRule],
      }),
    )

    expect({
      valueIcon,
      dynamicIcon,
    }).toEqual({
      valueIcon: [],
      dynamicIcon: [],
    })
  })

  test('does not flag when all pages have a link meta tag with a value formula declaring an icon', () => {
    const problems = Array.from(
      searchProject({
        files: {
          formulas: {},
          components: {
            Button: createComponent('Button'),
            Home: createPage('Home', {
              favicon: {
                tag: HeadTagTypes.Link,
                attrs: {
                  rel: valueFormula('icon'),
                  href: valueFormula('https://example.com/favicon.png'),
                },
              },
            }),
            About: createPage('About', {
              shortcutIcon: {
                tag: HeadTagTypes.Link,
                attrs: {
                  REL: valueFormula('Shortcut Icon'),
                  HREF: valueFormula('/assets/icon.ico'),
                },
              },
            }),
            Contact: createPage('Contact', {
              appleIcon: {
                tag: HeadTagTypes.Link,
                attrs: {
                  rel: valueFormula('apple-touch-icon'),
                  href: { type: 'path', path: ['Variables', 'iconUrl'] },
                },
              },
            }),
            Mask: createPage('Mask', {
              maskIcon: {
                tag: HeadTagTypes.Link,
                attrs: {
                  rel: valueFormula('mask-icon'),
                  href: valueFormula('/safari-pinned-tab.svg'),
                },
              },
            }),
          },
        },
        rules: [missingProjectIconRule],
      }),
    )

    expect(problems).toEqual([])
  })

  test('flags a warning when only some pages declare an icon meta tag', () => {
    const problems = Array.from(
      searchProject({
        files: {
          formulas: {},
          components: {
            Home: createPage('Home', {
              favicon: {
                tag: HeadTagTypes.Link,
                attrs: {
                  rel: valueFormula('icon'),
                  href: valueFormula('/favicon.png'),
                },
              },
            }),
            About: createPage('About'),
          },
        },
        rules: [missingProjectIconRule],
      }),
    )

    expect(problems).toEqual([EXPECTED_ISSUE])
  })

  test('flags a warning when page icon meta tags are invalid, non-value rel, disabled, or missing href', () => {
    const nonValueRel = Array.from(
      searchProject({
        files: {
          formulas: {},
          components: {
            Home: createPage('Home', {
              favicon: {
                tag: HeadTagTypes.Link,
                attrs: {
                  rel: { type: 'path', path: ['Variables', 'rel'] },
                  href: valueFormula('/favicon.png'),
                },
              },
            }),
          },
        },
        rules: [missingProjectIconRule],
      }),
    )
    const nonIconRel = Array.from(
      searchProject({
        files: {
          formulas: {},
          components: {
            Home: createPage('Home', {
              stylesheet: {
                tag: HeadTagTypes.Link,
                attrs: {
                  rel: valueFormula('stylesheet'),
                  href: valueFormula('/styles.css'),
                },
              },
            }),
          },
        },
        rules: [missingProjectIconRule],
      }),
    )
    const missingHref = Array.from(
      searchProject({
        files: {
          formulas: {},
          components: {
            Home: createPage('Home', {
              favicon: {
                tag: HeadTagTypes.Link,
                attrs: {
                  rel: valueFormula('icon'),
                },
              },
            }),
          },
        },
        rules: [missingProjectIconRule],
      }),
    )
    const emptyHref = Array.from(
      searchProject({
        files: {
          formulas: {},
          components: {
            Home: createPage('Home', {
              favicon: {
                tag: HeadTagTypes.Link,
                attrs: {
                  rel: valueFormula('icon'),
                  href: valueFormula('  '),
                },
              },
            }),
          },
        },
        rules: [missingProjectIconRule],
      }),
    )
    const disabledIcon = Array.from(
      searchProject({
        files: {
          formulas: {},
          components: {
            Home: createPage('Home', {
              favicon: {
                tag: HeadTagTypes.Link,
                enabled: valueFormula(false),
                attrs: {
                  rel: valueFormula('icon'),
                  href: valueFormula('/favicon.png'),
                },
              },
            }),
          },
        },
        rules: [missingProjectIconRule],
      }),
    )
    const wrongTag = Array.from(
      searchProject({
        files: {
          formulas: {},
          components: {
            Home: createPage('Home', {
              favicon: {
                tag: HeadTagTypes.Meta,
                attrs: {
                  rel: valueFormula('icon'),
                  href: valueFormula('/favicon.png'),
                },
              },
            }),
          },
        },
        rules: [missingProjectIconRule],
      }),
    )

    expect({
      nonValueRel,
      nonIconRel,
      missingHref,
      emptyHref,
      disabledIcon,
      wrongTag,
    }).toEqual({
      nonValueRel: [EXPECTED_ISSUE],
      nonIconRel: [EXPECTED_ISSUE],
      missingHref: [EXPECTED_ISSUE],
      emptyHref: [EXPECTED_ISSUE],
      disabledIcon: [EXPECTED_ISSUE],
      wrongTag: [EXPECTED_ISSUE],
    })
  })
})

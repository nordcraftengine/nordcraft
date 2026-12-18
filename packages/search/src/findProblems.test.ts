import type { ProjectFiles } from '@nordcraft/ssr'
import { describe, expect, test } from 'bun:test'
import { findProblems } from './findProblems'
import { ISSUE_RULES } from './rules/issues/issueRules.index'
import type { FindProblemsResponse, IssueResult } from './types'

describe('findProblems fixes', () => {
  test('embeds fix message and scopes for single-fix issues and omits fixes for non-fixable issues', () => {
    const files: ProjectFiles = {
      themes: {
        Default: {
          fonts: [],
          propertyDefinitions: {},
        },
      },
      formulas: {},
      components: {
        Page: {
          name: 'Page',
          route: {
            path: [],
            query: {},
            info: {
              title: { formula: { type: 'value', value: 'Home' } },
              description: { formula: { type: 'value', value: 'Home page' } },
            },
          },
          nodes: {
            root: {
              tag: 'div',
              type: 'element',
              attrs: {},
              style: {
                'max-width': 'calc(NOT VALID',
              },
              events: {},
              classes: {},
              children: ['img'],
            },
            img: {
              tag: 'img',
              type: 'element',
              attrs: {
                src: { type: 'value', value: '/logo.png' },
                alt: { type: 'value', value: 'Logo' },
              },
              style: {},
              events: {},
              classes: {},
              children: [],
            },
          },
          formulas: {},
          apis: {},
          attributes: {},
          variables: {},
        },
      },
    }

    const responses: FindProblemsResponse[] = []
    findProblems(
      {
        id: 'test-1',
        files,
        options: {
          batchSize: 'all',
        },
      },
      (response) => {
        responses.push(response)
      },
    )

    expect(structuredClone(responses)).toEqual([
      {
        id: 'test-1',
        results: [
          {
            path: ['components', 'Page', 'nodes', 'root', 'style', 'max-width'],
            code: 'invalid style syntax',
            category: 'Quality',
            level: 'error',
            info: {
              title: 'Invalid style declaration',
              description:
                'The style declaration for the property "max-width" is invalid. This can lead to unforeseen styling behavior across other elements. Please fix the style declaration or remove it.',
            },
            details: {
              property: 'max-width',
            },
            fixes: [
              {
                type: 'delete-style-property',
                message: 'Delete the style property',
                scopes: ['instance', 'component', 'project'],
              },
            ],
          } satisfies IssueResult,
          {
            path: ['components', 'Page', 'nodes', 'img'],
            code: 'image without dimension',
            category: 'Performance',
            level: 'warning',
            info: {
              title: 'Image dimension missing',
              description: `**Image elements** should have explicit width and height to prevent layout shifts.\n[Learn more](https://web.dev/articles/serve-images-with-correct-dimensions#avoid_layout_shifts_by_specifying_dimensions)`,
            },
          } satisfies IssueResult,
          {
            path: ['config', 'meta', 'icon'],
            code: 'missing project icon',
            category: 'SEO',
            level: 'warning',
            info: {
              title: 'Missing project icon',
              description:
                'This project has no icon configured. Add a project icon in project settings or declare an icon `<link>` tag in the head of every page.',
            },
          } satisfies IssueResult,
        ],
      },
    ])
  })

  test('embeds fix message and scopes for all fixes on multi-fix issues with distinct scopes', () => {
    const files: ProjectFiles = {
      themes: {
        Default: {
          fonts: [],
          propertyDefinitions: {},
        },
      },
      formulas: {},
      components: {
        Page: {
          name: 'Page',
          route: {
            path: [],
            query: {},
            info: {
              title: { formula: { type: 'value', value: 'Home' } },
              description: { formula: { type: 'value', value: 'Home page' } },
            },
          },
          nodes: {
            root: {
              tag: 'div',
              type: 'element',
              attrs: {},
              style: {
                color: 'var(--missing-color)',
              },
              events: {},
              classes: {},
              children: [],
            },
          },
          formulas: {},
          apis: {},
          attributes: {},
          variables: {},
        },
      },
    }

    const responses: FindProblemsResponse[] = []
    findProblems(
      {
        id: 'test-2',
        files,
        options: {
          batchSize: 'all',
        },
      },
      (response) => {
        responses.push(response)
      },
    )

    expect(structuredClone(responses)).toEqual([
      {
        id: 'test-2',
        results: [
          {
            path: ['components', 'Page', 'nodes', 'root', 'style', 'color'],
            code: 'unknown css variable',
            category: 'Unknown Reference',
            level: 'warning',
            info: {
              title: 'Unknown CSS variable',
              description:
                'The CSS variable **--missing-color** is not declared in any parent element or theme. CSS variables must be declared in an ancestor element or in your global theme.',
            },
            details: {
              name: '--missing-color',
            },
            fixes: [
              {
                type: 'add-to-theme',
                message: 'Add CSS variable to theme',
                scopes: ['instance', 'component', 'project'],
              },
              {
                type: 'add-to-root-node',
                message: 'Add CSS variable to the root node',
                scopes: ['instance', 'component'],
              },
            ],
          } satisfies IssueResult,
          {
            path: ['config', 'meta', 'icon'],
            code: 'missing project icon',
            category: 'SEO',
            level: 'warning',
            info: {
              title: 'Missing project icon',
              description:
                'This project has no icon configured. Add a project icon in project settings or declare an icon `<link>` tag in the head of every page.',
            },
          } satisfies IssueResult,
        ],
      },
    ])
  })

  test('embeds project-scoped fix info for unused component issues', () => {
    const files: ProjectFiles = {
      themes: {
        Default: {
          fonts: [],
          propertyDefinitions: {},
        },
      },
      formulas: {},
      components: {
        Unused: {
          name: 'Unused',
          nodes: {},
          formulas: {},
          apis: {},
          attributes: {},
          variables: {},
        },
      },
    }

    const responses: FindProblemsResponse[] = []
    findProblems(
      {
        id: 'test-3',
        files,
        options: {
          batchSize: 'all',
        },
      },
      (response) => {
        responses.push(response)
      },
    )

    expect(structuredClone(responses)).toEqual([
      {
        id: 'test-3',
        results: [
          {
            path: ['components', 'Unused'],
            code: 'no-reference component',
            category: 'No References',
            level: 'warning',
            info: {
              title: 'Unused component',
              description:
                '**Component** is never used by any page or component. Consider removing it.',
            },
            fixes: [
              {
                type: 'delete-component',
                message: 'Delete the component',
                scopes: ['instance', 'project'],
              },
            ],
          } satisfies IssueResult,
        ],
      },
    ])
  })

  test('embeds rule-specific fix info for duplicate default test scenario issues', () => {
    const files: ProjectFiles = {
      themes: {
        Default: {
          fonts: [],
          propertyDefinitions: {},
        },
      },
      formulas: {},
      components: {
        Page: {
          name: 'Page',
          route: {
            path: [],
            query: {},
            info: {
              title: { formula: { type: 'value', value: 'Home' } },
              description: { formula: { type: 'value', value: 'Home page' } },
            },
          },
          nodes: {},
          formulas: {},
          apis: {},
          attributes: {},
          variables: {},
          meta: {
            testScenarios: {
              first: { isDefault: true },
              second: { isDefault: true },
            },
          },
        },
      },
    }

    const responses: FindProblemsResponse[] = []
    findProblems(
      {
        id: 'test-4',
        files,
        options: {
          batchSize: 'all',
        },
      },
      (response) => {
        responses.push(response)
      },
    )

    expect(structuredClone(responses)).toEqual([
      {
        id: 'test-4',
        results: [
          {
            path: [
              'components',
              'Page',
              'meta',
              'testScenarios',
              'second',
              'isDefault',
            ],
            code: 'duplicate default test scenario',
            category: 'Quality',
            level: 'warning',
            info: {
              title: 'Duplicate default test scenario',
              description:
                'Multiple test scenarios are marked as default on "Page". Only one scenario should be marked as default.',
            },
            details: {
              scenarioKey: 'second',
            },
            fixes: [
              {
                type: 'delete-test-scenario-reference',
                message: 'Remove default flag',
                scopes: ['instance', 'component', 'project'],
              },
            ],
          } satisfies IssueResult,
          {
            path: ['config', 'meta', 'icon'],
            code: 'missing project icon',
            category: 'SEO',
            level: 'warning',
            info: {
              title: 'Missing project icon',
              description:
                'This project has no icon configured. Add a project icon in project settings or declare an icon `<link>` tag in the head of every page.',
            },
          } satisfies IssueResult,
        ],
      },
    ])
  })

  test('every fix declared across all issue rules provides fix function, message, and scopes', () => {
    const invalidFixes: string[] = []
    for (const rule of ISSUE_RULES) {
      if (!rule.fixes) {
        continue
      }
      for (const [fixType, def] of Object.entries(rule.fixes)) {
        if (
          !def ||
          typeof def.fix !== 'function' ||
          typeof def.message !== 'string' ||
          def.message.length === 0 ||
          !Array.isArray(def.scopes) ||
          def.scopes.length === 0
        ) {
          invalidFixes.push(`${rule.code}:${fixType}`)
        }
      }
    }

    expect(invalidFixes).toEqual([])
  })
})

import { ApiMethod, valueFormula } from '@nordcraft/core'
import { describe, expect, test } from 'bun:test'
import { searchProject } from '../../../searchProject'
import type { IssueResult } from '../../../types'
import { ISSUE_RULES } from '../issueRules.index'
import { unknownBuiltinActionRule } from './unknownBuiltinActionRule'

describe('unknownBuiltinActionRule', () => {
  test('reports unknown @toddle/* actions across workflows, lifecycles, events, APIs, and nested actions', () => {
    const problems = Array.from(
      searchProject({
        files: {
          components: {
            test: {
              name: 'test',
              nodes: {
                root: {
                  type: 'element',
                  attrs: {},
                  classes: {},
                  events: {
                    click: {
                      trigger: 'click',
                      actions: [
                        {
                          type: null,
                          name: '@toddle/nullTypedAction',
                          arguments: [],
                        },
                      ],
                    },
                  },
                  tag: 'button',
                  children: [],
                  style: {},
                },
              },
              formulas: {},
              apis: {
                getData: {
                  name: 'getData',
                  type: 'http',
                  version: 2,
                  autoFetch: valueFormula(false),
                  inputs: {},
                  method: ApiMethod.GET,
                  url: valueFormula('https://example.com'),
                  client: {
                    onCompleted: {
                      trigger: 'onCompleted',
                      actions: [
                        {
                          type: 'Custom',
                          name: '@toddle/missingApiCallbackAction',
                          arguments: [],
                        },
                      ],
                    },
                  },
                },
              },
              attributes: {},
              variables: {},
              workflows: {
                run: {
                  name: 'run',
                  parameters: [],
                  actions: [
                    {
                      type: 'Switch',
                      cases: [
                        {
                          condition: valueFormula(true),
                          actions: [
                            {
                              type: 'Custom',
                              name: '@toddle/sleep',
                              arguments: [],
                              events: {
                                tick: {
                                  actions: [
                                    {
                                      type: 'Custom',
                                      name: '@toddle/nestedMissing',
                                      arguments: [],
                                    },
                                  ],
                                },
                              },
                            },
                          ],
                        },
                      ],
                    },
                  ],
                },
              },
              onLoad: {
                trigger: 'onLoad',
                actions: [
                  {
                    name: '@toddle/doesNotExistAction',
                    arguments: [],
                  },
                  {
                    type: 'Custom',
                    name: '@toddle/map',
                    arguments: [],
                  },
                ],
              },
            },
          },
        },
        rules: [unknownBuiltinActionRule],
      }),
    )

    expect(problems).toEqual([
      {
        path: [
          'components',
          'test',
          'workflows',
          'run',
          'actions',
          '0',
          'cases',
          0,
          'actions',
          '0',
          'events',
          'tick',
          'actions',
          '0',
        ],
        code: 'unknown builtin action',
        category: 'Unknown Reference',
        level: 'error',
        info: {
          title: 'Unknown built-in action',
          description:
            '**@toddle/nestedMissing** does not exist as a built-in action. Using an unknown action will have no effect.',
        },
        details: {
          name: '@toddle/nestedMissing',
        },
      },
      {
        path: [
          'components',
          'test',
          'apis',
          'getData',
          'client',
          'onCompleted',
          'actions',
          '0',
        ],
        code: 'unknown builtin action',
        category: 'Unknown Reference',
        level: 'error',
        info: {
          title: 'Unknown built-in action',
          description:
            '**@toddle/missingApiCallbackAction** does not exist as a built-in action. Using an unknown action will have no effect.',
        },
        details: {
          name: '@toddle/missingApiCallbackAction',
        },
      },
      {
        path: ['components', 'test', 'onLoad', 'actions', '0'],
        code: 'unknown builtin action',
        category: 'Unknown Reference',
        level: 'error',
        info: {
          title: 'Unknown built-in action',
          description:
            '**@toddle/doesNotExistAction** does not exist as a built-in action. Using an unknown action will have no effect.',
        },
        details: {
          name: '@toddle/doesNotExistAction',
        },
      },
      {
        path: ['components', 'test', 'onLoad', 'actions', '1'],
        code: 'unknown builtin action',
        category: 'Unknown Reference',
        level: 'error',
        info: {
          title: 'Unknown built-in action',
          description:
            '**@toddle/map** is a built-in formula, not an action. Using an unknown action will have no effect.',
        },
        details: {
          name: '@toddle/map',
        },
      },
      {
        path: [
          'components',
          'test',
          'nodes',
          'root',
          'events',
          'click',
          'actions',
          '0',
        ],
        code: 'unknown builtin action',
        category: 'Unknown Reference',
        level: 'error',
        info: {
          title: 'Unknown built-in action',
          description:
            '**@toddle/nullTypedAction** does not exist as a built-in action. Using an unknown action will have no effect.',
        },
        details: {
          name: '@toddle/nullTypedAction',
        },
      },
    ] satisfies IssueResult[])
  })

  test('does not report valid @toddle/* actions or non-@toddle/* action references', () => {
    const problems = Array.from(
      searchProject({
        files: {
          components: {
            test: {
              name: 'test',
              nodes: {},
              formulas: {},
              apis: {},
              attributes: {},
              variables: {},
              onLoad: {
                trigger: 'onLoad',
                actions: [
                  {
                    name: '@toddle/sleep',
                    arguments: [],
                  },
                  {
                    type: 'Custom',
                    name: '@toddle/clearLocalStorage',
                    arguments: [],
                  },
                  {
                    type: null,
                    name: '@toddle/preventDefault',
                    arguments: [],
                  },
                  {
                    name: 'missing-project-action',
                    arguments: [],
                  },
                  {
                    type: 'SetVariable',
                    variable: 'count',
                    data: valueFormula(1),
                  },
                ],
              },
            },
          },
        },
        rules: [unknownBuiltinActionRule],
      }),
    )

    expect(problems).toEqual([])
  })

  test('is registered in ISSUE_RULES', () => {
    expect(ISSUE_RULES.includes(unknownBuiltinActionRule)).toBe(true)
  })
})

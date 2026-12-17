import { functionFormula, valueFormula } from '@nordcraft/core'
import { describe, expect, test } from 'bun:test'
import { searchProject } from '../../../searchProject'
import type { IssueResult } from '../../../types'
import { ISSUE_RULES } from '../issueRules.index'
import { unknownBuiltinRule } from './unknownBuiltinRule'

describe('unknownBuiltinRule', () => {
  test('reports unknown @toddle/* formulas and actions including cross-kind misuse', () => {
    const problems = Array.from(
      searchProject({
        files: {
          formulas: {
            myFormula: {
              name: 'myFormula',
              arguments: [],
              formula: functionFormula('@toddle/lowerCase'),
            },
          },
          components: {
            test: {
              name: 'test',
              nodes: {
                root: {
                  type: 'element',
                  attrs: {
                    unknownFormula: functionFormula('@toddle/doesNotExist'),
                    actionAsFormula: functionFormula('@toddle/preventDefault'),
                  },
                  classes: {},
                  events: {},
                  tag: 'div',
                  children: [],
                  style: {},
                },
              },
              formulas: {},
              apis: {},
              attributes: {},
              variables: {},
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
        rules: [unknownBuiltinRule],
      }),
    )

    expect(problems).toEqual([
      {
        path: [
          'components',
          'test',
          'nodes',
          'root',
          'attrs',
          'unknownFormula',
        ],
        code: 'unknown builtin',
        category: 'Unknown Reference',
        level: 'error',
        info: {
          title: 'Unknown built-in formula',
          description:
            '**@toddle/doesNotExist** does not exist as a built-in formula. Using an unknown formula will always return *Null*.',
        },
        details: {
          name: '@toddle/doesNotExist',
          kind: 'formula',
        },
      },
      {
        path: [
          'components',
          'test',
          'nodes',
          'root',
          'attrs',
          'actionAsFormula',
        ],
        code: 'unknown builtin',
        category: 'Unknown Reference',
        level: 'error',
        info: {
          title: 'Unknown built-in formula',
          description:
            '**@toddle/preventDefault** is a built-in action, not a formula. Using an unknown formula will always return *Null*.',
        },
        details: {
          name: '@toddle/preventDefault',
          kind: 'formula',
        },
      },
      {
        path: ['components', 'test', 'onLoad', 'actions', '0'],
        code: 'unknown builtin',
        category: 'Unknown Reference',
        level: 'error',
        info: {
          title: 'Unknown built-in action',
          description:
            '**@toddle/doesNotExistAction** does not exist as a built-in action. Using an unknown action will have no effect.',
        },
        details: {
          name: '@toddle/doesNotExistAction',
          kind: 'action',
        },
      },
      {
        path: ['components', 'test', 'onLoad', 'actions', '1'],
        code: 'unknown builtin',
        category: 'Unknown Reference',
        level: 'error',
        info: {
          title: 'Unknown built-in action',
          description:
            '**@toddle/map** is a built-in formula, not an action. Using an unknown action will have no effect.',
        },
        details: {
          name: '@toddle/map',
          kind: 'action',
        },
      },
      {
        path: ['formulas', 'myFormula', 'formula'],
        code: 'unknown builtin',
        category: 'Unknown Reference',
        level: 'error',
        info: {
          title: 'Unknown built-in formula',
          description:
            '**@toddle/lowerCase** does not exist as a built-in formula. Using an unknown formula will always return *Null*.',
        },
        details: {
          name: '@toddle/lowerCase',
          kind: 'formula',
        },
      },
    ] satisfies IssueResult[])
  })

  test('does not report valid @toddle/* formulas/actions or non-@toddle/* references', () => {
    const problems = Array.from(
      searchProject({
        files: {
          formulas: {
            validFormula: {
              name: 'validFormula',
              arguments: [],
              formula: functionFormula('@toddle/lowercase', {
                arguments: [{ name: 'String', formula: valueFormula('Hi') }],
              }),
            },
          },
          components: {
            test: {
              name: 'test',
              nodes: {
                root: {
                  type: 'element',
                  attrs: {
                    now: functionFormula('@toddle/now'),
                    concat: functionFormula('@toddle/concatenate'),
                    custom: functionFormula('missing-project-formula'),
                  },
                  classes: {},
                  events: {},
                  tag: 'div',
                  children: [],
                  style: {},
                },
              },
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
        rules: [unknownBuiltinRule],
      }),
    )

    expect(problems).toEqual([])
  })

  test('is registered in ISSUE_RULES', () => {
    expect(ISSUE_RULES.includes(unknownBuiltinRule)).toBe(true)
  })
})

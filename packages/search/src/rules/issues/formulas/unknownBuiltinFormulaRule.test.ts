import { functionFormula, valueFormula } from '@nordcraft/core'
import { describe, expect, test } from 'bun:test'
import { searchProject } from '../../../searchProject'
import type { IssueResult } from '../../../types'
import { ISSUE_RULES } from '../issueRules.index'
import { unknownBuiltinFormulaRule } from './unknownBuiltinFormulaRule'

describe('unknownBuiltinFormulaRule', () => {
  test('reports unknown @toddle/* formulas and built-in actions used as formulas', () => {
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
              formulas: {
                nested: {
                  name: 'nested',
                  arguments: [],
                  formula: functionFormula('@toddle/map', {
                    arguments: [
                      {
                        name: 'Array',
                        formula: functionFormula('@toddle/notReal'),
                      },
                    ],
                  }),
                },
              },
              apis: {},
              attributes: {},
              variables: {},
            },
          },
        },
        rules: [unknownBuiltinFormulaRule],
      }),
    )

    expect(problems).toEqual([
      {
        path: [
          'components',
          'test',
          'formulas',
          'nested',
          'formula',
          'arguments',
          0,
          'formula',
        ],
        code: 'unknown builtin formula',
        category: 'Unknown Reference',
        level: 'error',
        info: {
          title: 'Unknown built-in formula',
          description:
            '**@toddle/notReal** does not exist as a built-in formula. Using an unknown formula will always return *Null*.',
        },
        details: {
          name: '@toddle/notReal',
        },
      },
      {
        path: [
          'components',
          'test',
          'nodes',
          'root',
          'attrs',
          'unknownFormula',
        ],
        code: 'unknown builtin formula',
        category: 'Unknown Reference',
        level: 'error',
        info: {
          title: 'Unknown built-in formula',
          description:
            '**@toddle/doesNotExist** does not exist as a built-in formula. Using an unknown formula will always return *Null*.',
        },
        details: {
          name: '@toddle/doesNotExist',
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
        code: 'unknown builtin formula',
        category: 'Unknown Reference',
        level: 'error',
        info: {
          title: 'Unknown built-in formula',
          description:
            '**@toddle/preventDefault** is a built-in action, not a formula. Using an unknown formula will always return *Null*.',
        },
        details: {
          name: '@toddle/preventDefault',
        },
      },
      {
        path: ['formulas', 'myFormula', 'formula'],
        code: 'unknown builtin formula',
        category: 'Unknown Reference',
        level: 'error',
        info: {
          title: 'Unknown built-in formula',
          description:
            '**@toddle/lowerCase** does not exist as a built-in formula. Using an unknown formula will always return *Null*.',
        },
        details: {
          name: '@toddle/lowerCase',
        },
      },
    ] satisfies IssueResult[])
  })

  test('does not report valid @toddle/* formulas or non-@toddle/* formula references', () => {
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
            },
          },
        },
        rules: [unknownBuiltinFormulaRule],
      }),
    )

    expect(problems).toEqual([])
  })

  test('is registered in ISSUE_RULES', () => {
    expect(ISSUE_RULES.includes(unknownBuiltinFormulaRule)).toBe(true)
  })
})

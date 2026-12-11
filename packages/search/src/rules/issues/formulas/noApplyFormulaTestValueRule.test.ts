import { valueFormula } from '@nordcraft/core'
import type { ProjectFiles } from '@nordcraft/ssr'
import { describe, expect, test } from 'bun:test'
import { fixProblems } from '../../../fixProblems'
import { fixProject } from '../../../fixProject'
import { searchProject } from '../../../searchProject'
import type { FixProblemsResponse, IssueResult } from '../../../types'
import { ISSUE_RULES } from '../issueRules.index'
import { noApplyFormulaTestValueRule } from './noApplyFormulaTestValueRule'

describe('noApplyFormulaTestValueRule', () => {
  test('should detect apply formula reference with testValue on an argument', () => {
    const problems = Array.from(
      searchProject({
        files: {
          components: {
            myComponent: {
              name: 'myComponent',
              nodes: {
                root: {
                  type: 'element',
                  tag: 'div',
                  attrs: {
                    label: {
                      type: 'apply',
                      name: 'formatName',
                      arguments: [
                        {
                          name: 'Input',
                          formula: valueFormula('Alice'),
                          testValue: 'Bob',
                        },
                      ],
                    },
                  },
                  style: {},
                  events: {},
                  classes: {},
                  children: [],
                },
              },
              formulas: {
                formatName: {
                  arguments: [{ name: 'Input', testValue: 'Bob' }],
                  formula: { type: 'path', path: ['Args', 'Input'] },
                },
              },
              apis: {},
              attributes: {},
              variables: {},
            },
          },
        },
        rules: [noApplyFormulaTestValueRule],
      }),
    )

    expect(problems).toEqual([
      {
        path: ['components', 'myComponent', 'nodes', 'root', 'attrs', 'label'],
        code: 'no apply formula test value',
        category: 'Quality',
        level: 'info',
        info: {
          title: 'Apply formula has irrelevant testValue',
          description:
            'The **formatName** apply formula reference has arguments with an irrelevant `testValue` property. Test values are only used on formula definitions and can be safely removed.',
        },
        details: {
          name: 'formatName',
        },
        fixes: [
          {
            type: 'remove-apply-formula-test-value',
            message: 'Remove irrelevant testValue',
            scopes: ['instance', 'component', 'project'],
          },
        ],
      },
    ] satisfies IssueResult[])
  })

  test('should use legacy component formula name when defined and fall back to apply formula key', () => {
    const problems = Array.from(
      searchProject({
        files: {
          components: {
            myComponent: {
              name: 'myComponent',
              nodes: {
                root: {
                  type: 'element',
                  tag: 'div',
                  attrs: {
                    namedRef: {
                      type: 'apply',
                      name: 'formulaKey1',
                      arguments: [
                        {
                          name: 'Input',
                          formula: valueFormula('a'),
                          testValue: 'legacy',
                        },
                      ],
                    },
                    unknownRef: {
                      type: 'apply',
                      name: 'missingFormula',
                      arguments: [
                        {
                          name: 'Input',
                          formula: valueFormula('b'),
                          testValue: 'fallback',
                        },
                      ],
                    },
                  },
                  style: {},
                  events: {},
                  classes: {},
                  children: [],
                },
              },
              formulas: {
                formulaKey1: {
                  name: 'DisplayFormulaName',
                  arguments: [{ name: 'Input', testValue: 'legacy' }],
                  formula: valueFormula('ok'),
                },
              },
              apis: {},
              attributes: {},
              variables: {},
            },
          },
        },
        rules: [noApplyFormulaTestValueRule],
      }),
    )

    expect(problems).toEqual([
      {
        path: [
          'components',
          'myComponent',
          'nodes',
          'root',
          'attrs',
          'namedRef',
        ],
        code: 'no apply formula test value',
        category: 'Quality',
        level: 'info',
        info: {
          title: 'Apply formula has irrelevant testValue',
          description:
            'The **DisplayFormulaName** apply formula reference has arguments with an irrelevant `testValue` property. Test values are only used on formula definitions and can be safely removed.',
        },
        details: {
          name: 'DisplayFormulaName',
        },
        fixes: [
          {
            type: 'remove-apply-formula-test-value',
            message: 'Remove irrelevant testValue',
            scopes: ['instance', 'component', 'project'],
          },
        ],
      },
      {
        path: [
          'components',
          'myComponent',
          'nodes',
          'root',
          'attrs',
          'unknownRef',
        ],
        code: 'no apply formula test value',
        category: 'Quality',
        level: 'info',
        info: {
          title: 'Apply formula has irrelevant testValue',
          description:
            'The **missingFormula** apply formula reference has arguments with an irrelevant `testValue` property. Test values are only used on formula definitions and can be safely removed.',
        },
        details: {
          name: 'missingFormula',
        },
        fixes: [
          {
            type: 'remove-apply-formula-test-value',
            message: 'Remove irrelevant testValue',
            scopes: ['instance', 'component', 'project'],
          },
        ],
      },
    ] satisfies IssueResult[])
  })

  test('should detect falsy testValue values and report once per apply formula', () => {
    const problems = Array.from(
      searchProject({
        files: {
          components: {
            myComponent: {
              name: 'myComponent',
              nodes: {
                root: {
                  type: 'element',
                  tag: 'div',
                  attrs: {
                    withNull: {
                      type: 'apply',
                      name: 'f',
                      arguments: [
                        {
                          name: 'a',
                          formula: valueFormula(1),
                          testValue: null,
                        },
                        {
                          name: 'b',
                          formula: valueFormula(2),
                          testValue: '',
                        },
                      ],
                    },
                    withZero: {
                      type: 'apply',
                      name: 'f',
                      arguments: [
                        {
                          name: 'a',
                          formula: valueFormula(1),
                          testValue: 0,
                        },
                      ],
                    },
                    withFalse: {
                      type: 'apply',
                      name: 'f',
                      arguments: [
                        {
                          name: 'a',
                          formula: valueFormula(1),
                          testValue: false,
                        },
                      ],
                    },
                  },
                  style: {},
                  events: {},
                  classes: {},
                  children: [],
                },
              },
              formulas: {
                f: {
                  arguments: [
                    { name: 'a', testValue: null },
                    { name: 'b', testValue: '' },
                  ],
                  formula: valueFormula(true),
                },
              },
              apis: {},
              attributes: {},
              variables: {},
            },
          },
        },
        rules: [noApplyFormulaTestValueRule],
      }),
    )

    expect(problems).toEqual([
      {
        path: [
          'components',
          'myComponent',
          'nodes',
          'root',
          'attrs',
          'withNull',
        ],
        code: 'no apply formula test value',
        category: 'Quality',
        level: 'info',
        info: {
          title: 'Apply formula has irrelevant testValue',
          description:
            'The **f** apply formula reference has arguments with an irrelevant `testValue` property. Test values are only used on formula definitions and can be safely removed.',
        },
        details: { name: 'f' },
        fixes: [
          {
            type: 'remove-apply-formula-test-value',
            message: 'Remove irrelevant testValue',
            scopes: ['instance', 'component', 'project'],
          },
        ],
      },
      {
        path: [
          'components',
          'myComponent',
          'nodes',
          'root',
          'attrs',
          'withZero',
        ],
        code: 'no apply formula test value',
        category: 'Quality',
        level: 'info',
        info: {
          title: 'Apply formula has irrelevant testValue',
          description:
            'The **f** apply formula reference has arguments with an irrelevant `testValue` property. Test values are only used on formula definitions and can be safely removed.',
        },
        details: { name: 'f' },
        fixes: [
          {
            type: 'remove-apply-formula-test-value',
            message: 'Remove irrelevant testValue',
            scopes: ['instance', 'component', 'project'],
          },
        ],
      },
      {
        path: [
          'components',
          'myComponent',
          'nodes',
          'root',
          'attrs',
          'withFalse',
        ],
        code: 'no apply formula test value',
        category: 'Quality',
        level: 'info',
        info: {
          title: 'Apply formula has irrelevant testValue',
          description:
            'The **f** apply formula reference has arguments with an irrelevant `testValue` property. Test values are only used on formula definitions and can be safely removed.',
        },
        details: { name: 'f' },
        fixes: [
          {
            type: 'remove-apply-formula-test-value',
            message: 'Remove irrelevant testValue',
            scopes: ['instance', 'component', 'project'],
          },
        ],
      },
    ] satisfies IssueResult[])
  })

  test('should not report when apply formulas have no testValue or for non-apply formulas and formula definitions', () => {
    const problems = Array.from(
      searchProject({
        files: {
          components: {
            myComponent: {
              name: 'myComponent',
              nodes: {
                root: {
                  type: 'element',
                  tag: 'div',
                  attrs: {
                    cleanApply: {
                      type: 'apply',
                      name: 'formatName',
                      arguments: [
                        {
                          name: 'Input',
                          formula: valueFormula('Alice'),
                        },
                      ],
                    },
                    emptyArgsApply: {
                      type: 'apply',
                      name: 'noArgs',
                      arguments: [],
                    },
                    missingArgsApply: {
                      type: 'apply',
                      name: 'noArgs',
                    },
                    functionFormula: {
                      type: 'function',
                      name: '@toddle/concatenate',
                      arguments: [
                        {
                          name: '0',
                          formula: valueFormula('hello'),
                          testValue: 'ignored on function formula',
                        },
                      ],
                    },
                    objectFormula: {
                      type: 'object',
                      arguments: [
                        {
                          name: 'key',
                          formula: valueFormula('val'),
                          testValue: 'ignored on object formula',
                        },
                      ],
                    },
                  },
                  style: {},
                  events: {},
                  classes: {},
                  children: [],
                },
              },
              formulas: {
                formatName: {
                  arguments: [{ name: 'Input', testValue: 'relevant here' }],
                  formula: { type: 'path', path: ['Args', 'Input'] },
                },
                noArgs: {
                  arguments: [],
                  formula: valueFormula('ok'),
                },
              },
              apis: {},
              attributes: {},
              variables: {},
            },
          },
        },
        rules: [noApplyFormulaTestValueRule],
      }),
    )

    expect(problems).toEqual([] satisfies IssueResult[])
  })

  test('should fix all apply formula testValues across nested formulas while preserving formula definitions and other fields', () => {
    const files: ProjectFiles = {
      components: {
        myComponent: {
          name: 'myComponent',
          nodes: {
            root: {
              type: 'element',
              tag: 'div',
              attrs: {
                label: {
                  type: 'apply',
                  name: 'outerFormula',
                  label: 'Outer label',
                  arguments: [
                    {
                      name: 'first',
                      isFunction: false,
                      formula: {
                        type: 'apply',
                        name: 'innerFormula',
                        arguments: [
                          {
                            name: 'nestedArg',
                            formula: valueFormula('nested'),
                            testValue: 'inner test value',
                          },
                        ],
                      },
                      testValue: 'outer test value',
                    },
                    {
                      name: 'second',
                      formula: valueFormula(42),
                    },
                    {
                      name: 'third',
                      formula: valueFormula(null),
                      testValue: null,
                    },
                  ],
                },
              },
              style: {},
              events: {},
              classes: {},
              children: [],
            },
          },
          formulas: {
            outerFormula: {
              arguments: [
                { name: 'first', testValue: 'keep on definition' },
                { name: 'second', testValue: 0 },
                { name: 'third', testValue: null },
              ],
              formula: {
                type: 'apply',
                name: 'innerFormula',
                arguments: [
                  {
                    name: 'nestedArg',
                    formula: { type: 'path', path: ['Args', 'first'] },
                    testValue: 'body test value',
                  },
                ],
              },
            },
            innerFormula: {
              arguments: [{ name: 'nestedArg', testValue: 'keep this too' }],
              formula: { type: 'path', path: ['Args', 'nestedArg'] },
            },
          },
          apis: {},
          attributes: {},
          variables: {},
        },
      },
    }

    const fixedFiles = fixProject({
      files,
      rule: noApplyFormulaTestValueRule,
      fixType: 'remove-apply-formula-test-value',
    })

    expect(fixedFiles).toEqual({
      components: {
        myComponent: {
          name: 'myComponent',
          nodes: {
            root: {
              type: 'element',
              tag: 'div',
              attrs: {
                label: {
                  type: 'apply',
                  name: 'outerFormula',
                  label: 'Outer label',
                  arguments: [
                    {
                      name: 'first',
                      isFunction: false,
                      formula: {
                        type: 'apply',
                        name: 'innerFormula',
                        arguments: [
                          {
                            name: 'nestedArg',
                            formula: valueFormula('nested'),
                          },
                        ],
                      },
                    },
                    {
                      name: 'second',
                      formula: valueFormula(42),
                    },
                    {
                      name: 'third',
                      formula: valueFormula(null),
                    },
                  ],
                },
              },
              style: {},
              events: {},
              classes: {},
              children: [],
            },
          },
          formulas: {
            outerFormula: {
              arguments: [
                { name: 'first', testValue: 'keep on definition' },
                { name: 'second', testValue: 0 },
                { name: 'third', testValue: null },
              ],
              formula: {
                type: 'apply',
                name: 'innerFormula',
                arguments: [
                  {
                    name: 'nestedArg',
                    formula: { type: 'path', path: ['Args', 'first'] },
                  },
                ],
              },
            },
            innerFormula: {
              arguments: [{ name: 'nestedArg', testValue: 'keep this too' }],
              formula: { type: 'path', path: ['Args', 'nestedArg'] },
            },
          },
          apis: {},
          attributes: {},
          variables: {},
        },
      },
    } satisfies ProjectFiles)

    const remainingProblems = Array.from(
      searchProject({
        files: fixedFiles,
        rules: [noApplyFormulaTestValueRule],
      }),
    )

    expect(remainingProblems).toEqual([] satisfies IssueResult[])
  })

  test('should support fixing a single instance with pathsToVisit and useExactPaths', () => {
    const files: ProjectFiles = {
      components: {
        myComponent: {
          name: 'myComponent',
          nodes: {
            root: {
              type: 'element',
              tag: 'div',
              attrs: {
                first: {
                  type: 'apply',
                  name: 'f',
                  arguments: [
                    {
                      name: 'Input',
                      formula: valueFormula('one'),
                      testValue: 'remove me',
                    },
                  ],
                },
                second: {
                  type: 'apply',
                  name: 'f',
                  arguments: [
                    {
                      name: 'Input',
                      formula: valueFormula('two'),
                      testValue: 'keep me',
                    },
                  ],
                },
              },
              style: {},
              events: {},
              classes: {},
              children: [],
            },
          },
          formulas: {
            f: {
              arguments: [{ name: 'Input', testValue: 'def' }],
              formula: { type: 'path', path: ['Args', 'Input'] },
            },
          },
          apis: {},
          attributes: {},
          variables: {},
        },
      },
    }

    const fixedFiles = fixProject({
      files,
      rule: noApplyFormulaTestValueRule,
      fixType: 'remove-apply-formula-test-value',
      pathsToVisit: [
        ['components', 'myComponent', 'nodes', 'root', 'attrs', 'first'],
      ],
      useExactPaths: true,
    })

    expect(fixedFiles).toEqual({
      components: {
        myComponent: {
          name: 'myComponent',
          nodes: {
            root: {
              type: 'element',
              tag: 'div',
              attrs: {
                first: {
                  type: 'apply',
                  name: 'f',
                  arguments: [
                    {
                      name: 'Input',
                      formula: valueFormula('one'),
                    },
                  ],
                },
                second: {
                  type: 'apply',
                  name: 'f',
                  arguments: [
                    {
                      name: 'Input',
                      formula: valueFormula('two'),
                      testValue: 'keep me',
                    },
                  ],
                },
              },
              style: {},
              events: {},
              classes: {},
              children: [],
            },
          },
          formulas: {
            f: {
              arguments: [{ name: 'Input', testValue: 'def' }],
              formula: { type: 'path', path: ['Args', 'Input'] },
            },
          },
          apis: {},
          attributes: {},
          variables: {},
        },
      },
    } satisfies ProjectFiles)
  })

  test('should be registered in ISSUE_RULES and work through fixProblems', async () => {
    expect(ISSUE_RULES.includes(noApplyFormulaTestValueRule)).toBe(true)

    const responses: FixProblemsResponse[] = []
    await fixProblems(
      {
        id: 'test-fix',
        files: {
          components: {
            myComponent: {
              name: 'myComponent',
              nodes: {
                root: {
                  type: 'element',
                  tag: 'div',
                  attrs: {
                    label: {
                      type: 'apply',
                      name: 'f',
                      arguments: [
                        {
                          name: 'Input',
                          formula: valueFormula('value'),
                          testValue: 'stale',
                        },
                      ],
                    },
                  },
                  style: {},
                  events: {},
                  classes: {},
                  children: [],
                },
              },
              formulas: {
                f: {
                  arguments: [{ name: 'Input', testValue: 'stale' }],
                  formula: { type: 'path', path: ['Args', 'Input'] },
                },
              },
              apis: {},
              attributes: {},
              variables: {},
            },
          },
        },
        fixRule: 'no apply formula test value',
        fixType: 'remove-apply-formula-test-value',
      },
      (res) => {
        responses.push(res)
      },
    )

    expect(responses).toEqual([
      {
        id: 'test-fix',
        fixRule: 'no apply formula test value',
        fixType: 'remove-apply-formula-test-value',
        fixed: 0,
        total: 1,
        path: undefined,
        nextPath: undefined,
      },
      {
        id: 'test-fix',
        fixRule: 'no apply formula test value',
        fixType: 'remove-apply-formula-test-value',
        fixed: 1,
        total: 1,
        path: undefined,
        nextPath: undefined,
      },
      {
        id: 'test-fix',
        fixRule: 'no apply formula test value',
        fixType: 'remove-apply-formula-test-value',
        fixed: 1,
        total: 1,
        complete: true,
        patch: {
          components: {
            myComponent: {
              nodes: {
                root: {
                  attrs: {
                    label: {
                      arguments: {
                        0: {
                          testValue: [0, 0, 0],
                        },
                        _t: 'a',
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    ])
  })
})

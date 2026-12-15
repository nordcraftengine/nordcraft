import {
  functionFormula,
  pathFormula,
  valueFormula,
  type ApplyOperation,
  type ArrayOperation,
  type Component,
  type Formula,
  type FunctionArgument,
  type ObjectOperation,
  type RecordOperation,
  type SwitchOperation,
} from '@nordcraft/core'
import { describe, expect, test } from 'bun:test'
import { contextlessEvaluateFormula } from './contextlessEvaluateFormula'
import {
  DYNAMIC,
  STATIC_UNKNOWN,
  staticResult,
  type EvaluationContext,
} from './contextlessEvaluateFormula.helpers'

const arg = (formula: Formula, name?: string): FunctionArgument => ({
  ...(name !== undefined ? { name } : {}),
  formula,
})

const fnArg = (formula: Formula, name = 'Formula'): FunctionArgument => ({
  name,
  isFunction: true,
  formula,
})

const arrayFormula = (...items: Formula[]): ArrayOperation => ({
  type: 'array',
  arguments: items.map((formula) => ({ formula })),
})

const objectFormula = (entries: Record<string, Formula>): ObjectOperation => ({
  type: 'object',
  arguments: Object.entries(entries).map(([name, formula]) => ({
    name,
    formula,
  })),
})

const recordFormula = (entries: Record<string, Formula>): RecordOperation => ({
  type: 'record',
  entries: Object.entries(entries).map(([name, formula]) => ({
    name,
    formula,
  })),
})

const applyOp = (
  name: string,
  args: FunctionArgument[] = [],
): ApplyOperation => ({
  type: 'apply',
  name,
  arguments: args,
})

const switchOp = (
  cases: Array<{ condition: Formula; formula: Formula }>,
  defaultFormula: Formula,
): SwitchOperation => ({
  type: 'switch',
  cases,
  default: defaultFormula,
})

const emptyCtx: EvaluationContext = { component: undefined }

const createComponent = (formulas: Component['formulas']): Component => ({
  name: 'TestComponent',
  formulas,
})

describe('contextlessEvaluateFormula', () => {
  describe('values, missing formulas, and malformed inputs', () => {
    test.each([
      ['null formula', null, staticResult(null)],
      ['undefined formula', undefined, staticResult(undefined)],
      ['boolean value', valueFormula(true), staticResult(true)],
      ['number value', valueFormula(0), staticResult(0)],
      ['string value', valueFormula('hello'), staticResult('hello')],
      ['null value', valueFormula(null), staticResult(null)],
      ['undefined value', valueFormula(undefined), staticResult(undefined)],
    ])('evaluates %s', (_label, formula, expected) => {
      expect(contextlessEvaluateFormula(formula, emptyCtx)).toEqual(expected)
    })

    test('safely returns DYNAMIC for non-formula values and unknown formula types', () => {
      const malformedInputs: unknown[] = [
        'raw-string',
        123,
        true,
        {},
        { type: 'unknown-type' },
        { type: 'function', arguments: [] },
        { type: 'array', arguments: { invalid: true } },
        { type: 'switch', cases: [null], default: valueFormula(1) },
      ]

      for (const input of malformedInputs) {
        expect(contextlessEvaluateFormula(input as Formula, emptyCtx)).toEqual(
          DYNAMIC,
        )
      }
    })
  })

  describe('path formulas', () => {
    test.each([
      ['Variables', ['Variables', 'count']],
      ['Attributes', ['Attributes', 'title']],
      ['ListItem', ['ListItem', 'Item', 'id']],
      ['top-level Args', ['Args', 'item']],
    ])('treats %s path as dynamic', (_label, path) => {
      expect(contextlessEvaluateFormula(pathFormula(path), emptyCtx)).toEqual(
        DYNAMIC,
      )
    })
  })

  describe('arrays, objects, and records', () => {
    test('evaluates nested static arrays', () => {
      const formula = arrayFormula(
        valueFormula(1),
        arrayFormula(valueFormula(2)),
      )
      expect(contextlessEvaluateFormula(formula, emptyCtx)).toEqual(
        staticResult([1, [2]]),
      )
    })

    test('marks array dynamic when any element is dynamic', () => {
      const formula = arrayFormula(
        valueFormula(1),
        pathFormula(['Variables', 'x']),
      )
      expect(contextlessEvaluateFormula(formula, emptyCtx)).toEqual(DYNAMIC)
    })

    test('marks array static without result when an element is static but unevaluated', () => {
      const formula = arrayFormula(
        valueFormula(1),
        pathFormula(['Args', 'item']),
      )
      expect(
        contextlessEvaluateFormula(formula, emptyCtx, {
          inFunctionScope: true,
        }),
      ).toEqual(STATIC_UNKNOWN)
    })

    test('evaluates static object and record formulas including legacy dictionary record entries', () => {
      const entries = { a: valueFormula(1), b: valueFormula('two') }
      expect(
        contextlessEvaluateFormula(objectFormula(entries), emptyCtx),
      ).toEqual(staticResult({ a: 1, b: 'two' }))
      expect(
        contextlessEvaluateFormula(recordFormula(entries), emptyCtx),
      ).toEqual(staticResult({ a: 1, b: 'two' }))

      const legacyRecord: unknown = {
        type: 'record',
        entries: {
          a: { formula: valueFormula(1) },
          b: { formula: valueFormula('two') },
        },
      }
      expect(
        contextlessEvaluateFormula(legacyRecord as Formula, emptyCtx),
      ).toEqual(staticResult({ a: 1, b: 'two' }))
    })

    test('marks object and record dynamic when any entry is dynamic', () => {
      const entries = {
        a: valueFormula(1),
        b: pathFormula(['Variables', 'x']),
      }
      expect(
        contextlessEvaluateFormula(objectFormula(entries), emptyCtx),
      ).toEqual(DYNAMIC)
      expect(
        contextlessEvaluateFormula(recordFormula(entries), emptyCtx),
      ).toEqual(DYNAMIC)
    })

    test('marks object and record static without result when an entry is unevaluated', () => {
      const entries = { a: pathFormula(['Args', 'item']) }
      expect(
        contextlessEvaluateFormula(objectFormula(entries), emptyCtx, {
          inFunctionScope: true,
        }),
      ).toEqual(STATIC_UNKNOWN)
      expect(
        contextlessEvaluateFormula(recordFormula(entries), emptyCtx, {
          inFunctionScope: true,
        }),
      ).toEqual(STATIC_UNKNOWN)
    })
  })

  describe('and / or formulas', () => {
    test('uses toBoolean semantics and handles empty argument lists', () => {
      expect(
        contextlessEvaluateFormula({ type: 'and', arguments: [] }, emptyCtx),
      ).toEqual(staticResult(true))
      expect(
        contextlessEvaluateFormula({ type: 'or', arguments: [] }, emptyCtx),
      ).toEqual(staticResult(false))

      // 0, "", and [] are truthy in Nordcraft's toBoolean semantics
      expect(
        contextlessEvaluateFormula(
          {
            type: 'and',
            arguments: [
              { formula: valueFormula(0) },
              { formula: valueFormula('') },
              { formula: valueFormula([]) },
            ],
          },
          emptyCtx,
        ),
      ).toEqual(staticResult(true))

      expect(
        contextlessEvaluateFormula(
          {
            type: 'or',
            arguments: [
              { formula: valueFormula(false) },
              { formula: valueFormula(null) },
            ],
          },
          emptyCtx,
        ),
      ).toEqual(staticResult(false))
    })

    test('short-circuits with dynamic arguments when a static argument decides the result', () => {
      expect(
        contextlessEvaluateFormula(
          {
            type: 'and',
            arguments: [
              { formula: pathFormula(['Variables', 'x']) },
              { formula: valueFormula(false) },
            ],
          },
          emptyCtx,
        ),
      ).toEqual(staticResult(false))

      expect(
        contextlessEvaluateFormula(
          {
            type: 'or',
            arguments: [
              { formula: pathFormula(['Variables', 'x']) },
              { formula: valueFormula(true) },
            ],
          },
          emptyCtx,
        ),
      ).toEqual(staticResult(true))
    })

    test('returns dynamic when non-deciding static args are paired with dynamic args', () => {
      expect(
        contextlessEvaluateFormula(
          {
            type: 'and',
            arguments: [
              { formula: valueFormula(true) },
              { formula: pathFormula(['Variables', 'x']) },
            ],
          },
          emptyCtx,
        ),
      ).toEqual(DYNAMIC)

      expect(
        contextlessEvaluateFormula(
          {
            type: 'or',
            arguments: [
              { formula: valueFormula(false) },
              { formula: pathFormula(['Variables', 'x']) },
            ],
          },
          emptyCtx,
        ),
      ).toEqual(DYNAMIC)
    })

    test('preserves static-unknown for unbound Args in function scope while still short-circuiting', () => {
      const unboundArg = pathFormula(['Args', 'flag'])

      expect(
        contextlessEvaluateFormula(
          {
            type: 'and',
            arguments: [
              { formula: valueFormula(true) },
              { formula: unboundArg },
            ],
          },
          emptyCtx,
          { inFunctionScope: true },
        ),
      ).toEqual(STATIC_UNKNOWN)

      expect(
        contextlessEvaluateFormula(
          {
            type: 'and',
            arguments: [
              { formula: valueFormula(false) },
              { formula: unboundArg },
            ],
          },
          emptyCtx,
          { inFunctionScope: true },
        ),
      ).toEqual(staticResult(false))
    })
  })

  describe('switch formulas', () => {
    test('evaluates the first truthy case and ignores dynamic unreachable branches', () => {
      const formula = switchOp(
        [
          {
            condition: valueFormula(false),
            formula: pathFormula(['Variables', 'dead']),
          },
          {
            // 0 is truthy under toBoolean
            condition: valueFormula(0),
            formula: valueFormula('matched'),
          },
          {
            condition: pathFormula(['Variables', 'later']),
            formula: pathFormula(['Variables', 'laterVal']),
          },
        ],
        pathFormula(['Variables', 'fallback']),
      )

      expect(contextlessEvaluateFormula(formula, emptyCtx)).toEqual(
        staticResult('matched'),
      )
    })

    test('falls back to default when all conditions are statically falsy', () => {
      const formula = switchOp(
        [{ condition: valueFormula(null), formula: valueFormula('no') }],
        valueFormula('default'),
      )

      expect(contextlessEvaluateFormula(formula, emptyCtx)).toEqual(
        staticResult('default'),
      )
    })

    test('returns dynamic when a reachable condition or selected branch is dynamic', () => {
      expect(
        contextlessEvaluateFormula(
          switchOp(
            [
              {
                condition: pathFormula(['Variables', 'flag']),
                formula: valueFormula(1),
              },
            ],
            valueFormula(2),
          ),
          emptyCtx,
        ),
      ).toEqual(DYNAMIC)

      expect(
        contextlessEvaluateFormula(
          switchOp(
            [
              {
                condition: valueFormula(true),
                formula: pathFormula(['Variables', 'x']),
              },
            ],
            valueFormula(2),
          ),
          emptyCtx,
        ),
      ).toEqual(DYNAMIC)
    })

    test('handles static-unknown conditions conservatively based on reachable branches', () => {
      const unboundCond = pathFormula(['Args', 'flag'])

      expect(
        contextlessEvaluateFormula(
          switchOp(
            [{ condition: unboundCond, formula: valueFormula('yes') }],
            valueFormula('no'),
          ),
          emptyCtx,
          { inFunctionScope: true },
        ),
      ).toEqual(STATIC_UNKNOWN)

      expect(
        contextlessEvaluateFormula(
          switchOp(
            [{ condition: unboundCond, formula: valueFormula('yes') }],
            pathFormula(['Variables', 'dynamicDefault']),
          ),
          emptyCtx,
          { inFunctionScope: true },
        ),
      ).toEqual(DYNAMIC)
    })
  })

  describe('built-in std-lib function formulas', () => {
    test.each([
      {
        label: 'prefixed @toddle/add',
        name: '@toddle/add',
        values: [2, 3],
        expected: 5,
      },
      {
        label: 'unprefixed multiply',
        name: 'multiply',
        values: [4, 5],
        expected: 20,
      },
      {
        label: 'legitimate undefined return',
        name: '@toddle/get',
        values: [{ a: 1 }, 'b'],
        expected: undefined,
      },
    ])(
      'evaluates pure built-in $label using @nordcraft/std-lib by default',
      ({ name, values, expected }) => {
        const formula = functionFormula(name, {
          arguments: values.map((v, i) => arg(valueFormula(v), String(i))),
        })

        expect(contextlessEvaluateFormula(formula, emptyCtx)).toEqual(
          staticResult(expected),
        )
      },
    )

    test.each([
      '@toddle/randomNumber',
      '@toddle/now',
      '@toddle/range',
      '@toddle/dateFromString',
      '@toddle/formatDate',
      '@toddle/formatNumber',
      '@toddle/getCookie',
      '@toddle/isServer',
    ])(
      'treats impure or environment-dependent built-in %s as dynamic',
      (name) => {
        expect(
          contextlessEvaluateFormula(
            functionFormula(name, {
              arguments: [arg(valueFormula('2026-01-01'))],
            }),
            emptyCtx,
          ),
        ).toEqual(DYNAMIC)
      },
    )

    test('returns dynamic when a pure built-in has dynamic arguments or an explicit package', () => {
      expect(
        contextlessEvaluateFormula(
          functionFormula('@toddle/add', {
            arguments: [
              arg(valueFormula(1), '0'),
              arg(pathFormula(['Variables', 'n']), '1'),
            ],
          }),
          emptyCtx,
        ),
      ).toEqual(DYNAMIC)

      expect(
        contextlessEvaluateFormula(
          functionFormula('add', {
            package: 'my-package',
            arguments: [arg(valueFormula(1), '0'), arg(valueFormula(2), '1')],
          }),
          emptyCtx,
        ),
      ).toEqual(DYNAMIC)
    })

    test('respects custom project formula definitions that shadow built-in names', () => {
      const call = functionFormula('multiply', {
        arguments: [arg(valueFormula(2), '0'), arg(valueFormula(3), '1')],
      })

      // Custom project formula calling an impure built-in must NOT be treated as pure built-in
      expect(
        contextlessEvaluateFormula(call, {
          component: undefined,
          formulas: {
            multiply: {
              name: 'multiply',
              arguments: [],
              formula: functionFormula('@toddle/now'),
            },
          },
        }),
      ).toEqual(DYNAMIC)

      // Code formula shadowing a built-in name must NOT be treated as pure built-in
      expect(
        contextlessEvaluateFormula(call, {
          component: undefined,
          formulas: {
            multiply: {
              name: 'multiply',
              arguments: [],
              handler: 'return Date.now()',
            },
          },
        }),
      ).toEqual(DYNAMIC)
    })

    test('evaluates higher-order built-ins with callbacks using Args', () => {
      const mapFormula = functionFormula('@toddle/map', {
        arguments: [
          arg(
            arrayFormula(valueFormula(1), valueFormula(2), valueFormula(3)),
            'Array',
          ),
          fnArg(
            functionFormula('@toddle/multiply', {
              arguments: [
                arg(pathFormula(['Args', 'item']), '0'),
                arg(valueFormula(2), '1'),
              ],
            }),
          ),
        ],
      })

      expect(contextlessEvaluateFormula(mapFormula, emptyCtx)).toEqual(
        staticResult([2, 4, 6]),
      )

      const reduceFormula = functionFormula('@toddle/reduce', {
        arguments: [
          arg(
            arrayFormula(valueFormula(1), valueFormula(2), valueFormula(3)),
            'Array',
          ),
          fnArg(
            functionFormula('@toddle/add', {
              arguments: [
                arg(pathFormula(['Args', 'result']), '0'),
                arg(pathFormula(['Args', 'item']), '1'),
              ],
            }),
          ),
          arg(valueFormula(0), 'Initial value'),
        ],
      })

      expect(contextlessEvaluateFormula(reduceFormula, emptyCtx)).toEqual(
        staticResult(6),
      )
    })

    test('marks higher-order built-ins dynamic when callback captures parent scope or external state', () => {
      const withParentCapture = functionFormula('@toddle/map', {
        arguments: [
          arg(arrayFormula(valueFormula(1)), 'Array'),
          fnArg(
            functionFormula('@toddle/add', {
              arguments: [
                arg(pathFormula(['Args', 'item']), '0'),
                arg(pathFormula(['Args', '@toddle.parent', 'offset']), '1'),
              ],
            }),
          ),
        ],
      })

      const withVariable = functionFormula('@toddle/map', {
        arguments: [
          arg(arrayFormula(valueFormula(1)), 'Array'),
          fnArg(
            functionFormula('@toddle/add', {
              arguments: [
                arg(pathFormula(['Args', 'item']), '0'),
                arg(pathFormula(['Variables', 'offset']), '1'),
              ],
            }),
          ),
        ],
      })

      expect(contextlessEvaluateFormula(withParentCapture, emptyCtx)).toEqual(
        DYNAMIC,
      )
      expect(contextlessEvaluateFormula(withVariable, emptyCtx)).toEqual(
        DYNAMIC,
      )
    })
  })

  describe('project, package, and component formulas', () => {
    test('evaluates regular project formulas including branching on Args', () => {
      const ctx: EvaluationContext = {
        component: undefined,
        formulas: {
          abs: {
            name: 'abs',
            arguments: [{ name: 'x' }],
            formula: switchOp(
              [
                {
                  condition: functionFormula('@toddle/lessThan', {
                    arguments: [
                      arg(pathFormula(['Args', 'x']), '0'),
                      arg(valueFormula(0), '1'),
                    ],
                  }),
                  formula: functionFormula('@toddle/multiply', {
                    arguments: [
                      arg(pathFormula(['Args', 'x']), '0'),
                      arg(valueFormula(-1), '1'),
                    ],
                  }),
                },
              ],
              pathFormula(['Args', 'x']),
            ),
          },
          alwaysNull: {
            name: 'alwaysNull',
            arguments: [],
            formula: valueFormula(null),
          },
        },
      }

      expect(
        contextlessEvaluateFormula(
          functionFormula('abs', { arguments: [arg(valueFormula(-7), 'x')] }),
          ctx,
        ),
      ).toEqual(staticResult(7))

      expect(
        contextlessEvaluateFormula(functionFormula('alwaysNull'), ctx),
      ).toEqual(staticResult(null))
    })

    test('treats code formulas and cyclic formulas as dynamic', () => {
      const ctx: EvaluationContext = {
        component: undefined,
        formulas: {
          codeFn: {
            name: 'codeFn',
            arguments: [],
            handler: 'return 1',
          },
          cycleA: {
            name: 'cycleA',
            arguments: [],
            formula: functionFormula('cycleB'),
          },
          cycleB: {
            name: 'cycleB',
            arguments: [],
            formula: functionFormula('cycleA'),
          },
        },
      }

      expect(
        contextlessEvaluateFormula(functionFormula('codeFn'), ctx),
      ).toEqual(DYNAMIC)
      expect(
        contextlessEvaluateFormula(functionFormula('cycleA'), ctx),
      ).toEqual(DYNAMIC)
    })

    test('preserves package context when a package formula calls an unqualified helper', () => {
      const ctx: EvaluationContext = {
        component: undefined,
        formulas: {
          // Pure project helper with the same name as the impure package helper
          helper: {
            name: 'helper',
            arguments: [],
            formula: valueFormula(42),
          },
        },
        packages: {
          'my-pkg': {
            formulas: {
              entry: {
                name: 'entry',
                arguments: [],
                formula: functionFormula('helper'),
              },
              helper: {
                name: 'helper',
                arguments: [],
                formula: functionFormula('@toddle/now'),
              },
              pureEntry: {
                name: 'pureEntry',
                arguments: [{ name: 'x' }],
                formula: functionFormula('pureHelper', {
                  arguments: [arg(pathFormula(['Args', 'x']), 'x')],
                }),
              },
              pureHelper: {
                name: 'pureHelper',
                arguments: [{ name: 'x' }],
                formula: functionFormula('@toddle/add', {
                  arguments: [
                    arg(pathFormula(['Args', 'x']), '0'),
                    arg(valueFormula(1), '1'),
                  ],
                }),
              },
            },
          },
        },
      }

      // Must resolve my-pkg:helper (impure), NOT root:helper (pure)
      expect(
        contextlessEvaluateFormula(
          functionFormula('entry', { package: 'my-pkg' }),
          ctx,
        ),
      ).toEqual(DYNAMIC)

      // Must resolve my-pkg:pureHelper and evaluate concretely
      expect(
        contextlessEvaluateFormula(
          functionFormula('pureEntry', {
            package: 'my-pkg',
            arguments: [arg(valueFormula(4), 'x')],
          }),
          ctx,
        ),
      ).toEqual(staticResult(5))
    })

    test('evaluates component (apply) formulas and handles missing/dynamic/cyclic ones', () => {
      const component = createComponent({
        double: {
          name: 'double',
          arguments: [{ name: 'n', testValue: null }],
          formula: functionFormula('@toddle/multiply', {
            arguments: [
              arg(pathFormula(['Args', 'n']), '0'),
              arg(valueFormula(2), '1'),
            ],
          }),
        },
        alwaysNull: {
          name: 'alwaysNull',
          arguments: [],
          formula: valueFormula(null),
        },
        readsVar: {
          name: 'readsVar',
          arguments: [],
          formula: pathFormula(['Variables', 'x']),
        },
        selfCycle: {
          name: 'selfCycle',
          arguments: [],
          formula: applyOp('selfCycle'),
        },
      })

      const ctx: EvaluationContext = { component }

      expect(
        contextlessEvaluateFormula(
          applyOp('double', [arg(valueFormula(6), 'n')]),
          ctx,
        ),
      ).toEqual(staticResult(12))

      expect(contextlessEvaluateFormula(applyOp('alwaysNull'), ctx)).toEqual(
        staticResult(null),
      )

      expect(contextlessEvaluateFormula(applyOp('readsVar'), ctx)).toEqual(
        DYNAMIC,
      )

      expect(contextlessEvaluateFormula(applyOp('selfCycle'), ctx)).toEqual(
        DYNAMIC,
      )

      expect(contextlessEvaluateFormula(applyOp('missing'), ctx)).toEqual(
        DYNAMIC,
      )
    })
  })
})

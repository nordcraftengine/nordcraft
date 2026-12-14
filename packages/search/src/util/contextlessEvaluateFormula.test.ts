import {
  functionFormula,
  pathFormula,
  valueFormula,
  type ApplyOperation,
  type ArrayOperation,
  type Component,
  type Formula,
  type FormulaHandler,
  type FunctionArgument,
  type ObjectOperation,
  type RecordOperation,
  type SwitchOperation,
} from '@nordcraft/core'
import { describe, expect, test } from 'bun:test'
import {
  contextlessEvaluateFormula,
  type ContextlessEvaluation,
  type EvaluationContext,
} from './contextlessEvaluateFormula'
import { PURE_LIB_FORMULAS } from './pureLibFormulas'

const stdLibModulePath = '../../../lib/dist/formulas.js'
const libFormulaModules = (await import(stdLibModulePath)) as Record<
  string,
  { default: FormulaHandler }
>

/**
 * Std-lib formulas that must NOT be classified as pure/static
 * because they are non-deterministic, environment/locale/timezone-dependent, or unbounded.
 */
const NON_STATIC_LIB_FORMULAS: ReadonlySet<string> = new Set([
  'Id',
  'branchName',
  'canShare',
  'currentURL',
  'dateFromString',
  'formatDate',
  'formatNumber',
  'getCookie',
  'getElementById',
  'getFromLocalStorage',
  'getFromSessionStorage',
  'getHttpOnlyCookie',
  'isServer',
  'languages',
  'now',
  'randomNumber',
  'range',
  'shuffle',
  'userAgent',
])

const getStdLibFormula = (name: string): FormulaHandler | undefined => {
  const key = name.startsWith('@toddle/') ? name.slice(8) : name
  return libFormulaModules[key]?.default
}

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

const withHandlers = (
  extra: Partial<EvaluationContext> = {},
): EvaluationContext => ({
  component: undefined,
  ...extra,
  toddle: {
    getFormula: getStdLibFormula,
    ...extra.toddle,
  },
})

const DYNAMIC = {
  isStatic: false,
  hasResult: false,
  result: undefined,
} satisfies ContextlessEvaluation

const STATIC_UNKNOWN = {
  isStatic: true,
  hasResult: false,
  result: undefined,
} satisfies ContextlessEvaluation

const staticVal = (result: unknown) =>
  ({
    isStatic: true,
    hasResult: true,
    result,
  }) satisfies ContextlessEvaluation

const createComponent = (formulas: Component['formulas']): Component => ({
  name: 'TestComponent',
  formulas,
})

describe('PURE_LIB_FORMULAS classification', () => {
  test('matches all @nordcraft/std-lib formulas excluding NON_STATIC_LIB_FORMULAS', () => {
    const stdLibKeys = Object.keys(libFormulaModules)
    const expectedPure = stdLibKeys
      .filter((name) => !NON_STATIC_LIB_FORMULAS.has(name))
      .sort()

    expect(Array.from(PURE_LIB_FORMULAS).sort()).toEqual(expectedPure)
  })

  test('NON_STATIC_LIB_FORMULAS only references existing @nordcraft/std-lib formulas', () => {
    const stdLibKeys = new Set(Object.keys(libFormulaModules))
    const unknownExclusions = Array.from(NON_STATIC_LIB_FORMULAS).filter(
      (name) => !stdLibKeys.has(name),
    )

    expect(unknownExclusions).toEqual([])
  })
})

describe('contextlessEvaluateFormula', () => {
  describe('values and missing formulas', () => {
    test.each([
      ['null formula', null, staticVal(null)],
      ['undefined formula', undefined, staticVal(undefined)],
      ['boolean value', valueFormula(true), staticVal(true)],
      ['number value', valueFormula(0), staticVal(0)],
      ['string value', valueFormula('hello'), staticVal('hello')],
      ['null value', valueFormula(null), staticVal(null)],
      ['undefined value', valueFormula(undefined), staticVal(undefined)],
    ])('evaluates %s', (_label, formula, expected) => {
      expect(contextlessEvaluateFormula(formula, emptyCtx)).toEqual(expected)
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
        staticVal([1, [2]]),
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
        functionFormula('@toddle/add', {
          arguments: [arg(valueFormula(1), '0'), arg(valueFormula(2), '1')],
        }),
      )
      expect(contextlessEvaluateFormula(formula, emptyCtx)).toEqual(
        STATIC_UNKNOWN,
      )
    })

    test('evaluates static object and record formulas', () => {
      const entries = { a: valueFormula(1), b: valueFormula('two') }
      expect(
        contextlessEvaluateFormula(objectFormula(entries), emptyCtx),
      ).toEqual(staticVal({ a: 1, b: 'two' }))
      expect(
        contextlessEvaluateFormula(recordFormula(entries), emptyCtx),
      ).toEqual(staticVal({ a: 1, b: 'two' }))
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
      const entries = {
        a: functionFormula('@toddle/add', {
          arguments: [arg(valueFormula(1), '0'), arg(valueFormula(2), '1')],
        }),
      }
      expect(
        contextlessEvaluateFormula(objectFormula(entries), emptyCtx),
      ).toEqual(STATIC_UNKNOWN)
      expect(
        contextlessEvaluateFormula(recordFormula(entries), emptyCtx),
      ).toEqual(STATIC_UNKNOWN)
    })
  })

  describe('and / or formulas', () => {
    test('uses toBoolean semantics and handles empty argument lists', () => {
      expect(
        contextlessEvaluateFormula({ type: 'and', arguments: [] }, emptyCtx),
      ).toEqual(staticVal(true))
      expect(
        contextlessEvaluateFormula({ type: 'or', arguments: [] }, emptyCtx),
      ).toEqual(staticVal(false))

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
      ).toEqual(staticVal(true))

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
      ).toEqual(staticVal(false))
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
      ).toEqual(staticVal(false))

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
      ).toEqual(staticVal(true))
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

    test('preserves static-unknown when pure arguments lack handlers', () => {
      const pureCall = functionFormula('@toddle/greaterThan', {
        arguments: [arg(valueFormula(2), '0'), arg(valueFormula(1), '1')],
      })

      expect(
        contextlessEvaluateFormula(
          {
            type: 'and',
            arguments: [{ formula: valueFormula(true) }, { formula: pureCall }],
          },
          emptyCtx,
        ),
      ).toEqual(STATIC_UNKNOWN)

      expect(
        contextlessEvaluateFormula(
          {
            type: 'and',
            arguments: [
              { formula: valueFormula(false) },
              { formula: pureCall },
            ],
          },
          emptyCtx,
        ),
      ).toEqual(staticVal(false))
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
        staticVal('matched'),
      )
    })

    test('falls back to default when all conditions are statically falsy', () => {
      const formula = switchOp(
        [{ condition: valueFormula(null), formula: valueFormula('no') }],
        valueFormula('default'),
      )

      expect(contextlessEvaluateFormula(formula, emptyCtx)).toEqual(
        staticVal('default'),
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
      const unevaluatedCond = functionFormula('@toddle/greaterThan', {
        arguments: [arg(valueFormula(2), '0'), arg(valueFormula(1), '1')],
      })

      expect(
        contextlessEvaluateFormula(
          switchOp(
            [{ condition: unevaluatedCond, formula: valueFormula('yes') }],
            valueFormula('no'),
          ),
          emptyCtx,
        ),
      ).toEqual(STATIC_UNKNOWN)

      expect(
        contextlessEvaluateFormula(
          switchOp(
            [{ condition: unevaluatedCond, formula: valueFormula('yes') }],
            pathFormula(['Variables', 'dynamicDefault']),
          ),
          emptyCtx,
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
      'evaluates pure built-in $label with and without handlers',
      ({ name, values, expected }) => {
        const formula = functionFormula(name, {
          arguments: values.map((v, i) => arg(valueFormula(v), String(i))),
        })

        expect(contextlessEvaluateFormula(formula, emptyCtx)).toEqual(
          STATIC_UNKNOWN,
        )
        expect(contextlessEvaluateFormula(formula, withHandlers())).toEqual(
          staticVal(expected),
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
            withHandlers(),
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
          withHandlers(),
        ),
      ).toEqual(DYNAMIC)

      expect(
        contextlessEvaluateFormula(
          functionFormula('add', {
            package: 'my-package',
            arguments: [arg(valueFormula(1), '0'), arg(valueFormula(2), '1')],
          }),
          withHandlers(),
        ),
      ).toEqual(DYNAMIC)
    })

    test('respects custom project formula definitions that shadow built-in names', () => {
      const call = functionFormula('multiply', {
        arguments: [arg(valueFormula(2), '0'), arg(valueFormula(3), '1')],
      })

      // Custom project formula calling an impure built-in must NOT be treated as pure built-in
      expect(
        contextlessEvaluateFormula(
          call,
          withHandlers({
            formulas: {
              multiply: {
                name: 'multiply',
                arguments: [],
                formula: functionFormula('@toddle/now'),
              },
            },
          }),
        ),
      ).toEqual(DYNAMIC)

      // Code formula shadowing a built-in name must NOT be treated as pure built-in
      expect(
        contextlessEvaluateFormula(
          call,
          withHandlers({
            formulas: {
              multiply: {
                name: 'multiply',
                arguments: [],
                handler: 'return Date.now()',
              },
            },
          }),
        ),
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
        STATIC_UNKNOWN,
      )
      expect(contextlessEvaluateFormula(mapFormula, withHandlers())).toEqual(
        staticVal([2, 4, 6]),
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

      expect(contextlessEvaluateFormula(reduceFormula, withHandlers())).toEqual(
        staticVal(6),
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

      expect(
        contextlessEvaluateFormula(withParentCapture, withHandlers()),
      ).toEqual(DYNAMIC)
      expect(contextlessEvaluateFormula(withVariable, withHandlers())).toEqual(
        DYNAMIC,
      )
    })
  })

  describe('project, package, and component formulas', () => {
    test('evaluates regular project formulas including branching on Args', () => {
      const ctx = withHandlers({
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
      })

      expect(
        contextlessEvaluateFormula(
          functionFormula('abs', { arguments: [arg(valueFormula(-7), 'x')] }),
          ctx,
        ),
      ).toEqual(staticVal(7))

      expect(
        contextlessEvaluateFormula(functionFormula('alwaysNull'), {
          component: undefined,
          formulas: ctx.formulas,
        }),
      ).toEqual(staticVal(null))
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
      const ctx = withHandlers({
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
      })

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
      ).toEqual(staticVal(5))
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

      const ctx = withHandlers({ component })

      expect(
        contextlessEvaluateFormula(
          applyOp('double', [arg(valueFormula(6), 'n')]),
          ctx,
        ),
      ).toEqual(staticVal(12))

      expect(
        contextlessEvaluateFormula(applyOp('alwaysNull'), { component }),
      ).toEqual(staticVal(null))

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

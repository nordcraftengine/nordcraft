import {
  functionFormula,
  valueFormula,
  type FormulaHandler,
  type FormulaLookup,
} from '@nordcraft/core'
import { afterEach, describe, expect, test } from 'bun:test'
import {
  lookupBuiltinFormula,
  lookupCustomFormula,
  STATIC_UNKNOWN,
  stripBuiltinPrefix,
  tryApplyFormula,
  type ContextlessEvaluation,
  type EvaluationContext,
} from './contextlessEvaluateFormula.helpers'

const stdLibModulePath = '../../../lib/dist/formulas.js'
const libFormulaModules = (await import(stdLibModulePath)) as Record<
  string,
  { default: FormulaHandler }
>

const getStdLibFormula: FormulaLookup = (name) => {
  const key = stripBuiltinPrefix(name)
  return libFormulaModules[key]?.default
}

const emptyCtx: EvaluationContext = { component: undefined }

describe('contextlessEvaluateFormula.helpers', () => {
  describe('stripBuiltinPrefix', () => {
    test('strips the @toddle/ prefix when present', () => {
      expect(stripBuiltinPrefix('@toddle/add')).toBe('add')
      expect(stripBuiltinPrefix('add')).toBe('add')
      expect(stripBuiltinPrefix('customFormula')).toBe('customFormula')
    })
  })

  describe('lookupBuiltinFormula', () => {
    test('resolves exact, prefixed, and unprefixed handler keys', () => {
      const addHandler: FormulaHandler = () => null
      const prefixedLookup: FormulaLookup = (name) =>
        name === '@toddle/add' ? addHandler : undefined
      const unprefixedLookup: FormulaLookup = (name) =>
        name === 'add' ? addHandler : undefined

      expect(lookupBuiltinFormula(undefined, '@toddle/add')).toBe(undefined)
      expect(lookupBuiltinFormula(prefixedLookup, 'add')).toBe(addHandler)
      expect(lookupBuiltinFormula(prefixedLookup, '@toddle/add')).toBe(
        addHandler,
      )
      expect(lookupBuiltinFormula(unprefixedLookup, '@toddle/add')).toBe(
        addHandler,
      )
      expect(lookupBuiltinFormula(prefixedLookup, '@toddle/missing')).toBe(
        undefined,
      )
    })
  })

  describe('lookupCustomFormula', () => {
    test('resolves root formulas, package formulas, and getCustomFormula fallback', () => {
      const rootFormula = {
        name: 'myFn',
        arguments: [],
        formula: valueFormula(1),
      }
      const pkgFormula = {
        name: 'myFn',
        arguments: [],
        formula: valueFormula(2),
      }
      const fallbackFormula = {
        name: 'fallbackFn',
        arguments: [],
        formula: valueFormula(3),
      }

      const ctx: EvaluationContext = {
        component: undefined,
        formulas: { myFn: rootFormula },
        packages: {
          'my-pkg': { formulas: { myFn: pkgFormula } },
        },
        toddle: {
          getCustomFormula: (name) =>
            name === 'fallbackFn' ? fallbackFormula : undefined,
        },
      }

      expect(lookupCustomFormula('myFn', undefined, ctx)).toEqual(rootFormula)
      expect(lookupCustomFormula('myFn', 'my-pkg', ctx)).toEqual(pkgFormula)
      expect(lookupCustomFormula('fallbackFn', undefined, ctx)).toEqual(
        fallbackFormula,
      )
      expect(lookupCustomFormula('missing', undefined, ctx)).toBe(undefined)
    })
  })

  describe('tryApplyFormula', () => {
    const globalObj: typeof globalThis & {
      toddle?: { getFormula?: FormulaLookup }
    } = globalThis
    const originalToddle = globalObj.toddle

    afterEach(() => {
      if (originalToddle === undefined) {
        delete globalObj.toddle
      } else {
        globalObj.toddle = originalToddle
      }
    })

    const addCall = functionFormula('@toddle/add', {
      arguments: [
        { name: '0', formula: valueFormula(2) },
        { name: '1', formula: valueFormula(3) },
      ],
    })

    test('skips concrete execution inside function scope', () => {
      expect(
        tryApplyFormula(
          addCall,
          { component: undefined, toddle: { getFormula: getStdLibFormula } },
          { inFunctionScope: true },
        ),
      ).toEqual(STATIC_UNKNOWN)
    })

    test('returns STATIC_UNKNOWN when no handler is registered', () => {
      expect(tryApplyFormula(addCall, emptyCtx)).toEqual(STATIC_UNKNOWN)
    })

    test('evaluates concretely using ctx.toddle.getFormula', () => {
      expect(
        tryApplyFormula(addCall, {
          component: undefined,
          toddle: { getFormula: getStdLibFormula },
        }),
      ).toEqual({
        isStatic: true,
        isEvaluated: true,
        result: 5,
      } satisfies ContextlessEvaluation)
    })

    test('falls back to globalThis.toddle.getFormula when ctx.toddle is omitted', () => {
      globalObj.toddle = { getFormula: getStdLibFormula }

      expect(tryApplyFormula(addCall, emptyCtx)).toEqual({
        isStatic: true,
        isEvaluated: true,
        result: 5,
      } satisfies ContextlessEvaluation)
    })
  })
})

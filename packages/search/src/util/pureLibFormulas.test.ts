import type { FormulaHandler } from '@nordcraft/core'
import { describe, expect, test } from 'bun:test'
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

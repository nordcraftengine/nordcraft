import {
  actions as libActions,
  formulas as libFormulas,
} from '@nordcraft/std-lib/lib'

export const BUILTIN_FORMULA_NAMES = new Set(Object.keys(libFormulas))
export const BUILTIN_ACTION_NAMES = new Set(Object.keys(libActions))

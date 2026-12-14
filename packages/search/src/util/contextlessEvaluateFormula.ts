import {
  contextlessEvaluateFormula as evaluateFormula,
  type Component,
  type Formula,
  type Nullable,
} from '@nordcraft/core'
import type { Base } from '../types'

export const contextlessEvaluateFormula = (
  formula: Nullable<Formula>,
  ctx: {
    component: Component | undefined
    files: Base['files']
  },
) =>
  evaluateFormula(formula, {
    component: ctx.component,
    formulas: ctx.files.formulas,
    packages: ctx.files.packages,
  })

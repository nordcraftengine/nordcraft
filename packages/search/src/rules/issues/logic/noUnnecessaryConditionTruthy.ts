import { toBoolean } from '@nordcraft/core'
import type { FormulaNode, IssueRule } from '../../../types'
import { contextlessEvaluateFormula } from '../../../util/contextlessEvaluateFormula'

export const noUnnecessaryConditionTruthy: IssueRule<unknown, FormulaNode> = {
  code: 'no-unnecessary-condition-truthy',
  level: 'info',
  category: 'Quality',
  nodeTypes: 'formula',
  visit: (report, { path, value, component, files }) => {
    if (value.type !== 'or') {
      return
    }

    if (
      (value.arguments ?? []).some((arg) => {
        // Objects and arrays, even empty ones, are always truthy
        if (arg.formula.type === 'object' || arg.formula.type === 'array') {
          return true
        }

        const { isStatic, isEvaluated, result } = contextlessEvaluateFormula(
          arg.formula,
          {
            component,
            formulas: files.formulas,
            packages: files.packages,
          },
        )
        return isStatic && isEvaluated && toBoolean(result)
      })
    ) {
      report({
        path,
        info: {
          title: 'Unnecessary condition',
          description:
            '**Or condition** is always truthy. Consider replacing it with a single *true* node.',
        },
      })
    }
  },
}

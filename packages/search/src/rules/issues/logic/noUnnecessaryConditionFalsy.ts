import { toBoolean } from '@nordcraft/core'
import type { FormulaNode, IssueRule } from '../../../types'
import { contextlessEvaluateFormula } from '../../../util/contextlessEvaluateFormula'

export const noUnnecessaryConditionFalsy: IssueRule<unknown, FormulaNode> = {
  code: 'no-unnecessary-condition-falsy',
  level: 'info',
  category: 'Quality',
  nodeTypes: 'formula',
  visit: (report, { path, value, component, files }) => {
    if (value.type !== 'and') {
      return
    }

    if (
      (value.arguments ?? []).some((arg) => {
        const { isStatic, isEvaluated, result } = contextlessEvaluateFormula(
          arg.formula,
          {
            component,
            formulas: files.formulas,
            packages: files.packages,
          },
        )
        return isStatic && isEvaluated && !toBoolean(result)
      })
    ) {
      report({
        path,
        info: {
          title: 'Unnecessary condition',
          description:
            '**And condition** is always falsy. Consider replacing it with a single *false* node.',
        },
      })
    }
  },
}

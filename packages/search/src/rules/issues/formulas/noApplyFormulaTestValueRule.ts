import type { ApplyOperation } from '@nordcraft/core'
import { isFormulaApplyOperation, isObject } from '@nordcraft/core'
import type { FormulaNode, IssueRule } from '../../../types'
import { removeApplyFormulaTestValue } from './noApplyFormulaTestValueRule.fix'

export const noApplyFormulaTestValueRule: IssueRule<
  {
    name: string
  },
  FormulaNode,
  FormulaNode<ApplyOperation>
> = {
  code: 'no apply formula test value',
  level: 'info',
  category: 'Quality',
  nodeTypes: 'formula',
  visit: (report, { path, value, component }) => {
    if (
      !isFormulaApplyOperation(value) ||
      !value.arguments ||
      value.arguments.length === 0
    ) {
      return
    }

    let hasTestValue = false
    for (let i = 0; i < value.arguments.length; i++) {
      const arg = value.arguments[i]
      if (isObject(arg) && Object.hasOwn(arg, 'testValue')) {
        hasTestValue = true
        break
      }
    }

    if (!hasTestValue) {
      return
    }

    const formulaName = component?.formulas?.[value.name]?.name || value.name

    report({
      path,
      info: {
        title: 'Apply formula has irrelevant testValue',
        description: `The **${formulaName}** apply formula reference has arguments with an irrelevant \`testValue\` property. Test values are only used on formula definitions and can be safely removed.`,
      },
      details: {
        name: formulaName,
      },
      fixes: ['remove-apply-formula-test-value'],
    })
  },
  fixes: {
    'remove-apply-formula-test-value': {
      fix: removeApplyFormulaTestValue,
      message: 'Remove irrelevant testValue',
      scopes: ['instance', 'component', 'project'],
    },
  },
}

export type NoApplyFormulaTestValueRuleFix = 'remove-apply-formula-test-value'

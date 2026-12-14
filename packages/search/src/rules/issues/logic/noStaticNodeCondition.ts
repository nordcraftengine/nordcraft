import type {
  FixFunction,
  FormulaNode,
  IssueRule,
  NodeType,
} from '../../../types'
import { contextlessEvaluateFormula } from '../../../util/contextlessEvaluateFormula'
import {
  removeFromPathFix,
  removeNodeFromPathFix,
} from '../../../util/removeUnused.fix'

export const noStaticNodeCondition: IssueRule<
  {
    result: ReturnType<typeof contextlessEvaluateFormula>['result']
  },
  FormulaNode
> = {
  code: 'no-static-node-condition',
  level: 'warning',
  category: 'Quality',
  nodeTypes: 'formula',
  visit: (report, { path, value, component, files }) => {
    if (!(
      path.length === 5 &&
      path[0] === 'components' &&
      path[2] === 'nodes' &&
      path[4] === 'condition'
    )) {
      return
    }

    const { isStatic, isEvaluated, result } = contextlessEvaluateFormula(
      value,
      {
        component,
        formulas: files.formulas,
        packages: files.packages,
      },
    )
    if (isStatic && isEvaluated) {
      // - if truthy: "Condition is always true, you can safely remove the condition as it will always be rendered."
      // - if falsy: "Condition is always false, you can safely remove the entire node as it will never be rendered."
      report({
        path,
        info: {
          title:
            Boolean(result) === true
              ? `Unnecessary show/hide, value is always truthy`
              : `Unnecessary show/hide, value is always falsy`,
          description:
            Boolean(result) === true
              ? `Condition always evaluates to **show** the element. Consider removing the show/hide formula.`
              : `Condition always evaluates to **hide** the element. Consider removing the element node.`,
        },
        details: {
          result,
        },
        fixes:
          Boolean(result) === true ? ['remove-condition'] : ['remove-node'],
      })
    }
  },
  fixes: {
    'remove-condition': {
      fix: removeFromPathFix,
      message: 'Remove unnecessary show/hide',
      scopes: ['instance', 'component', 'project'],
    },
    'remove-node': {
      fix: (({ data: { path, ...data } }) =>
        removeNodeFromPathFix({
          data: {
            path: path.slice(0, -1),
            ...data,
          },
        })) as FixFunction<NodeType>,
      message: 'Remove the node',
      scopes: ['instance', 'component', 'project'],
    },
  },
}

export type NoStaticNodeConditionRuleFix = 'remove-condition' | 'remove-node'

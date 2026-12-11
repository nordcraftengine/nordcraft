import type { ComponentFormulaNode, IssueRule } from '../../../types'
import { removeContextFormulaArguments } from './noContextFormulaArgumentsRule.fix'

export const noContextFormulaArgumentsRule: IssueRule<
  {
    formulaName: string
  },
  ComponentFormulaNode
> = {
  code: 'no context formula arguments',
  level: 'error',
  category: 'Quality',
  nodeTypes: 'component-formula',
  visit: (report, { value, path }) => {
    if (
      value.exposeInContext !== true ||
      !value.arguments ||
      value.arguments.length === 0
    ) {
      return
    }

    const formulaKey = String(path.at(-1))
    const formulaName =
      typeof value.name === 'string' && value.name.length > 0
        ? value.name
        : formulaKey

    report({
      path,
      info: {
        title: 'Context formula cannot have inputs',
        description: `Context formula **${formulaName}** cannot declare inputs. Formulas exposed in context do not support inputs.`,
      },
      details: {
        formulaName,
      },
      fixes: ['remove-context-formula-arguments'],
    })
  },
  fixes: {
    'remove-context-formula-arguments': {
      fix: removeContextFormulaArguments,
      message: 'Remove context formula inputs',
      scopes: ['instance', 'component', 'project'],
    },
  },
}

export type NoContextFormulaArgumentsRuleFix =
  'remove-context-formula-arguments'

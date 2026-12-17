import { BUILTIN_PREFIX } from '@nordcraft/core'
import {
  actions as libActions,
  formulas as libFormulas,
} from '@nordcraft/std-lib/lib'
import type { ActionModelNode, FormulaNode, IssueRule } from '../../../types'

const BUILTIN_FORMULA_NAMES = new Set(Object.keys(libFormulas))
const BUILTIN_ACTION_NAMES = new Set(Object.keys(libActions))

export const unknownBuiltinRule: IssueRule<
  { name: string; kind: 'formula' | 'action' },
  FormulaNode | ActionModelNode
> = {
  code: 'unknown builtin',
  level: 'error',
  category: 'Unknown Reference',
  nodeTypes: ['formula', 'action-model'],
  visit: (report, { path, value, nodeType }) => {
    if (nodeType === 'formula') {
      if (
        value.type !== 'function' ||
        typeof value.name !== 'string' ||
        !value.name.startsWith(BUILTIN_PREFIX) ||
        BUILTIN_FORMULA_NAMES.has(value.name)
      ) {
        return
      }
      const description = BUILTIN_ACTION_NAMES.has(value.name)
        ? `**${value.name}** is a built-in action, not a formula. Using an unknown formula will always return *Null*.`
        : `**${value.name}** does not exist as a built-in formula. Using an unknown formula will always return *Null*.`
      report({
        path,
        info: {
          title: 'Unknown built-in formula',
          description,
        },
        details: { name: value.name, kind: 'formula' },
      })
      return
    }

    if (
      (value.type !== undefined && value.type !== 'Custom') ||
      typeof value.name !== 'string' ||
      !value.name.startsWith(BUILTIN_PREFIX) ||
      BUILTIN_ACTION_NAMES.has(value.name)
    ) {
      return
    }
    const description = BUILTIN_FORMULA_NAMES.has(value.name)
      ? `**${value.name}** is a built-in formula, not an action. Using an unknown action will have no effect.`
      : `**${value.name}** does not exist as a built-in action. Using an unknown action will have no effect.`
    report({
      path,
      info: {
        title: 'Unknown built-in action',
        description,
      },
      details: { name: value.name, kind: 'action' },
    })
  },
}

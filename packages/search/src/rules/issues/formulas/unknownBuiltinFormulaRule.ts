import { BUILTIN_PREFIX } from '@nordcraft/core'
import type { FormulaNode, IssueRule } from '../../../types'
import {
  BUILTIN_ACTION_NAMES,
  BUILTIN_FORMULA_NAMES,
} from '../../../util/builtins'

export const unknownBuiltinFormulaRule: IssueRule<
  { name: string },
  FormulaNode
> = {
  code: 'unknown builtin formula',
  level: 'error',
  category: 'Unknown Reference',
  nodeTypes: 'formula',
  visit: (report, { path, value }) => {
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
      details: { name: value.name },
    })
  },
}

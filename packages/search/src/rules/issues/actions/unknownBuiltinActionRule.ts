import { BUILTIN_PREFIX } from '@nordcraft/core'
import type { ActionModelNode, IssueRule } from '../../../types'
import {
  BUILTIN_ACTION_NAMES,
  BUILTIN_FORMULA_NAMES,
} from '../../../util/builtins'

export const unknownBuiltinActionRule: IssueRule<
  { name: string },
  ActionModelNode
> = {
  code: 'unknown builtin action',
  level: 'error',
  category: 'Unknown Reference',
  nodeTypes: 'action-model',
  visit: (report, { path, value }) => {
    if (
      (value.type != null && value.type !== 'Custom') ||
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
      details: { name: value.name },
    })
  },
}

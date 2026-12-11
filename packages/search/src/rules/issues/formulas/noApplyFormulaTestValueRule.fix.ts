import type { ApplyOperation } from '@nordcraft/core'
import { isObject, omitKeys } from '@nordcraft/core'
import type { FixFunction, FormulaNode } from '../../../types'

export const removeApplyFormulaTestValue: FixFunction<
  FormulaNode<ApplyOperation>,
  {
    name: string
  }
> = ({ data: { path, value } }) => {
  if (!value.arguments || value.arguments.length === 0) {
    return
  }

  return {
    path: [...path, 'arguments'],
    value: value.arguments.map((arg) =>
      isObject(arg) && Object.hasOwn(arg, 'testValue')
        ? omitKeys(arg, ['testValue'])
        : arg,
    ),
  }
}

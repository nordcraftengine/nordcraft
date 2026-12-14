import type { ComponentWorkflowNode, FixFunction } from '../../../types'

export const removeWorkflowTestValue: FixFunction<
  ComponentWorkflowNode,
  {
    name: string
  }
> = ({ data: { path } }) => ({
  path: [...path, 'testValue'],
  delete: true,
})

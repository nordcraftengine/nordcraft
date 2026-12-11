import type { CustomActionModelEventNode, FixFunction } from '../../../types'

export const removeActionEventDummyEvent: FixFunction<
  CustomActionModelEventNode,
  {
    name: string
  }
> = ({ data: { path } }) => ({
  path: [...path, 'dummyEvent'],
  delete: true,
})

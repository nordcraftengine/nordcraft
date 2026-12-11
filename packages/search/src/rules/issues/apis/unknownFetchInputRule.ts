import { get } from '@nordcraft/core'
import type { ActionModelNode, FixFunction, IssueRule } from '../../../types'
import { removeFromPathFix } from '../../../util/removeUnused.fix'

export const unknownFetchInputRule: IssueRule<
  {
    name: string
  },
  ActionModelNode,
  ActionModelNode
> = {
  code: 'unknown fetch input',
  level: 'warning',
  category: 'Unknown Reference',
  nodeTypes: 'action-model',
  visit: (report, { path, files, value }) => {
    if (
      value.type !== 'Fetch' ||
      Object.keys(value.inputs ?? {}).length === 0
    ) {
      return
    }
    const [components, componentName] = path
    const targetApi = get(files, [components, componentName, 'apis', value.api])
    if (!targetApi) {
      return
    }
    const validInputs = new Set(Object.keys(targetApi.inputs ?? {}))
    for (const inputName of Object.keys(value.inputs ?? {})) {
      if (!validInputs.has(inputName)) {
        report({
          path,
          info: {
            title: 'Unknown API input override',
            description: `**${inputName}** does not exist as an input on the API. Either add the input on the API, or delete the override.`,
          },
          details: { name: inputName },
          fixes: ['delete-fetch-input'],
        })
      }
    }
  },
  fixes: {
    'delete-fetch-input': {
      fix: deleteUnknownFetchInputFix,
      message: 'Delete the input override',
      scopes: ['instance', 'component', 'project'],
    },
  },
}

function deleteUnknownFetchInputFix(
  args: Parameters<FixFunction<ActionModelNode, { name: string }>>[0],
): ReturnType<FixFunction<ActionModelNode, { name: string }>> {
  const inputToRemove = args.details?.name
  if (typeof inputToRemove !== 'string') {
    return
  }
  return removeFromPathFix({
    ...args,
    data: {
      ...args.data,
      path: [...args.data.path, 'inputs', inputToRemove],
    },
  })
}

export type DeleteFetchInputFix = 'delete-fetch-input'

import { get } from '@nordcraft/core'
import type {
  ActionModelNode,
  FixFunctionArgs,
  IssueRule,
} from '../../../types'

export const noPostNavigateAction: IssueRule<
  { parameter: string },
  ActionModelNode,
  ActionModelNode
> = {
  code: 'no post navigate action',
  level: 'warning',
  category: 'Quality',
  nodeTypes: 'action-model',
  visit: (report, { path, value, files }) => {
    if (value.type !== undefined || value.name !== '@toddle/gotToURL') {
      return
    }
    const actionsArrayPath = path.slice(0, -1)
    const actions = get(files, actionsArrayPath)
    if (!Array.isArray(actions)) {
      return
    }
    const _actionIndex = path.at(-1)
    if (_actionIndex === undefined) {
      return
    }
    const actionIndex = Number(_actionIndex)
    if (actionIndex < actions.length - 1) {
      // If the action is not the last one in the array, report it
      report({
        path,
        info: {
          title: 'Avoid actions after "Go to URL" action',
          description: `The "Go to URL" action should be the last action in a workflow, as subsequent actions might not be evaluated before the browser navigates to the new URL.`,
        },
        fixes: ['delete-following-actions'],
      })
    }
  },
  fixes: {
    'delete-following-actions': {
      fix: ({ data: { path, files } }: FixFunctionArgs<ActionModelNode>) => {
        const actionsArrayPath = path.slice(0, -1)
        const actions = get(files, actionsArrayPath)
        const actionIndex = path.at(-1)
        if (actionIndex === undefined || !Array.isArray(actions)) {
          return
        }
        return {
          path: actionsArrayPath,
          value: actions.slice(0, Number(actionIndex) + 1),
        }
      },
      message: 'Delete the following actions',
      scopes: ['instance', 'component', 'project'],
    },
  },
}

export type NoPostNavigateActionRuleFix = 'delete-following-actions'

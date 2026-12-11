import type { CustomActionModel } from '@nordcraft/core'
import type { ActionModelNode, IssueRule } from '../../../types'
import { isLegacyAction } from '../../../util/helpers'
import { replaceLegacyAction } from './legacyActionRule.fix'

export const legacyActionRule: IssueRule<
  {
    name: string
  },
  ActionModelNode,
  ActionModelNode<CustomActionModel>
> = {
  code: 'legacy action',
  level: 'warning',
  category: 'Deprecation',
  nodeTypes: 'action-model',
  visit: (report, { path, value }) => {
    if (isLegacyAction(value)) {
      let details: { name: string } | undefined
      if ('name' in value) {
        details = {
          name: value.name,
        }
      }
      report({
        path,
        info: {
          title: 'Legacy action',
          description:
            value.name === '@toddle/setSessionCookies'
              ? `**Set session cookies** is deprecated. We recommend using the [Set HttpOnly cookie action](https://docs.nordcraft.com/references/actions#set-http-only-cookie) instead.`
              : `**${value.name}** is deprecated. Replace it with the corresponding core action.`,
        },
        details,
        fixes: unfixableLegacyActions.has(value.name)
          ? undefined
          : !formulaNamedActions.includes(value.name) ||
              // Check if the first argument is a value formula with a string value
              (value.arguments?.[0]?.formula?.type === 'value' &&
                typeof value.arguments[0].formula.value === 'string')
            ? ['replace-legacy-action']
            : undefined,
      })
    }
  },
  fixes: {
    'replace-legacy-action': {
      fix: replaceLegacyAction,
      message: 'Replace the legacy action with the modern version',
      scopes: ['instance', 'component', 'project'],
    },
  },
}

// These actions take a first argument which is a formula as the name
// of the thing to update/trigger. We can only safely autofix these if
// the argument is a value operation and a string
const formulaNamedActions = [
  'UpdateVariable',
  'Update Variable',
  'TriggerEvent',
]

const unfixableLegacyActions = new Set([
  'CopyToClipboard', // Previously, this action would JSON stringify non-string inputs
  'Update URL parameter', // The user will need to pick a history mode (push/replace)
  'Fetch', // This was mainly used for APIs v1
  '@toddle/setSessionCookies', // The new 'Set cookie' action takes more arguments
])

export type LegacyActionRuleFix = 'replace-legacy-action'

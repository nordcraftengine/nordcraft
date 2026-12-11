import { isObject } from '@nordcraft/core'
import type { CustomActionModelEventNode, IssueRule } from '../../../types'
import { removeActionEventDummyEvent } from './noActionEventDummyEventRule.fix'

export const noActionEventDummyEventRule: IssueRule<
  {
    name: string
  },
  CustomActionModelEventNode
> = {
  code: 'no action event dummy event',
  level: 'info',
  category: 'Quality',
  nodeTypes: 'action-custom-model-event',
  visit: (report, { path, value }) => {
    const { action, event, eventName } = value
    if (!isObject(event) || !Object.hasOwn(event, 'dummyEvent')) {
      return
    }

    report({
      path,
      info: {
        title: 'Action event has irrelevant dummyEvent',
        description: `The **${eventName}** event handler on **${action.name}** has an irrelevant \`dummyEvent\` property. Dummy events are only used on action definitions and can be safely removed.`,
      },
      details: {
        name: eventName,
      },
      fixes: ['remove-action-event-dummy-event'],
    })
  },
  fixes: {
    'remove-action-event-dummy-event': {
      fix: removeActionEventDummyEvent,
      message: 'Remove dummyEvent property',
      scopes: ['instance', 'component', 'project'],
    },
  },
}

export type NoActionEventDummyEventRuleFix = 'remove-action-event-dummy-event'

import type { ActionModel } from '@nordcraft/core'
import { isObject } from '@nordcraft/core'
import type { ActionModelNode, IssueRule } from '../../../types'
import {
  FETCH_CALLBACK_KEYS,
  IRRELEVANT_CUSTOM_ACTION_ARGUMENT_KEYS,
  IRRELEVANT_CUSTOM_ACTION_EVENT_KEYS,
  IRRELEVANT_CUSTOM_ACTION_KEYS,
  removeActionReferenceMetadata,
} from './noActionReferenceMetadataRule.fix'

const hasIrrelevantActionMetadata = (value: ActionModel) => {
  if (
    value.type === 'Custom' ||
    value.type === undefined ||
    value.type === null
  ) {
    for (let i = 0; i < IRRELEVANT_CUSTOM_ACTION_KEYS.length; i++) {
      if (Object.hasOwn(value, IRRELEVANT_CUSTOM_ACTION_KEYS[i]!)) {
        return true
      }
    }

    if (Array.isArray(value.arguments)) {
      for (let i = 0; i < value.arguments.length; i++) {
        const arg = value.arguments[i]
        if (!isObject(arg)) {
          continue
        }
        for (
          let j = 0;
          j < IRRELEVANT_CUSTOM_ACTION_ARGUMENT_KEYS.length;
          j++
        ) {
          if (Object.hasOwn(arg, IRRELEVANT_CUSTOM_ACTION_ARGUMENT_KEYS[j]!)) {
            return true
          }
        }
      }
    }

    if (isObject(value.events)) {
      for (const eventName in value.events) {
        if (!Object.hasOwn(value.events, eventName)) {
          continue
        }
        const event = value.events[eventName]
        if (!isObject(event)) {
          continue
        }
        for (let i = 0; i < IRRELEVANT_CUSTOM_ACTION_EVENT_KEYS.length; i++) {
          if (Object.hasOwn(event, IRRELEVANT_CUSTOM_ACTION_EVENT_KEYS[i]!)) {
            return true
          }
        }
      }
    }

    return false
  }

  if (Object.hasOwn(value, 'arguments')) {
    return true
  }

  if (value.type === 'Fetch') {
    for (let i = 0; i < FETCH_CALLBACK_KEYS.length; i++) {
      const callback = value[FETCH_CALLBACK_KEYS[i]!]
      if (isObject(callback) && Object.hasOwn(callback, 'trigger')) {
        return true
      }
    }
  } else if (value.type === 'TriggerWorkflow' && isObject(value.callbacks)) {
    for (const callbackName in value.callbacks) {
      if (!Object.hasOwn(value.callbacks, callbackName)) {
        continue
      }
      const callback = value.callbacks[callbackName]
      if (isObject(callback) && Object.hasOwn(callback, 'trigger')) {
        return true
      }
    }
  }

  return false
}

export const noActionReferenceMetadataRule: IssueRule<
  {
    name: string
  },
  ActionModelNode
> = {
  code: 'no action reference metadata',
  level: 'info',
  category: 'Quality',
  nodeTypes: 'action-model',
  visit: (report, { path, value }) => {
    if (!hasIrrelevantActionMetadata(value)) {
      return
    }

    const actionName =
      value.type === 'Custom' || value.type === undefined || value.type === null
        ? value.name
        : value.type

    report({
      path,
      info: {
        title: 'Action reference has irrelevant metadata',
        description: `The **${actionName}** action reference contains copied definition metadata or redundant properties that can be safely removed.`,
      },
      details: {
        name: actionName,
      },
      fixes: ['remove-action-reference-metadata'],
    })
  },
  fixes: {
    'remove-action-reference-metadata': {
      fix: removeActionReferenceMetadata,
      message: 'Remove irrelevant action metadata',
      scopes: ['instance', 'component', 'project'],
    },
  },
}

export type NoActionReferenceMetadataRuleFix =
  'remove-action-reference-metadata'

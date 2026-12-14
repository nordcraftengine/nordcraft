import { isObject } from '@nordcraft/core'
import type { ActionModelNode, FileUpdate, FixFunction } from '../../../types'

export const IRRELEVANT_CUSTOM_ACTION_KEYS = [
  'handler',
  'handlerRaw',
  'description',
  'group',
  'exported',
  'key',
  '__recent-file',
  'deprecated',
  'superceededBy',
] as const

export const IRRELEVANT_CUSTOM_ACTION_ARGUMENT_KEYS = [
  'type',
  'description',
] as const

export const IRRELEVANT_CUSTOM_ACTION_EVENT_KEYS = [
  'description',
  'dummyEvent',
  'trigger',
] as const

export const FETCH_CALLBACK_KEYS = [
  'onSuccess',
  'onError',
  'onMessage',
] as const

export const removeActionReferenceMetadata: FixFunction<
  ActionModelNode,
  {
    name: string
  }
> = ({ data: { path, value } }) => {
  const updates: FileUpdate[] = []

  if (
    value.type === 'Custom' ||
    value.type === undefined ||
    value.type === null
  ) {
    for (let i = 0; i < IRRELEVANT_CUSTOM_ACTION_KEYS.length; i++) {
      const key = IRRELEVANT_CUSTOM_ACTION_KEYS[i]!
      if (Object.hasOwn(value, key)) {
        updates.push({
          path: [...path, key],
          delete: true,
        })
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
          const key = IRRELEVANT_CUSTOM_ACTION_ARGUMENT_KEYS[j]!
          if (Object.hasOwn(arg, key)) {
            updates.push({
              path: [...path, 'arguments', i, key],
              delete: true,
            })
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
          const key = IRRELEVANT_CUSTOM_ACTION_EVENT_KEYS[i]!
          if (Object.hasOwn(event, key)) {
            updates.push({
              path: [...path, 'events', eventName, key],
              delete: true,
            })
          }
        }
      }
    }

    return updates.length > 0 ? updates : undefined
  }

  if (Object.hasOwn(value, 'arguments')) {
    updates.push({
      path: [...path, 'arguments'],
      delete: true,
    })
  }

  if (value.type === 'Fetch') {
    for (let i = 0; i < FETCH_CALLBACK_KEYS.length; i++) {
      const callbackKey = FETCH_CALLBACK_KEYS[i]!
      const callback = value[callbackKey]
      if (isObject(callback) && Object.hasOwn(callback, 'trigger')) {
        updates.push({
          path: [...path, callbackKey, 'trigger'],
          delete: true,
        })
      }
    }
  } else if (value.type === 'TriggerWorkflow' && isObject(value.callbacks)) {
    for (const callbackName in value.callbacks) {
      if (!Object.hasOwn(value.callbacks, callbackName)) {
        continue
      }
      const callback = value.callbacks[callbackName]
      if (isObject(callback) && Object.hasOwn(callback, 'trigger')) {
        updates.push({
          path: [...path, 'callbacks', callbackName, 'trigger'],
          delete: true,
        })
      }
    }
  }

  return updates.length > 0 ? updates : undefined
}

import type { ComponentData, PluginActionV2 } from '@nordcraft/core'
import { expect, test } from 'bun:test'
import '../happydom'
import { signal } from '../signal/signal'
import type { ComponentContext } from '../types'
import { handleAction } from './handleAction'

test.each([
  ['on load', undefined],
  ['after a click', new Event('click')],
] as const)(
  'custom action callbacks read the emitted value as Event %s',
  async (_, event) => {
    const payloads = [false, 0, '', null, undefined, true, { value: false }]
    const received: unknown[] = []
    const customAction: PluginActionV2 = {
      name: 'emit',
      version: 2,
      variableArguments: false,
      handler: (_, { triggerActionEvent }) => {
        for (const payload of payloads) {
          triggerActionEvent('result', payload)
        }
      },
    }
    const toddle: Pick<ComponentContext['toddle'], 'getCustomAction'> = {
      getCustomAction: () => customAction,
    }
    const ctx = {
      root: document,
      dataSignal: signal<ComponentData>({}),
      toddle,
      triggerEvent: (_, value) => {
        received.push(value)
      },
    } as ComponentContext
    await handleAction(
      {
        type: 'Custom',
        version: 2,
        name: 'emit',
        events: {
          result: {
            actions: [
              {
                type: 'TriggerEvent',
                event: 'forward',
                data: { type: 'path', path: ['Event'] },
              },
            ],
          },
        },
      },
      { Event: event },
      ctx,
      event,
    )

    expect(received).toEqual(payloads)
  },
)

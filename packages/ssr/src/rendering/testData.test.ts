import { valueFormula } from '@nordcraft/core'
import { describe, expect, test } from 'bun:test'
import { removeTestData } from './testData'

describe('removeTestData', () => {
  test('it removes testValue from attributes', () => {
    expect(
      removeTestData({
        name: 'test',
        variables: {},
        apis: {},
        nodes: {},
        attributes: {
          '1': {
            name: 'foo',
            testValue: 'bar',
          },
        },
      }).attributes,
    ).toEqual({
      '1': {
        name: 'foo',
      },
    } as any)
  })
  test('it removes testValue from route parameters', () => {
    expect(
      removeTestData({
        name: 'test',
        variables: {},
        apis: {},
        nodes: {},
        attributes: {},
        route: {
          path: [
            {
              name: 'blog',
              type: 'static',
            },
            {
              name: 'slug',
              type: 'param',
              testValue: '123',
            },
          ],
          query: {
            q: {
              name: 'q',
              testValue: '123',
            },
          },
        },
      }).route,
    ).toEqual({
      path: [
        {
          name: 'blog',
          type: 'static',
        },
        {
          name: 'slug',
          type: 'param',
        },
      ],
      query: {
        q: {
          name: 'q',
        },
      },
    } as any)
  })
  test('it removes testValue from formula arguments', () => {
    expect(
      removeTestData({
        name: 'test',
        variables: {},
        apis: {},
        nodes: {},
        attributes: {},
        formulas: {
          a: {
            name: 'foo',
            arguments: [
              {
                name: 'bar',
                testValue: 'baz',
              },
            ],
            formula: valueFormula(true),
          },
        },
      }).formulas?.['a']?.arguments,
    ).toEqual([
      {
        name: 'bar',
      },
    ] as any)
  })
  test('it removes testValue from nested formula arguments', () => {
    expect(
      removeTestData({
        name: 'test',
        variables: {},
        apis: {},
        nodes: {},
        attributes: {},
        formulas: {
          formula2: {
            name: 'Formula2',
            formula: {
              type: 'apply',
              name: 'GaQKQo',
              arguments: [
                {
                  name: 'Input',
                  testValue: 'My test value',
                  formula: { type: 'path', path: ['Args', 'Input'] },
                },
              ],
            },
            arguments: [{ name: 'Input', testValue: 'Input for formula2' }],
            memoize: false,
            exposeInContext: false,
          },
        },
      }),
    ).toMatchInlineSnapshot(`
      {
        "formulas": {
          "formula2": {
            "arguments": [
              {
                "name": "Input",
              },
            ],
            "exposeInContext": false,
            "formula": {
              "arguments": [
                {
                  "formula": {
                    "path": [
                      "Args",
                      "Input",
                    ],
                    "type": "path",
                  },
                  "name": "Input",
                },
              ],
              "name": "GaQKQo",
              "type": "apply",
            },
            "memoize": false,
            "name": "Formula2",
          },
        },
        "name": "test",
      }
    `)
  })
  test('it removes testValue from workflow parameters', () => {
    expect(
      removeTestData({
        name: 'test',
        variables: {},
        apis: {},
        nodes: {},
        attributes: {},
        workflows: {
          p: {
            name: 'foo',
            parameters: [
              {
                name: 'bar',
                testValue: 'baz',
              },
            ],
            actions: [],
          },
        },
      }).workflows?.['p']?.parameters,
    ).toEqual([
      {
        name: 'bar',
      },
    ] as any)
  })
  test('it removes description from workflow actions', () => {
    expect(
      removeTestData({
        name: 'test',
        variables: {},
        apis: {},
        nodes: {},
        attributes: {},
        workflows: {
          p: {
            name: 'foo',
            parameters: [
              {
                name: 'bar',
                testValue: 'baz',
              },
            ],
            actions: [
              {
                type: 'Custom',
                description: 'A long description',
                name: 'My Action',
              },
            ],
          },
        },
      }).workflows?.['p']?.actions,
    ).toEqual([
      {
        type: 'Custom',
        name: 'My Action',
      },
    ])
  })
  test('it removes service refs from APIs', () => {
    expect(
      removeTestData({
        name: 'test',
        variables: {},
        nodes: {},
        attributes: {},
        apis: {
          a: {
            name: 'foo',
            service: 'bar',
            servicePath: 'baz',
            url: valueFormula('https://example.com'),
            version: 2,
            type: 'http',
            inputs: {},
          },
        },
      }).apis?.['a'],
    ).toEqual({
      name: 'foo',
      url: valueFormula('https://example.com'),
      version: 2,
      type: 'http',
      inputs: {},
    })
  })
  test('it removes test data from actions', () => {
    const updatedData = removeTestData({
      name: 'test',
      variables: {},
      nodes: {
        root: {
          tag: 'div',
          type: 'element',
          attrs: {},
          style: {},
          events: {
            onClick: {
              trigger: 'click',
              actions: [
                {
                  type: 'Custom',
                  name: 'My Action',
                  description: 'A long description',
                  group: 'Group 1',
                  label: 'Label 1',
                  arguments: [
                    {
                      name: 'arg1',
                      formula: valueFormula('value1'),
                      type: 'Array',
                      description: 'Argument 1',
                    },
                  ],
                },
              ],
            },
          },
          classes: {},
          children: [],
        },
      },
      attributes: {},
      apis: {},
      onLoad: {
        trigger: 'onLoad',
        actions: [
          {
            type: 'Custom',
            name: 'My Action',
            description: 'A long description',
            group: 'Group 1',
            label: 'Label 1',
            arguments: [
              {
                name: 'arg1',
                formula: valueFormula('value1'),
                type: 'Array',
                description: 'Argument 1',
              },
            ],
          },
        ],
      },
      onAttributeChange: {
        trigger: 'onAttributeChange',
        actions: [
          {
            type: 'Custom',
            name: 'My Action',
            description: 'A long description',
            group: 'Group 1',
            label: 'Label 1',
            arguments: [
              {
                name: 'arg1',
                formula: valueFormula('value1'),
                type: 'Array',
                description: 'Argument 1',
              },
            ],
          },
        ],
      },
    })
    expect(updatedData).toMatchInlineSnapshot(`
      {
        "name": "test",
        "nodes": {
          "root": {
            "events": {
              "onClick": {
                "actions": [
                  {
                    "arguments": [
                      {
                        "formula": {
                          "type": "value",
                          "value": "value1",
                        },
                        "name": "arg1",
                      },
                    ],
                    "name": "My Action",
                    "type": "Custom",
                  },
                ],
                "trigger": "click",
              },
            },
            "tag": "div",
            "type": "element",
          },
        },
        "onAttributeChange": {
          "actions": [
            {
              "arguments": [
                {
                  "formula": {
                    "type": "value",
                    "value": "value1",
                  },
                  "name": "arg1",
                },
              ],
              "name": "My Action",
              "type": "Custom",
            },
          ],
          "trigger": "onAttributeChange",
        },
        "onLoad": {
          "actions": [
            {
              "arguments": [
                {
                  "formula": {
                    "type": "value",
                    "value": "value1",
                  },
                  "name": "arg1",
                },
              ],
              "name": "My Action",
              "type": "Custom",
            },
          ],
          "trigger": "onLoad",
        },
      }
    `)
  })
  test('it removes testData from workflow callbacks', () => {
    const updatedData = removeTestData({
      name: 'test',
      variables: {},
      nodes: {},
      attributes: {},
      apis: {},
      onLoad: {
        trigger: 'onLoad',
        actions: [],
      },
      onAttributeChange: {
        trigger: 'onAttributeChange',
        actions: [],
      },
      workflows: {
        'My Workflow': {
          name: 'My Workflow',
          parameters: [
            {
              name: 'param1',
              testValue: 'value1',
            },
          ],
          callbacks: [
            {
              name: 'callback1',
              testValue: 'value1',
            },
          ],
          actions: [],
        },
      },
    })
    expect(updatedData).toMatchInlineSnapshot(`
      {
        "name": "test",
        "onAttributeChange": {
          "actions": [],
          "trigger": "onAttributeChange",
        },
        "onLoad": {
          "actions": [],
          "trigger": "onLoad",
        },
        "workflows": {
          "My Workflow": {
            "actions": [],
            "callbacks": [
              {
                "name": "callback1",
              },
            ],
            "name": "My Workflow",
            "parameters": [
              {
                "name": "param1",
              },
            ],
          },
        },
      }
    `)
  })
  test('it removes unnecessary arguments from event actions', () => {
    const cleanedComponent = removeTestData({
      name: 'test',
      variables: {},
      apis: {},
      nodes: {
        root: {
          name: 'Intersection observer',
          type: 'component',
          style: {
            width: '100%',
            height: '100%',
          },
          events: {
            Change: {
              actions: [
                {
                  data: {
                    path: ['Event', 'isIntersecting'],
                    type: 'path',
                  },
                  type: 'SetVariable',
                  variable: 'intersecting',
                  arguments: null as any, // Check that this gets removed
                },
              ],
              trigger: 'Change',
            },
          },
          package: 'intersection_observer',
          children: ['Kd8s0Y74_nYzk7T-Ow-ct'],
        },
      },
    }) as any
    expect(
      cleanedComponent.nodes.root.events.Change.actions[0].arguments,
    ).toBeUndefined()
  })
  test('it removes dummyEvent from custom action events', () => {
    const cleanedComponent = removeTestData({
      name: 'test',
      variables: {},
      nodes: {},
      attributes: {},
      apis: {},
      onLoad: {
        trigger: 'onLoad',
        actions: [
          {
            type: 'Custom',
            name: 'OpenEyeDropper',
            events: {
              change: {
                dummyEvent: '#bababa',
                actions: [
                  {
                    type: 'Custom',
                    name: 'InnerAction',
                    events: {
                      done: {
                        dummyEvent: { ok: true },
                        actions: [],
                      },
                    },
                  },
                ],
              },
            },
          },
        ],
      },
    })
    expect(cleanedComponent).toEqual({
      name: 'test',
      onLoad: {
        trigger: 'onLoad',
        actions: [
          {
            type: 'Custom',
            name: 'OpenEyeDropper',
            events: {
              change: {
                actions: [
                  {
                    type: 'Custom',
                    name: 'InnerAction',
                    events: {
                      done: {
                        actions: [],
                      },
                    },
                  },
                ],
              },
            },
          },
        ],
      },
    })
  })
  test('it removes copied definition metadata and redundant callback triggers from actions', () => {
    const cleanedComponent = removeTestData({
      name: 'test',
      variables: {},
      nodes: {},
      attributes: {},
      apis: {},
      onLoad: {
        trigger: 'onLoad',
        actions: [
          {
            type: 'Custom',
            name: 'MyAction',
            handler: 'function MyAction() {}',
            handlerRaw: 'function MyAction() {}',
            exported: true,
            key: 'MyAction',
            '__recent-file': true,
            deprecated: false,
            superceededBy: 'Other',
            events: {
              done: {
                description: 'Fired on completion',
                trigger: 'done',
                actions: [],
              },
            },
          },
          {
            type: 'Fetch',
            api: 'users',
            inputs: {},
            arguments: null,
            onSuccess: {
              trigger: 'onSuccess',
              actions: [],
            },
            onError: {
              trigger: 'onError',
              actions: [],
            },
            onMessage: {
              trigger: 'onMessage',
              actions: [],
            },
          },
          {
            type: 'TriggerWorkflow',
            workflow: 'wf',
            parameters: {},
            arguments: null,
            callbacks: {
              onDone: {
                trigger: 'onDone',
                actions: [],
              },
            },
          },
        ],
      },
    })
    expect(cleanedComponent).toEqual({
      name: 'test',
      onLoad: {
        trigger: 'onLoad',
        actions: [
          {
            type: 'Custom',
            name: 'MyAction',
            events: {
              done: {
                actions: [],
              },
            },
          },
          {
            type: 'Fetch',
            api: 'users',
            inputs: {},
            onSuccess: {
              actions: [],
            },
            onError: {
              actions: [],
            },
            onMessage: {
              actions: [],
            },
          },
          {
            type: 'TriggerWorkflow',
            workflow: 'wf',
            callbacks: {
              onDone: {
                actions: [],
              },
            },
          },
        ],
      },
    })
  })
  test('it removes top-level testValue from workflows', () => {
    const cleanedComponent = removeTestData({
      name: 'test',
      variables: {},
      nodes: {},
      attributes: {},
      apis: {},
      workflows: {
        myWorkflow: {
          parameters: [],
          actions: [],
          testValue: '<Event>',
        },
      },
    })
    expect(cleanedComponent).toEqual({
      name: 'test',
      workflows: {
        myWorkflow: {
          parameters: [],
          actions: [],
        },
      },
    })
  })
  test('it removes the whole meta object from component', () => {
    const cleanedComponent = removeTestData({
      name: 'test',
      variables: {},
      apis: {},
      nodes: {},
      attributes: {},
      meta: {
        description: 'Component description',
        testScenarios: {
          'scenario-1': {
            attributes: { prop: 'custom' },
            variables: { count: 42 },
            path: { id: 'test' },
            query: { tab: 'details' },
          },
        },
      },
    })
    expect(cleanedComponent).toEqual({
      name: 'test',
    })
  })
})

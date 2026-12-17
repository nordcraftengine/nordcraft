import type { Component, Formula } from '@nordcraft/core'
import {
  ApiMethod,
  createStylesheet,
  HeadTagTypes,
  theme,
  valueFormula,
} from '@nordcraft/core'
import { describe, expect, test } from 'bun:test'
import { getStaticClassName } from './staticCache'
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

  test('it strips editor metadata from formulas and recurses into function arguments and switch case formulas', () => {
    const cleanedComponent = removeTestData({
      name: 'test',
      variables: {},
      apis: {},
      nodes: {},
      attributes: {},
      formulas: {
        complex: {
          name: 'complex',
          formula: {
            type: 'function',
            name: '@toddle/concatenate',
            display_name: 'Concatenate',
            variableArguments: true,
            label: 'Full label',
            '@nordcraft/metadata': { comments: null },
            package: null,
            arguments: [
              {
                name: '0',
                type: { type: 'String' },
                testValue: 'hello',
                formula: {
                  type: 'function',
                  name: 'pkgFn',
                  package: 'my-pkg',
                  display_name: 'Pkg Fn',
                  variableArguments: false,
                  arguments: [
                    {
                      name: 'callback',
                      isFunction: true,
                      type: { type: 'Formula' },
                      formula: {
                        type: 'switch',
                        label: 'Branch',
                        cases: [
                          {
                            condition: {
                              type: 'function',
                              name: '@toddle/equals',
                              display_name: 'Equals',
                              arguments: [
                                {
                                  name: 'First',
                                  type: { type: 'Any' },
                                  formula: {
                                    type: 'value',
                                    value: 1,
                                    label: 'One',
                                  },
                                },
                              ],
                            },
                            formula: {
                              type: 'function',
                              name: '@toddle/uppercase',
                              display_name: 'Uppercase',
                              arguments: [
                                {
                                  name: 'String',
                                  type: { type: 'String' },
                                  formula: {
                                    type: 'path',
                                    path: ['Args', 'item'],
                                    label: 'Item',
                                  },
                                },
                              ],
                            },
                          },
                        ],
                        default: {
                          type: 'object',
                          label: 'Fallback obj',
                          arguments: [
                            {
                              name: 'k',
                              type: { type: 'String' },
                              testValue: 'v',
                              formula: {
                                type: 'array',
                                arguments: [
                                  {
                                    formula: {
                                      type: 'record',
                                      entries: [
                                        {
                                          name: 'entry',
                                          type: { type: 'Number' },
                                          testValue: 0,
                                          formula: {
                                            type: 'value',
                                            value: 42,
                                            label: 'Answer',
                                          },
                                        },
                                      ],
                                    },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                    },
                  ],
                },
              },
            ],
          },
        },
      },
    })

    expect(cleanedComponent).toEqual({
      name: 'test',
      formulas: {
        complex: {
          name: 'complex',
          arguments: [],
          formula: {
            type: 'function',
            name: '@toddle/concatenate',
            arguments: [
              {
                name: '0',
                formula: {
                  type: 'function',
                  name: 'pkgFn',
                  package: 'my-pkg',
                  arguments: [
                    {
                      name: 'callback',
                      isFunction: true,
                      formula: {
                        type: 'switch',
                        cases: [
                          {
                            condition: {
                              type: 'function',
                              name: '@toddle/equals',
                              arguments: [
                                {
                                  name: 'First',
                                  formula: {
                                    type: 'value',
                                    value: 1,
                                  },
                                },
                              ],
                            },
                            formula: {
                              type: 'function',
                              name: '@toddle/uppercase',
                              arguments: [
                                {
                                  name: 'String',
                                  formula: {
                                    type: 'path',
                                    path: ['Args', 'item'],
                                  },
                                },
                              ],
                            },
                          },
                        ],
                        default: {
                          type: 'object',
                          arguments: [
                            {
                              name: 'k',
                              formula: {
                                type: 'array',
                                arguments: [
                                  {
                                    formula: {
                                      type: 'record',
                                      entries: [
                                        {
                                          name: 'entry',
                                          formula: {
                                            type: 'value',
                                            value: 42,
                                          },
                                        },
                                      ],
                                    },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                    },
                  ],
                },
              },
            ],
          },
        },
      },
    } satisfies Component)
  })

  test('it cleans formulas across all node locations (element, text, component, slot)', () => {
    const noisyFormula = (val: string): Formula => ({
      type: 'function',
      name: '@toddle/concatenate',
      display_name: 'Concatenate',
      variableArguments: true,
      label: 'Noisy',
      arguments: [
        {
          name: '0',
          type: { type: 'String' },
          testValue: 'test',
          formula: { type: 'value', value: val, label: 'Inner' },
        },
      ],
    })
    const cleanFormula = (val: string): Formula => ({
      type: 'function',
      name: '@toddle/concatenate',
      arguments: [
        {
          name: '0',
          formula: { type: 'value', value: val },
        },
      ],
    })

    const cleanedComponent = removeTestData({
      name: 'test',
      variables: {},
      apis: {},
      attributes: {},
      nodes: {
        root: {
          type: 'element',
          tag: 'div',
          condition: noisyFormula('el-cond'),
          attrs: {
            title: noisyFormula('el-attr'),
          },
          classes: {
            active: { formula: noisyFormula('el-class') },
            staticClass: {},
          },
          'style-variables': [
            {
              category: 'color',
              name: 'bg',
              formula: noisyFormula('el-sv'),
            },
          ],
          customProperties: {
            '--color': { formula: noisyFormula('el-cp') },
          },
          variants: [
            {
              hover: true,
              style: { color: 'red' },
              customProperties: {
                '--hover-color': { formula: noisyFormula('el-var-cp') },
              },
            },
          ],
          children: ['txt', 'child', 'slot1', 'emptyVariantsEl'],
        },
        emptyVariantsEl: {
          type: 'element',
          tag: 'span',
          variants: [],
          children: [],
        },
        txt: {
          type: 'text',
          condition: noisyFormula('txt-cond'),
          value: noisyFormula('txt-val'),
        },
        child: {
          type: 'component',
          name: 'my-child',
          condition: noisyFormula('comp-cond'),
          attrs: {
            label: noisyFormula('comp-attr'),
          },
          customProperties: {
            '--comp-cp': { formula: noisyFormula('comp-cp') },
          },
          variants: [
            {
              focus: true,
              style: {},
              customProperties: {
                '--comp-var-cp': { formula: noisyFormula('comp-var-cp') },
              },
            },
          ],
          children: [],
        },
        slot1: {
          type: 'slot',
          condition: noisyFormula('slot-cond'),
          children: [],
        },
      },
    })

    expect(cleanedComponent).toEqual({
      name: 'test',
      nodes: {
        root: {
          type: 'element',
          tag: 'div',
          condition: cleanFormula('el-cond'),
          attrs: {
            title: cleanFormula('el-attr'),
          },
          classes: {
            active: { formula: cleanFormula('el-class') },
            staticClass: {},
          },
          'style-variables': [
            {
              category: 'color',
              name: 'bg',
              formula: cleanFormula('el-sv'),
            },
          ],
          customProperties: {
            '--color': { formula: cleanFormula('el-cp') },
          },
          variants: [
            {
              hover: true,
              style: { color: 'red' },
              customProperties: {
                '--hover-color': { formula: noisyFormula('el-var-cp') },
              },
            },
          ],
          children: ['txt', 'child', 'slot1', 'emptyVariantsEl'],
        },
        emptyVariantsEl: {
          type: 'element',
          tag: 'span',
          variants: [],
        },
        txt: {
          type: 'text',
          condition: cleanFormula('txt-cond'),
          value: cleanFormula('txt-val'),
        },
        child: {
          type: 'component',
          name: 'my-child',
          condition: cleanFormula('comp-cond'),
          attrs: {
            label: cleanFormula('comp-attr'),
          },
          customProperties: {
            '--comp-cp': { formula: cleanFormula('comp-cp') },
          },
          variants: [
            {
              focus: true,
              style: {},
              customProperties: {
                '--comp-var-cp': { formula: noisyFormula('comp-var-cp') },
              },
            },
          ],
        },
        slot1: {
          type: 'slot',
          condition: cleanFormula('slot-cond'),
        },
      },
    } satisfies Component)
  })

  test('it cleans formulas in variables, customElement, and route info/response', () => {
    const noisyFormula = (val: string): Formula => ({
      type: 'function',
      name: '@toddle/string',
      display_name: 'String',
      label: 'lbl',
      arguments: [
        {
          name: 'Input',
          type: { type: 'Any' },
          formula: { type: 'value', value: val },
        },
      ],
    })
    const cleanFormula = (val: string): Formula => ({
      type: 'function',
      name: '@toddle/string',
      arguments: [
        {
          name: 'Input',
          formula: { type: 'value', value: val },
        },
      ],
    })

    const cleanedComponent = removeTestData({
      name: 'page',
      nodes: {},
      attributes: {},
      apis: {},
      variables: {
        count: {
          initialValue: noisyFormula('0'),
        },
      },
      customElement: {
        enabled: noisyFormula('true'),
      },
      route: {
        path: [{ type: 'param', name: 'id', testValue: '1' }],
        query: { q: { name: 'q', testValue: 'abc' } },
        response: {
          status: noisyFormula('200'),
          headers: {
            'cache-control': 'no-cache',
            'x-custom': noisyFormula('hdr'),
          },
        },
        info: {
          language: { formula: noisyFormula('en') },
          theme: { formula: noisyFormula('dark') },
          title: { formula: noisyFormula('Title') },
          description: { formula: noisyFormula('Desc') },
          icon: { formula: noisyFormula('/icon.png') },
          charset: { formula: noisyFormula('utf-8') },
          meta: {
            og: {
              tag: HeadTagTypes.Meta,
              content: noisyFormula('og-content'),
              enabled: noisyFormula('true'),
              attrs: {
                property: noisyFormula('og:title'),
              },
            },
          },
        },
      },
    })

    expect<unknown>(cleanedComponent).toEqual({
      name: 'page',
      variables: {
        count: {
          initialValue: cleanFormula('0'),
        },
      },
      customElement: {
        enabled: cleanFormula('true'),
      },
      route: {
        path: [{ type: 'param', name: 'id' }],
        query: { q: { name: 'q' } },
        response: {
          status: cleanFormula('200'),
          headers: {
            'cache-control': 'no-cache',
            'x-custom': cleanFormula('hdr'),
          },
        },
        info: {
          language: { formula: cleanFormula('en') },
          theme: { formula: cleanFormula('dark') },
          title: { formula: cleanFormula('Title') },
          description: { formula: cleanFormula('Desc') },
          icon: { formula: cleanFormula('/icon.png') },
          charset: { formula: cleanFormula('utf-8') },
          meta: {
            og: {
              tag: HeadTagTypes.Meta,
              content: cleanFormula('og-content'),
              enabled: cleanFormula('true'),
              attrs: {
                property: cleanFormula('og:title'),
              },
            },
          },
        },
      },
    })
  })

  test('it cleans formulas and actions in v2 and legacy APIs', () => {
    const noisyFormula = (val: string): Formula => ({
      type: 'function',
      name: '@toddle/string',
      display_name: 'String',
      arguments: [
        {
          name: 'Input',
          type: { type: 'Any' },
          formula: { type: 'value', value: val },
        },
      ],
    })
    const cleanFormula = (val: string): Formula => ({
      type: 'function',
      name: '@toddle/string',
      arguments: [
        {
          name: 'Input',
          formula: { type: 'value', value: val },
        },
      ],
    })

    const cleanedComponent = removeTestData({
      name: 'test',
      variables: {},
      nodes: {},
      attributes: {},
      apis: {
        v2Api: {
          version: 2,
          name: 'v2Api',
          type: 'http',
          method: ApiMethod.POST,
          service: 'svc',
          servicePath: '/items',
          url: noisyFormula('https://example.com'),
          autoFetch: noisyFormula('true'),
          body: noisyFormula('{}'),
          hash: { formula: noisyFormula('section') },
          path: {
            id: { formula: noisyFormula('123'), index: 0 },
          },
          queryParams: {
            q: {
              formula: noisyFormula('search'),
              enabled: noisyFormula('true'),
            },
          },
          headers: {
            auth: {
              formula: noisyFormula('Bearer'),
              enabled: noisyFormula('true'),
            },
          },
          inputs: {
            limit: { formula: noisyFormula('10') },
          },
          server: {
            proxy: {
              enabled: { formula: noisyFormula('true') },
              useTemplatesInBody: { formula: noisyFormula('false') },
            },
            ssr: {
              enabled: { formula: noisyFormula('true') },
            },
          },
          client: {
            debounce: { formula: noisyFormula('200') },
            onCompleted: {
              trigger: 'onCompleted',
              actions: [
                {
                  type: 'SetVariable',
                  variable: 'done',
                  data: noisyFormula('ok'),
                },
              ],
            },
            onFailed: {
              trigger: 'onFailed',
              actions: [
                {
                  type: 'Custom',
                  name: 'Log',
                  description: 'Remove me',
                },
              ],
            },
            onMessage: {
              trigger: 'onMessage',
              actions: [
                {
                  type: 'SetVariable',
                  variable: 'msg',
                  data: noisyFormula('m'),
                },
              ],
            },
          },
          redirectRules: {
            r1: {
              formula: noisyFormula('/login'),
              statusCode: noisyFormula('302'),
              index: 0,
            },
          },
          isError: { formula: noisyFormula('false') },
          timeout: { formula: noisyFormula('5000') },
        },
        legacyApi: {
          name: 'legacyApi',
          type: 'REST',
          url: noisyFormula('https://legacy.example.com'),
          autoFetch: noisyFormula('true'),
          body: noisyFormula('body'),
          path: [{ formula: noisyFormula('p1') }],
          queryParams: {
            a: { name: 'a', formula: noisyFormula('1') },
          },
          headers: {
            'x-h': noisyFormula('v'),
          },
          onCompleted: {
            trigger: 'onCompleted',
            actions: [
              {
                type: 'SetVariable',
                variable: 'legacyDone',
                data: noisyFormula('yes'),
              },
            ],
          },
          onFailed: {
            trigger: 'onFailed',
            actions: [
              {
                type: 'Custom',
                name: 'LegacyErr',
                description: 'Remove me',
              },
            ],
          },
        },
      },
    })

    expect(cleanedComponent).toEqual({
      name: 'test',
      apis: {
        v2Api: {
          version: 2,
          name: 'v2Api',
          type: 'http',
          method: ApiMethod.POST,
          url: cleanFormula('https://example.com'),
          autoFetch: cleanFormula('true'),
          body: cleanFormula('{}'),
          hash: { formula: cleanFormula('section') },
          path: {
            id: { formula: cleanFormula('123'), index: 0 },
          },
          queryParams: {
            q: {
              formula: cleanFormula('search'),
              enabled: cleanFormula('true'),
            },
          },
          headers: {
            auth: {
              formula: cleanFormula('Bearer'),
              enabled: cleanFormula('true'),
            },
          },
          inputs: {
            limit: { formula: cleanFormula('10') },
          },
          server: {
            proxy: {
              enabled: { formula: cleanFormula('true') },
              useTemplatesInBody: { formula: cleanFormula('false') },
            },
            ssr: {
              enabled: { formula: cleanFormula('true') },
            },
          },
          client: {
            debounce: { formula: cleanFormula('200') },
            onCompleted: {
              trigger: 'onCompleted',
              actions: [
                {
                  type: 'SetVariable',
                  variable: 'done',
                  data: cleanFormula('ok'),
                },
              ],
            },
            onFailed: {
              trigger: 'onFailed',
              actions: [
                {
                  type: 'Custom',
                  name: 'Log',
                },
              ],
            },
            onMessage: {
              trigger: 'onMessage',
              actions: [
                {
                  type: 'SetVariable',
                  variable: 'msg',
                  data: cleanFormula('m'),
                },
              ],
            },
          },
          redirectRules: {
            r1: {
              formula: cleanFormula('/login'),
              statusCode: cleanFormula('302'),
              index: 0,
            },
          },
          isError: { formula: cleanFormula('false') },
          timeout: { formula: cleanFormula('5000') },
        },
        legacyApi: {
          name: 'legacyApi',
          type: 'REST',
          url: cleanFormula('https://legacy.example.com'),
          autoFetch: cleanFormula('true'),
          body: cleanFormula('body'),
          path: [{ formula: cleanFormula('p1') }],
          queryParams: {
            a: { name: 'a', formula: cleanFormula('1') },
          },
          headers: {
            'x-h': cleanFormula('v'),
          },
          onCompleted: {
            trigger: 'onCompleted',
            actions: [
              {
                type: 'SetVariable',
                variable: 'legacyDone',
                data: cleanFormula('yes'),
              },
            ],
          },
          onFailed: {
            trigger: 'onFailed',
            actions: [
              {
                type: 'Custom',
                name: 'LegacyErr',
              },
            ],
          },
        },
      },
    } satisfies Component)
  })

  test('it cleans formulas in TriggerWorkflow parameters and legacy action data', () => {
    const noisyFormula = (val: string): Formula => ({
      type: 'function',
      name: '@toddle/string',
      display_name: 'String',
      arguments: [
        {
          name: 'Input',
          type: { type: 'Any' },
          formula: { type: 'value', value: val },
        },
      ],
    })
    const cleanFormula = (val: string): Formula => ({
      type: 'function',
      name: '@toddle/string',
      arguments: [
        {
          name: 'Input',
          formula: { type: 'value', value: val },
        },
      ],
    })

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
            type: 'TriggerWorkflow',
            workflow: 'wf',
            parameters: {
              p1: { formula: noisyFormula('param') },
              p2: { formula: null },
            },
          },
          {
            type: 'Custom',
            name: 'LegacyCustom',
            data: noisyFormula('legacy-data'),
          },
          {
            type: 'Switch',
            data: noisyFormula('switch-data'),
            cases: [],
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
            type: 'TriggerWorkflow',
            workflow: 'wf',
            parameters: {
              p1: { formula: cleanFormula('param') },
              p2: { formula: null },
            },
          },
          {
            type: 'Custom',
            name: 'LegacyCustom',
            data: cleanFormula('legacy-data'),
          },
          {
            type: 'Switch',
            data: cleanFormula('switch-data'),
            cases: [],
            default: {
              actions: [],
            },
          },
        ],
      },
    } satisfies Component)
  })

  test('it preserves CSS class hash parity with createStylesheet for variant formulas and legacy style.variants', () => {
    const component = JSON.parse(
      JSON.stringify({
        name: 'test',
        nodes: {
          root: {
            type: 'element',
            tag: 'button',
            style: { padding: '24px' },
            variants: [
              {
                hover: true,
                style: { background: 'var(--bg)' },
                customProperties: {
                  '--bg': {
                    formula: {
                      type: 'function',
                      name: '@toddle/concatenate',
                      display_name: 'Concatenate',
                      variableArguments: true,
                      arguments: [
                        {
                          name: 'First',
                          formula: { type: 'value', value: 'red' },
                        },
                      ],
                    },
                  },
                },
              },
            ],
          },
          legacyEmptyVariants: {
            type: 'element',
            tag: 'div',
            style: {
              color: 'red',
              variants: [{ hover: true, style: { color: 'blue' } }],
            },
            variants: [],
          },
        },
      }),
    ) as Component

    const stripped = removeTestData(component)
    const rootNode = stripped.nodes?.root
    const legacyNode = stripped.nodes?.legacyEmptyVariants
    if (rootNode?.type !== 'element' || legacyNode?.type !== 'element') {
      throw new Error('Expected element nodes')
    }

    const stylesheet = createStylesheet(
      component,
      [component],
      { defaultTheme: theme },
      { includeResetStyle: false, createFontFaces: false },
    )

    expect([
      stylesheet.includes(`.${getStaticClassName(rootNode)} {`),
      stylesheet.includes(`.${getStaticClassName(legacyNode)} {`),
    ]).toEqual([true, true])
  })
})

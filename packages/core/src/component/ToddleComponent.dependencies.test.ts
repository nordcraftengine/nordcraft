import { describe, expect, test } from 'bun:test'
import { functionFormula } from '../formula/functionFormula.helper'
import { valueFormula } from '../formula/valueFormula'
import { ToddleComponent } from './ToddleComponent'
import type { Component } from './component.types'

const itemsComponent: Component = {
  name: 'demo',
  nodes: {},
  attributes: {
    a1: { name: 'step', testValue: 1 },
    a2: { name: 'unused', testValue: 0 },
  },
  events: [
    { name: 'Changed', dummyEvent: null },
    { name: 'Legacy', dummyEvent: null },
    { name: 'Unused', dummyEvent: null },
  ],
  contexts: {
    ThemeProvider: { formulas: ['theme', 'mode'], workflows: ['setTheme'] },
  },
  variables: {
    count: { initialValue: valueFormula(0) },
    total: { initialValue: { type: 'path', path: ['Attributes', 'step'] } },
    legacyVar: { initialValue: valueFormula(1) },
    unused: { initialValue: valueFormula(0) },
  },
  formulas: {
    next: {
      name: 'next',
      arguments: [],
      formula: { type: 'path', path: ['Variables', 'total'] },
    },
    unused: { name: 'unused', arguments: [], formula: valueFormula(0) },
  },
  workflows: {
    increment: {
      name: 'increment',
      parameters: [],
      actions: [
        {
          type: 'SetVariable',
          variable: 'count',
          data: { type: 'apply', name: 'next', arguments: [] },
        },
        { type: 'TriggerWorkflow', workflow: 'reset', parameters: {} },
        {
          type: 'TriggerWorkflow',
          workflow: 'setTheme',
          parameters: {},
          contextProvider: 'ThemeProvider',
        },
        {
          type: 'TriggerEvent',
          event: 'Changed',
          data: { type: 'path', path: ['Contexts', 'ThemeProvider', 'theme'] },
        },
        {
          type: 'Fetch',
          api: 'save',
          inputs: {},
          onSuccess: {
            actions: [
              {
                type: 'TriggerWorkflow',
                workflow: 'increment',
                parameters: {},
              },
            ],
          },
        },
      ],
    },
    reset: {
      name: 'reset',
      parameters: [],
      actions: [
        {
          name: 'UpdateVariable',
          arguments: [
            { name: 'Variable', formula: valueFormula('legacyVar') },
            { name: 'Value', formula: valueFormula(0) },
          ],
        },
        {
          name: 'TriggerEvent',
          arguments: [
            { name: 'name', formula: valueFormula('Legacy') },
            { name: 'data', formula: valueFormula(null) },
          ],
        },
      ],
    },
    unused: { name: 'unused', parameters: [], actions: [] },
  },
  apis: {
    save: {
      name: 'save',
      type: 'http',
      version: 2,
      url: valueFormula('https://example.com'),
      inputs: {},
    },
  },
}

describe('ToddleComponent.itemDependencies', () => {
  test('it returns the component data the items use, transitively', () => {
    const demo = new ToddleComponent({
      component: itemsComponent,
      getComponent: () => undefined,
      packageName: undefined,
      globalFormulas: { formulas: {}, packages: {} },
    })
    expect(demo.itemDependencies([['workflows', 'increment']])).toEqual({
      variables: ['count', 'total', 'legacyVar'],
      formulas: ['next'],
      workflows: ['reset'],
      apis: ['save'],
      attributes: ['a1'],
      events: ['Changed', 'Legacy'],
      contexts: {
        ThemeProvider: { formulas: ['theme'], workflows: ['setTheme'] },
      },
    })
  })

  test('it leaves out the given items and items the component does not have', () => {
    const demo = new ToddleComponent({
      component: itemsComponent,
      getComponent: () => undefined,
      packageName: undefined,
      globalFormulas: { formulas: {}, packages: {} },
    })
    expect(
      demo.itemDependencies([
        ['formulas', 'next'],
        ['variables', 'total'],
        ['workflows', 'missing'],
      ]),
    ).toEqual({
      variables: [],
      formulas: [],
      workflows: [],
      apis: [],
      attributes: ['a1'],
      events: [],
      contexts: {},
    })
  })

  test('it leaves out unsubscribed context formulas and workflows', () => {
    const demo = new ToddleComponent({
      component: {
        name: 'demo',
        nodes: {},
        contexts: {
          ThemeProvider: { formulas: ['theme'], workflows: ['setTheme'] },
          OnlyUnsubscribed: { formulas: ['other'], workflows: [] },
        },
        workflows: {
          run: {
            name: 'run',
            parameters: [],
            actions: [
              {
                type: 'TriggerWorkflow',
                workflow: 'setTheme',
                parameters: {},
                contextProvider: 'ThemeProvider',
              },
              {
                type: 'TriggerWorkflow',
                workflow: 'unsubscribedWorkflow',
                parameters: {},
                contextProvider: 'ThemeProvider',
              },
              {
                type: 'TriggerEvent',
                event: 'Changed',
                data: {
                  type: 'array',
                  arguments: [
                    {
                      formula: {
                        type: 'path',
                        path: ['Contexts', 'ThemeProvider', 'theme'],
                      },
                    },
                    {
                      formula: {
                        type: 'path',
                        path: ['Contexts', 'ThemeProvider', 'unsubscribed'],
                      },
                    },
                    {
                      formula: {
                        type: 'path',
                        path: ['Contexts', 'OnlyUnsubscribed', 'missing'],
                      },
                    },
                  ],
                },
              },
            ],
          },
        },
      },
      getComponent: () => undefined,
      packageName: undefined,
      globalFormulas: { formulas: {}, packages: {} },
    })
    expect(demo.itemDependencies([['workflows', 'run']])).toEqual({
      variables: [],
      formulas: [],
      workflows: [],
      apis: [],
      attributes: [],
      events: [],
      contexts: {
        ThemeProvider: { formulas: ['theme'], workflows: ['setTheme'] },
      },
    })
  })

  test('it handles legacy Update Variable and ignores v2/package actions with legacy names', () => {
    const demo = new ToddleComponent({
      component: {
        name: 'demo',
        nodes: {},
        variables: {
          spacedVar: { initialValue: valueFormula(0) },
          v2Var: { initialValue: valueFormula(0) },
          pkgVar: { initialValue: valueFormula(0) },
        },
        events: [
          { name: 'V2Event', dummyEvent: null },
          { name: 'PkgEvent', dummyEvent: null },
        ],
        workflows: {
          run: {
            name: 'run',
            parameters: [],
            actions: [
              {
                name: 'Update Variable',
                arguments: [
                  { name: 'Variable', formula: valueFormula('spacedVar') },
                  { name: 'Value', formula: valueFormula(1) },
                ],
              },
              {
                type: 'Custom',
                version: 2,
                name: 'UpdateVariable',
                arguments: [
                  { name: 'Variable', formula: valueFormula('v2Var') },
                ],
              },
              {
                type: 'Custom',
                package: 'my-pkg',
                name: 'UpdateVariable',
                arguments: [
                  { name: 'Variable', formula: valueFormula('pkgVar') },
                ],
              },
              {
                type: 'Custom',
                version: 2,
                name: 'TriggerEvent',
                arguments: [{ name: 'name', formula: valueFormula('V2Event') }],
              },
              {
                type: 'Custom',
                package: 'my-pkg',
                name: 'TriggerEvent',
                arguments: [
                  { name: 'name', formula: valueFormula('PkgEvent') },
                ],
              },
            ],
          },
        },
      },
      getComponent: () => undefined,
      packageName: undefined,
      globalFormulas: { formulas: {}, packages: {} },
    })
    expect(demo.itemDependencies([['workflows', 'run']])).toEqual({
      variables: ['spacedVar'],
      formulas: [],
      workflows: [],
      apis: [],
      attributes: [],
      events: [],
      contexts: {},
    })
  })

  test('it walks API items including v2 and legacy API callbacks and AbortFetch', () => {
    const demo = new ToddleComponent({
      component: {
        name: 'demo',
        nodes: {},
        attributes: {
          byKey: { name: 'DifferentDisplayName', testValue: 'x' },
        },
        variables: {
          v2Done: { initialValue: valueFormula(false) },
          legacyDone: { initialValue: valueFormula(false) },
        },
        apis: {
          v2Api: {
            name: 'v2Api',
            type: 'http',
            version: 2,
            url: { type: 'path', path: ['Attributes', 'byKey'] },
            inputs: {},
            client: {
              onCompleted: {
                trigger: 'onCompleted',
                actions: [
                  {
                    type: 'SetVariable',
                    variable: 'v2Done',
                    data: valueFormula(true),
                  },
                  { type: 'AbortFetch', api: 'legacyApi' },
                ],
              },
            },
          },
          legacyApi: {
            name: 'legacyApi',
            type: 'REST',
            url: valueFormula('https://example.com'),
            onFailed: {
              trigger: 'onFailed',
              actions: [
                {
                  type: 'SetVariable',
                  variable: 'legacyDone',
                  data: valueFormula(true),
                },
              ],
            },
          },
        },
      },
      getComponent: () => undefined,
      packageName: undefined,
      globalFormulas: { formulas: {}, packages: {} },
    })
    expect(
      demo.itemDependencies([
        ['apis', 'v2Api'],
        ['apis', 'v2Api'],
      ]),
    ).toEqual({
      variables: ['v2Done', 'legacyDone'],
      formulas: [],
      workflows: [],
      apis: ['legacyApi'],
      attributes: ['byKey'],
      events: [],
      contexts: {},
    })
  })

  const nodesComponent: Component = {
    name: 'demo',
    attributes: {
      a1: { name: 'label', testValue: '' },
      a2: { name: 'unused', testValue: '' },
    },
    events: [
      { name: 'Clicked', dummyEvent: null },
      { name: 'Unused', dummyEvent: null },
    ],
    contexts: {
      ThemeProvider: { formulas: ['theme', 'mode'], workflows: [] },
    },
    variables: {
      open: { initialValue: valueFormula(false) },
      rows: { initialValue: valueFormula(0) },
      hidden: { initialValue: valueFormula(false) },
      unused: { initialValue: valueFormula(0) },
    },
    formulas: {
      title: {
        name: 'title',
        arguments: [],
        formula: { type: 'path', path: ['Attributes', 'label'] },
      },
      unused: { name: 'unused', arguments: [], formula: valueFormula(0) },
    },
    workflows: {
      toggle: {
        name: 'toggle',
        parameters: [],
        actions: [
          { type: 'SetVariable', variable: 'open', data: valueFormula(true) },
        ],
      },
      unused: { name: 'unused', parameters: [], actions: [] },
    },
    nodes: {
      root: {
        type: 'element',
        tag: 'div',
        condition: { type: 'path', path: ['Variables', 'hidden'] },
        children: ['list'],
      },
      list: {
        type: 'element',
        tag: 'ul',
        repeat: { type: 'path', path: ['Variables', 'rows'] },
        children: ['text', 'card'],
        events: {
          click: {
            trigger: 'click',
            actions: [
              { type: 'TriggerWorkflow', workflow: 'toggle', parameters: {} },
              {
                type: 'TriggerEvent',
                event: 'Clicked',
                data: valueFormula(null),
              },
            ],
          },
        },
      },
      text: {
        type: 'text',
        value: { type: 'apply', name: 'title', arguments: [] },
      },
      card: {
        type: 'component',
        name: 'Card',
        attrs: {
          theme: {
            type: 'path',
            path: ['Contexts', 'ThemeProvider', 'theme'],
          },
        },
      },
    },
  }

  test('it returns the component data the given nodes use, transitively, and not what other nodes use', () => {
    const demo = new ToddleComponent({
      component: nodesComponent,
      getComponent: () => undefined,
      packageName: undefined,
      globalFormulas: { formulas: {}, packages: {} },
    })
    expect(
      demo.itemDependencies([
        ['nodes', 'list'],
        ['nodes', 'text'],
        ['nodes', 'card'],
        ['nodes', 'missing'],
      ]),
    ).toEqual({
      variables: ['rows', 'open'],
      formulas: ['title'],
      workflows: ['toggle'],
      apis: [],
      attributes: ['a1'],
      events: ['Clicked'],
      contexts: {
        ThemeProvider: { formulas: ['theme'], workflows: [] },
      },
    })
  })

  test('it covers only the given node and does not walk its children', () => {
    const demo = new ToddleComponent({
      component: nodesComponent,
      getComponent: () => undefined,
      packageName: undefined,
      globalFormulas: { formulas: {}, packages: {} },
    })
    expect(demo.itemDependencies([['nodes', 'root']])).toEqual({
      variables: ['hidden'],
      formulas: [],
      workflows: [],
      apis: [],
      attributes: [],
      events: [],
      contexts: {},
    })
  })
})

describe('ToddleComponent.projectDependencies', () => {
  const component: Component = {
    name: 'demo',
    variables: {
      x: { initialValue: functionFormula('outer') },
      y: { initialValue: functionFormula('@toddle/concatenate') },
      z: {
        initialValue: functionFormula('pkgFormula', { package: 'my-pkg' }),
      },
    },
    workflows: {
      run: {
        name: 'run',
        parameters: [],
        actions: [
          { type: 'Custom', name: 'track', arguments: [], version: 2 },
          { type: 'Custom', name: 'pkgAction', package: 'my-pkg' },
          { name: '@toddle/sleep', arguments: [] },
        ],
      },
    },
    nodes: {
      root: { type: 'element', tag: 'div', children: ['card', 'pkgCard'] },
      card: { type: 'component', name: 'Card' },
      pkgCard: { type: 'component', name: 'PkgCard', package: 'my-pkg' },
    },
    apis: {
      items: {
        name: 'items',
        type: 'http',
        version: 2,
        url: valueFormula('https://example.com'),
        inputs: {},
        service: 'supabase',
      },
    },
    contexts: {
      ThemeProvider: { formulas: [], workflows: [] },
      Aliased: { formulas: [], workflows: [], componentName: 'RealProvider' },
      'my-pkg/Provider': {
        formulas: [],
        workflows: [],
        componentName: 'Provider',
        package: 'my-pkg',
      },
    },
  }
  const globalFormulas = {
    formulas: {
      outer: {
        name: 'outer',
        arguments: [],
        formula: functionFormula('inner'),
      },
      inner: { name: 'inner', arguments: [], formula: valueFormula(1) },
    },
    packages: {},
  }

  test('it returns the project files the component uses', () => {
    const demo = new ToddleComponent({
      component,
      getComponent: () => undefined,
      packageName: undefined,
      globalFormulas,
    })
    expect(demo.projectDependencies()).toEqual({
      formulas: ['outer', 'inner'],
      actions: ['track'],
      components: ['Card'],
      services: ['supabase'],
      contextProviders: ['ThemeProvider', 'RealProvider'],
    })
  })

  test('it returns no project files for a package component', () => {
    const demo = new ToddleComponent({
      component,
      getComponent: () => undefined,
      packageName: 'my-pkg',
      globalFormulas,
    })
    expect(demo.projectDependencies()).toEqual({
      formulas: [],
      actions: [],
      components: [],
      services: [],
      contextProviders: [],
    })
  })
})

describe('ToddleComponent.projectFormulasInFormula', () => {
  test('it returns the project formulas a formula uses, transitively', () => {
    expect(
      ToddleComponent.projectFormulasInFormula({
        formula: functionFormula('outer', {
          arguments: [
            { name: 'a', formula: functionFormula('@toddle/concatenate') },
            {
              name: 'b',
              formula: functionFormula('pkgFormula', { package: 'my-pkg' }),
            },
          ],
        }),
        globalFormulas: {
          formulas: {
            outer: {
              name: 'outer',
              arguments: [],
              formula: functionFormula('inner'),
            },
            inner: { name: 'inner', arguments: [], formula: valueFormula(1) },
          },
          packages: {},
        },
      }),
    ).toEqual(['outer', 'inner'])
  })

  test('it does not follow formulas that are not in globalFormulas', () => {
    expect(
      ToddleComponent.projectFormulasInFormula({
        formula: functionFormula('outer'),
        globalFormulas: {},
      }),
    ).toEqual(['outer'])
  })

  test('it excludes formulas inside package formulas while keeping project formula arguments', () => {
    expect(
      ToddleComponent.projectFormulasInFormula({
        formula: functionFormula('pkgOuter', {
          package: 'my-pkg',
          arguments: [
            { name: 'arg', formula: functionFormula('projectArgFormula') },
          ],
        }),
        globalFormulas: {
          formulas: {
            projectArgFormula: {
              name: 'projectArgFormula',
              arguments: [],
              formula: valueFormula(1),
            },
          },
          packages: {
            'my-pkg': {
              formulas: {
                pkgOuter: {
                  name: 'pkgOuter',
                  arguments: [],
                  formula: functionFormula('pkgInner'),
                },
                pkgInner: {
                  name: 'pkgInner',
                  arguments: [],
                  formula: valueFormula(2),
                },
              },
            },
          },
        },
      }),
    ).toEqual(['projectArgFormula'])
  })

  test('it handles cyclic project formulas without looping', () => {
    expect(
      ToddleComponent.projectFormulasInFormula({
        formula: functionFormula('first'),
        globalFormulas: {
          formulas: {
            first: {
              name: 'first',
              arguments: [],
              formula: functionFormula('second'),
            },
            second: {
              name: 'second',
              arguments: [],
              formula: functionFormula('first'),
            },
          },
          packages: {},
        },
      }),
    ).toEqual(['first', 'second'])
  })
})

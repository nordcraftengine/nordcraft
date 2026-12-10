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
              { type: 'TriggerWorkflow', workflow: 'increment', parameters: {} },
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
})

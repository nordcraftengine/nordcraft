import { describe, expect, test } from 'bun:test'
import { valueFormula } from '../formula/valueFormula'
import { ToddleComponent } from './ToddleComponent'
import type { Component } from './component.types'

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
        theme: { type: 'path', path: ['Contexts', 'ThemeProvider', 'theme'] },
      },
    },
  },
}

describe('ToddleComponent.itemDependencies with nodes', () => {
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
})

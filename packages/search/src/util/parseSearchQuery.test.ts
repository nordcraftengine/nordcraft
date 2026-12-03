import { describe, expect, test } from 'bun:test'
import { parseSearchQuery, type SearchQueryToken } from './parseSearchQuery'

describe('parseSearchQuery', () => {
  test('it parses simple strings as a free text token', () => {
    const result = parseSearchQuery('Some string')
    expect(result).toEqual([
      {
        kind: 'freeText',
        value: 'Some string',
        exact: false,
      },
    ] satisfies SearchQueryToken[])
  })

  test('it parses quoted strings as an exact free text token', () => {
    const result = parseSearchQuery('"Some string"')
    expect(result).toEqual([
      {
        kind: 'freeText',
        value: 'Some string',
        exact: true,
      },
    ] satisfies SearchQueryToken[])
  })

  test('it parses case-insensitive regex', () => {
    const result = parseSearchQuery('/some string/i')
    expect(result).toEqual([
      {
        kind: 'freeText',
        value: /some string/i,
        exact: false,
      },
    ] satisfies SearchQueryToken[])
  })

  test('it parses case-sensitive regex', () => {
    const result = parseSearchQuery('/Some string/')
    expect(result).toEqual([
      {
        kind: 'freeText',
        value: /Some string/,
        exact: false,
      },
    ] satisfies SearchQueryToken[])
  })

  test('it parses Variable,my-var as a free text literal', () => {
    const result = parseSearchQuery('Variable,my-var')
    expect(result).toEqual([
      {
        kind: 'freeText',
        value: 'Variable,my-var',
        exact: false,
      },
    ] satisfies SearchQueryToken[])
  })

  test('it parses element tag selector', () => {
    const result = parseSearchQuery('<div>')
    expect(result).toEqual([
      {
        kind: 'selector',
        nodeKind: 'element',
        name: { value: 'div', matchType: 'exact' },
        classes: [],
        attributes: [],
      },
    ] satisfies SearchQueryToken[])
  })

  test('it parses element selector with id, classes, and attributes', () => {
    const result = parseSearchQuery(
      '<div#hero.btn.primary[alt][href*="/blog"][data-kind="cta"]>',
    )
    expect(result).toEqual([
      {
        kind: 'selector',
        nodeKind: 'element',
        name: { value: 'div', matchType: 'exact' },
        id: { value: 'hero', matchType: 'exact' },
        classes: [
          { value: 'btn', matchType: 'exact' },
          { value: 'primary', matchType: 'exact' },
        ],
        attributes: [
          { name: 'alt' },
          { name: 'href', operator: '*=', value: '/blog' },
          { name: 'data-kind', operator: '=', value: 'cta' },
        ],
      },
    ] satisfies SearchQueryToken[])
  })

  test('it parses PascalCase, package, prefix, and wildcard component selectors', () => {
    const result = parseSearchQuery(
      '<Button[variant="danger"]> <ui/Card> <component:ui-> <component:"My Modal">',
    )
    expect(result).toEqual([
      {
        kind: 'selector',
        nodeKind: 'component',
        name: { value: 'Button', matchType: 'exact' },
        classes: [],
        attributes: [{ name: 'variant', operator: '=', value: 'danger' }],
      },
      {
        kind: 'selector',
        nodeKind: 'component',
        package: { value: 'ui', matchType: 'prefix' },
        name: { value: 'Card', matchType: 'prefix' },
        classes: [],
        attributes: [],
      },
      {
        kind: 'selector',
        nodeKind: 'component',
        name: { value: 'ui-', matchType: 'prefix' },
        classes: [],
        attributes: [],
      },
      {
        kind: 'selector',
        nodeKind: 'component',
        name: { value: 'My Modal', matchType: 'exact' },
        classes: [],
        attributes: [],
      },
    ] satisfies SearchQueryToken[])
  })

  test('it parses style, event, and slot attribute namespaces in selectors', () => {
    const result = parseSearchQuery(
      '<[style:display=flex][event:click][slot="header"]>',
    )
    expect(result).toEqual([
      {
        kind: 'selector',
        classes: [],
        attributes: [
          { namespace: 'style', name: 'display', operator: '=', value: 'flex' },
          { namespace: 'event', name: 'click' },
          { namespace: 'slot', name: 'slot', operator: '=', value: 'header' },
        ],
      },
    ] satisfies SearchQueryToken[])
  })

  test('it parses reference queries with prefix, exact quoted, and wildcard segments', () => {
    const result = parseSearchQuery(
      '@workflow:"Broadcaster"/"Emit event" @component:ui- @component:"ui-" @component:*button* @event:* @formula:/formatDate',
    )
    expect(result).toEqual([
      {
        kind: 'reference',
        targetKind: 'workflow',
        rootScoped: false,
        segments: [
          { value: 'Broadcaster', matchType: 'exact' },
          { value: 'Emit event', matchType: 'exact' },
        ],
      },
      {
        kind: 'reference',
        targetKind: 'component',
        rootScoped: false,
        segments: [{ value: 'ui-', matchType: 'prefix' }],
      },
      {
        kind: 'reference',
        targetKind: 'component',
        rootScoped: false,
        segments: [{ value: 'ui-', matchType: 'exact' }],
      },
      {
        kind: 'reference',
        targetKind: 'component',
        rootScoped: false,
        segments: [
          {
            value: '*button*',
            matchType: 'wildcard',
            regex: /^.*button.*$/i,
          },
        ],
      },
      {
        kind: 'reference',
        targetKind: 'event',
        rootScoped: false,
        segments: [
          {
            value: '*',
            matchType: 'wildcard',
            regex: /^.*$/i,
          },
        ],
      },
      {
        kind: 'reference',
        targetKind: 'formula',
        rootScoped: true,
        segments: [{ value: 'formatDate', matchType: 'prefix' }],
      },
    ] satisfies SearchQueryToken[])
  })

  test('it parses selector and free text tokens together', () => {
    const result = parseSearchQuery('<button.primary> Submit form')
    expect(result).toEqual([
      {
        kind: 'selector',
        nodeKind: 'element',
        name: { value: 'button', matchType: 'exact' },
        classes: [{ value: 'primary', matchType: 'exact' }],
        attributes: [],
      },
      {
        kind: 'freeText',
        value: 'Submit form',
        exact: false,
      },
    ] satisfies SearchQueryToken[])
  })

  test('it falls back to free text for unrecognized @ or key:value strings', () => {
    const result = parseSearchQuery(
      '@nordcraft/metadata @node:root @formula-arg:fn/x @api-input:api/in @animation:fade background: red',
    )
    expect(result).toEqual([
      {
        kind: 'freeText',
        value:
          '@nordcraft/metadata @node:root @formula-arg:fn/x @api-input:api/in @animation:fade background: red',
        exact: false,
      },
    ] satisfies SearchQueryToken[])
  })
})

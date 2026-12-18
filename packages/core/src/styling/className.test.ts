import { describe, expect, test } from 'bun:test'
import type { ElementNodeModel } from '../component/component.types'
import {
  getClassName,
  getPathClassName,
  getStaticStyleAndVariants,
  toValidClassName,
} from './className'
import { getNodeStyles } from './style.css'
import { variantSelector, type StyleVariant } from './variantSelector'

describe('toValidClassName()', () => {
  test('it trims leading and trailing whitespace and replace the remaining whitespace with hyphens', () => {
    expect(toValidClassName('  my class  ')).toBe('my-class')
  })

  test('it escapes invalid characters by prefixing them with a backslash, if flag is set', () => {
    expect(toValidClassName('my.class', true)).toBe('my\\.class')
  })

  test('it does not escape invalid characters by default', () => {
    expect(toValidClassName('my.class')).toBe('my.class')
  })

  test('it ensures the class name does not start with a number or special character', () => {
    expect(toValidClassName('1class')).toBe('_1class')
  })
})

describe('getClassName()', () => {
  test('it produces the same classname whether a nullish entry is provided or not', () => {
    expect(getClassName([null, undefined, { color: 'red' }] as any)).toBe(
      getClassName([{ color: 'red' }] as any),
    )
  })

  test('it produces the same classname whether an empty object is provided or not', () => {
    expect(getClassName([{}, { color: 'red' }] as any)).toBe(
      getClassName([{ color: 'red' }] as any),
    )
  })

  test('it ignores variant customProperties and editor metadata when hashing', () => {
    const baseVariant: StyleVariant = {
      hover: true,
      style: { background: 'var(--bg)' },
    }
    const variantWithNoisyCustomProp: StyleVariant = {
      id: 'variant-1',
      hover: true,
      style: { background: 'var(--bg)' },
      customProperties: {
        '--bg': {
          formula: {
            type: 'function',
            name: '@toddle/concatenate',
            display_name: 'Concatenate',
            variableArguments: true,
            label: 'Background color',
            arguments: [
              {
                name: '0',
                type: { type: 'String' },
                testValue: 'red',
                formula: { type: 'value', value: 'red' },
              },
            ],
          },
        },
      },
    }
    const variantWithStrippedCustomProp: StyleVariant = {
      hover: true,
      style: { background: 'var(--bg)' },
      customProperties: {
        '--bg': {
          formula: {
            type: 'function',
            name: '@toddle/concatenate',
            arguments: [
              {
                name: '0',
                formula: { type: 'value', value: 'red' },
              },
            ],
          },
        },
      },
    }
    const variantWithUnknownMeta = JSON.parse(
      JSON.stringify({
        ...baseVariant,
        label: 'Hover state',
        '@nordcraft/metadata': { comments: 'editor note' },
      }),
    ) as StyleVariant

    const expected = getClassName([{ padding: '24px' }, [baseVariant]])

    expect([
      getClassName([{ padding: '24px' }, [variantWithNoisyCustomProp]]),
      getClassName([{ padding: '24px' }, [variantWithStrippedCustomProp]]),
      getClassName([{ padding: '24px' }, [variantWithUnknownMeta]]),
    ]).toEqual([expected, expected, expected])
  })

  test('it ignores variants with no static style properties', () => {
    const expected = getClassName([{ color: 'red' }, undefined])
    const dynamicOnlyVariant: StyleVariant = {
      hover: true,
      style: {},
      customProperties: {
        '--bg': { formula: { type: 'path', path: ['Variables', 'bg'] } },
      },
    }

    expect(getClassName([{ color: 'red' }, [dynamicOnlyVariant]])).toBe(
      expected,
    )
  })

  test('it ignores non-CSS legacy fields and nullish values on style', () => {
    const legacyStyle = JSON.parse(
      JSON.stringify({
        color: 'red',
        padding: 4,
        background: null,
        variants: [{ hover: true, style: { color: 'blue' } }],
        breakpoints: { small: { color: 'green' } },
        shadows: [
          { x: 0, y: 1, blur: 2, spread: 0, color: '#000', inset: false },
        ],
      }),
    )

    expect(getClassName([legacyStyle, undefined])).toBe(
      getClassName([{ color: 'red', padding: 4 }, undefined]),
    )
  })

  test('it normalizes equivalent selector aliases and mediaQuery nullish entries', () => {
    const legacyVariant: StyleVariant = {
      firstChild: true,
      style: { color: 'red' },
      mediaQuery: {
        'min-width': '600px',
        'max-width': null,
      },
    }
    const modernVariant: StyleVariant = {
      'first-child': true,
      style: { color: 'red' },
      mediaQuery: {
        'min-width': '600px',
      },
    }
    const variantWithEmptyMediaQuery: StyleVariant = {
      hover: true,
      style: { color: 'blue' },
      mediaQuery: { 'min-width': null },
    }
    const variantWithoutMediaQuery: StyleVariant = {
      hover: true,
      style: { color: 'blue' },
    }
    const legacyClassVariant: StyleVariant = {
      class: 'active',
      style: { color: 'green' },
    }
    const modernClassVariant: StyleVariant = {
      className: 'active',
      style: { color: 'green' },
    }
    const otherLegacyClassVariant: StyleVariant = {
      class: 'inactive',
      style: { color: 'green' },
    }

    expect([
      getClassName([undefined, [legacyVariant]]),
      getClassName([undefined, [variantWithEmptyMediaQuery]]),
      getClassName([undefined, [legacyClassVariant]]),
      getClassName([undefined, [legacyClassVariant]]) !==
        getClassName([undefined, [otherLegacyClassVariant]]),
    ]).toEqual([
      getClassName([undefined, [modernVariant]]),
      getClassName([undefined, [variantWithoutMediaQuery]]),
      getClassName([undefined, [modernClassVariant]]),
      true,
    ])
  })

  test('it produces distinct classnames when CSS-relevant variant fields differ', () => {
    const hashes = [
      getClassName([undefined, [{ hover: true, style: { color: 'red' } }]]),
      getClassName([undefined, [{ focus: true, style: { color: 'red' } }]]),
      getClassName([
        undefined,
        [{ hover: true, style: { color: 'red' }, startingStyle: true }],
      ]),
      getClassName([
        undefined,
        [{ hover: true, style: { color: 'red' }, breakpoint: 'small' }],
      ]),
      getClassName([
        undefined,
        [
          {
            hover: true,
            style: { color: 'red' },
            mediaQuery: { 'max-width': '768px' },
          },
        ],
      ]),
      getClassName([undefined, [{ hover: true, style: { color: 'blue' } }]]),
      getClassName([{ color: 'red' }, undefined]),
      getClassName([undefined, [{ style: { color: 'red' } }]]),
      getClassName([
        undefined,
        [{ style: { color: 'red' }, mediaQuery: { 'min-width': '600px' } }],
      ]),
      getClassName([
        undefined,
        [{ style: { color: 'red' }, mediaQuery: { 'min-height': '600px' } }],
      ]),
      getClassName([
        undefined,
        [{ style: { color: 'red' }, mediaQuery: { 'max-height': '600px' } }],
      ]),
      getClassName([
        undefined,
        [
          {
            style: { color: 'red' },
            mediaQuery: { 'prefers-reduced-motion': 'reduce' },
          },
        ],
      ]),
    ]

    expect(new Set(hashes).size).toBe(hashes.length)
  })

  test('it keeps stylesheet class hash identical when static and dynamic variant customProperties metadata changes', () => {
    const rawNode: ElementNodeModel = {
      type: 'element',
      tag: 'button',
      style: { padding: '24px' },
      variants: [
        {
          id: 'v1',
          hover: true,
          style: { background: 'var(--bg)' },
          customProperties: {
            '--static': {
              formula: { type: 'value', value: '12px', label: 'Static size' },
            },
            '--bg': {
              formula: {
                type: 'function',
                name: '@toddle/concatenate',
                display_name: 'Concatenate',
                variableArguments: true,
                arguments: [
                  {
                    name: '0',
                    type: { type: 'String' },
                    formula: { type: 'value', value: 'red' },
                  },
                ],
              },
            },
          },
        },
      ],
    }
    const strippedNode: ElementNodeModel = {
      ...rawNode,
      variants: [
        {
          hover: true,
          style: { background: 'var(--bg)' },
          customProperties: {
            '--static': {
              formula: { type: 'value', value: '12px' },
            },
            '--bg': {
              formula: {
                type: 'function',
                name: '@toddle/concatenate',
                arguments: [
                  {
                    name: '0',
                    formula: { type: 'value', value: 'red' },
                  },
                ],
              },
            },
          },
        },
      ],
    }

    const rawHash = getClassName(getStaticStyleAndVariants(rawNode))
    const strippedHash = getClassName(getStaticStyleAndVariants(strippedNode))

    expect({
      rawHash,
      css: getNodeStyles(rawNode, rawHash),
    }).toEqual({
      rawHash: strippedHash,
      css: `

    .${strippedHash} {
      padding:24px;
    }

    .${strippedHash}:hover {
      --static:12px;
      background:var(--bg);
    }`,
    })
  })
})

describe('getPathClassName()', () => {
  test('it returns a stable classname for the same path', () => {
    const first = getPathClassName('0')
    expect(first.length).toBeGreaterThan(0)
    expect(getPathClassName('0')).toBe(first)
    expect(getPathClassName('0')).toBe(getPathClassName('0'))
  })

  test('it returns different classnames for different paths', () => {
    expect(getPathClassName('0.1')).not.toBe(getPathClassName('0.2'))
  })
})

describe('variantSelector()', () => {
  test('it builds canonical selectors in order across standard and legacy flags', () => {
    expect([
      variantSelector({ style: {} }),
      variantSelector({ hover: true, style: {} }),
      variantSelector({
        className: 'active',
        evenChild: true,
        firstChild: true,
        focusWithin: true,
        lastChild: true,
        active: true,
        autofill: true,
        checked: true,
        disabled: true,
        empty: true,
        focus: true,
        hover: true,
        invalid: true,
        link: true,
        visited: true,
        'first-of-type': true,
        'focus-visible': true,
        'last-of-type': true,
        'popover-open': true,
        pseudoElement: 'after',
        style: {},
      }),
      variantSelector({
        'nth-child(even)': true,
        'first-child': true,
        'focus-within': true,
        'last-child': true,
        style: {},
      }),
      variantSelector({
        class: 'legacy',
        hover: true,
        style: {},
      }),
      variantSelector({
        className: 'modern',
        class: 'legacy',
        style: {},
      }),
    ]).toEqual([
      '',
      ':hover',
      '.active:nth-child(even):first-child:focus-within:last-child:active:is(:-webkit-autofill, :autofill):checked:disabled:empty:focus:hover:invalid:link:visited:first-of-type:focus-visible:last-of-type:popover-open::after',
      ':nth-child(even):first-child:focus-within:last-child',
      '.legacy:hover',
      '.modern',
    ])
  })
})

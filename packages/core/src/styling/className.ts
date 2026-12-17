import type {
  ComponentNodeModel,
  CustomProperty,
  ElementNodeModel,
  MediaQuery,
  NodeStyleModel,
} from '../component/component.types'
import type { Nullable } from '../types'
import { appendUnit } from './customProperty'
import {
  generateAlphabeticName,
  hash,
  HASH_SEED,
  phash,
  phashCode,
} from './hash'
import { variantSelector, type StyleVariant } from './variantSelector'

// ASCII control-character delimiters prevent boundary collisions between adjacent fields
const STYLE_TAG = 26
const FIELD_SEPARATOR = 27
const VARIANT_SEPARATOR = 28
const VARIANTS_TAG = 29
const ENTRY_SEPARATOR = 30
const KEY_VALUE_SEPARATOR = 31
const STARTING_STYLE_FLAG = 1

const MEDIA_QUERY_KEYS = Object.keys({
  'min-width': true,
  'max-width': true,
  'min-height': true,
  'max-height': true,
  'prefers-reduced-motion': true,
} satisfies Record<keyof MediaQuery, true>) as ReadonlyArray<keyof MediaQuery>

const hashEntry = (h: number, key: string, value: string) =>
  phashCode(
    phash(phashCode(phash(h, key), KEY_VALUE_SEPARATOR), value),
    ENTRY_SEPARATOR,
  )

const hashStyle = (style: Nullable<NodeStyleModel>) => {
  if (!style) {
    return null
  }
  let h = HASH_SEED
  let hasEntries = false
  for (const key in style) {
    const value = style[key]
    if (typeof value === 'string' || typeof value === 'number') {
      hasEntries = true
      h = hashEntry(h, key, typeof value === 'string' ? value : String(value))
    }
  }
  return hasEntries ? h : null
}

const hashMediaQuery = (h: number, mediaQuery: Nullable<MediaQuery>) => {
  if (!mediaQuery) {
    return h
  }
  for (const key of MEDIA_QUERY_KEYS) {
    const value = mediaQuery[key]
    if (value != null) {
      h = hashEntry(h, key, value)
    }
  }
  return h
}

// Classnames are reused a lot; caching the generated base-52 name by numeric hash
// avoids re-running generateAlphabeticName without retaining serialized style strings.
const CLASSNAME_LOOKUP = new Map<number, string>()

export const getClassName = (
  object: [Nullable<NodeStyleModel>, Nullable<StyleVariant[]>],
) => {
  let h = HASH_SEED
  for (let i = 0; i < object.length; i++) {
    const item = object[i]
    if (item == null) {
      continue
    }
    if (Array.isArray(item)) {
      let hasVariants = false
      let vh = phashCode(h, VARIANTS_TAG)
      for (let j = 0; j < item.length; j++) {
        const variant = item[j]
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
        if (!variant) {
          continue
        }
        const styleHash = hashStyle(variant.style)
        if (styleHash === null) {
          continue
        }
        hasVariants = true
        vh = phashCode(vh, VARIANT_SEPARATOR)
        const selector = variantSelector(variant)
        if (selector) {
          vh = phash(vh, selector)
        }
        vh = phashCode(vh, FIELD_SEPARATOR)
        vh = hashMediaQuery(vh, variant.mediaQuery)
        vh = phashCode(vh, FIELD_SEPARATOR)
        if (variant.breakpoint != null) {
          vh = phash(vh, variant.breakpoint)
        }
        vh = phashCode(vh, FIELD_SEPARATOR)
        if (variant.startingStyle) {
          vh = phashCode(vh, STARTING_STYLE_FLAG)
        }
        vh = phashCode(vh, styleHash)
      }
      if (hasVariants) {
        h = vh
      }
    } else if (typeof item === 'object') {
      const styleHash = hashStyle(item)
      if (styleHash !== null) {
        h = phashCode(phashCode(h, STYLE_TAG), styleHash)
      }
    }
  }
  const hashKey = Math.abs(h)
  const cached = CLASSNAME_LOOKUP.get(hashKey)
  if (cached !== undefined) {
    return cached
  }
  const className = generateAlphabeticName(hashKey)
  CLASSNAME_LOOKUP.set(hashKey, className)
  return className
}

// Path classnames are reused heavily (one per node render), so we cache them by path string.
const PATH_CLASSNAME_LOOKUP = new Map<string, string>()

export const getPathClassName = (path: string) => {
  const cached = PATH_CLASSNAME_LOOKUP.get(path)
  if (cached) {
    return cached
  }
  const className = generateAlphabeticName(hash(path))
  PATH_CLASSNAME_LOOKUP.set(path, className)
  return className
}

const getStaticCustomPropertyStyles = (
  customProperties: Record<`--${string}`, CustomProperty> | undefined,
) => {
  if (!customProperties) {
    return {}
  }
  const result: Record<string, any> = {}
  for (const key in customProperties) {
    const value = customProperties[key as `--${string}`]!
    if (value.formula?.type === 'value') {
      result[key] = appendUnit(value.formula.value, value.unit)
    }
  }
  return result
}
const mergeStaticStyle = (
  style: NodeStyleModel | undefined | null,
  customProperties: Record<`--${string}`, CustomProperty> | undefined,
): Nullable<NodeStyleModel> => {
  if (!style && !customProperties) {
    return undefined
  }
  const staticStyles = getStaticCustomPropertyStyles(customProperties)
  const merged = { ...staticStyles, ...style }
  return Object.keys(merged).length > 0 ? merged : undefined
}

export const getStaticStyleAndVariants = (
  node: ElementNodeModel | ComponentNodeModel,
) => {
  const variants =
    node.variants ??
    (node.style?.variants as unknown as StyleVariant[] | undefined)

  if (!node.style && !node.customProperties && !variants) {
    return [undefined, undefined] as [
      Nullable<NodeStyleModel>,
      Nullable<StyleVariant[]>,
    ]
  }

  const staticStyle = mergeStaticStyle(
    node.style,
    node.customProperties ?? undefined,
  )
  const mappedVariants = variants?.map((variant) => ({
    ...variant,
    style: mergeStaticStyle(
      variant.style,
      variant.customProperties ?? undefined,
    ),
  }))

  return [
    staticStyle,
    mappedVariants && mappedVariants.length > 0 ? mappedVariants : undefined,
  ] as [Nullable<NodeStyleModel>, Nullable<StyleVariant[]>]
}

const VALID_CLASSNAME_LOOKUP = new Map<string, string>()

export const toValidClassName = (
  input: string,
  escapeSpecialCharacters = false,
) => {
  if (!escapeSpecialCharacters) {
    const cached = VALID_CLASSNAME_LOOKUP.get(input)
    if (cached !== undefined) {
      return cached
    }
  }
  // Replace invalid characters with hyphens
  let className = input
    // Remove leading and trailing whitespace
    .trim()
    // Replace whitespace with hyphens
    .replace(/\s+/g, '-')

  if (escapeSpecialCharacters) {
    className = className.replace(/[^a-zA-Z0-9-_]/g, (match) => `\\${match}`)
  }

  // Ensure the class name doesn't start with a number or special character
  if (className.length > 0) {
    const code = className.charCodeAt(0)
    if (!((code >= 65 && code <= 90) || (code >= 97 && code <= 122))) {
      className = `_${className}`
    }
  }

  if (!escapeSpecialCharacters) {
    VALID_CLASSNAME_LOOKUP.set(input, className)
  }
  return className
}

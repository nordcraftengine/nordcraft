import type {
  ComponentNodeModel,
  CustomProperty,
  ElementNodeModel,
  MediaQuery,
  NodeStyleModel,
} from '../component/component.types'
import type { Nullable } from '../types'
import { appendUnit } from './customProperty'
import { generateAlphabeticName, hash } from './hash'
import { variantSelector, type StyleVariant } from './variantSelector'

interface HashableVariant {
  selector?: string
  style: NodeStyleModel
  mediaQuery?: MediaQuery
  breakpoint?: StyleVariant['breakpoint']
  startingStyle?: true
}

const pickStyle = (
  style: Nullable<NodeStyleModel>,
): NodeStyleModel | undefined => {
  if (!style) {
    return undefined
  }
  let picked: NodeStyleModel | undefined
  for (const key in style) {
    const value = style[key]
    if (typeof value === 'string' || typeof value === 'number') {
      picked ??= {}
      picked[key] = value
    }
  }
  return picked
}

const pickMediaQuery = (
  mediaQuery: Nullable<MediaQuery>,
): MediaQuery | undefined => {
  if (!mediaQuery) {
    return undefined
  }
  let picked: MediaQuery | undefined
  if (mediaQuery['min-width'] != null) {
    picked ??= {}
    picked['min-width'] = mediaQuery['min-width']
  }
  if (mediaQuery['max-width'] != null) {
    picked ??= {}
    picked['max-width'] = mediaQuery['max-width']
  }
  if (mediaQuery['min-height'] != null) {
    picked ??= {}
    picked['min-height'] = mediaQuery['min-height']
  }
  if (mediaQuery['max-height'] != null) {
    picked ??= {}
    picked['max-height'] = mediaQuery['max-height']
  }
  if (mediaQuery['prefers-reduced-motion'] != null) {
    picked ??= {}
    picked['prefers-reduced-motion'] = mediaQuery['prefers-reduced-motion']
  }
  return picked
}

const pickVariants = (
  variants: Nullable<StyleVariant[]>,
): HashableVariant[] | undefined => {
  if (!variants || variants.length === 0) {
    return undefined
  }
  let picked: HashableVariant[] | undefined
  for (let i = 0; i < variants.length; i++) {
    const variant = variants[i]
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    if (!variant) {
      continue
    }
    const style = pickStyle(variant.style)
    if (!style) {
      continue
    }
    const selector = variantSelector(variant)
    const mediaQuery = pickMediaQuery(variant.mediaQuery)
    const entry: HashableVariant = { style }
    if (selector) {
      entry.selector = selector
    }
    if (mediaQuery) {
      entry.mediaQuery = mediaQuery
    }
    if (variant.breakpoint != null) {
      entry.breakpoint = variant.breakpoint
    }
    if (variant.startingStyle) {
      entry.startingStyle = true
    }
    picked ??= []
    picked.push(entry)
  }
  return picked
}

// Classnames are reused a lot, and JS hashing is expensive, so there is benefit in caching them in a native hashmap.
const CLASSNAME_LOOKUP = new Map<string, string>()

export const getClassName = (
  object: [Nullable<NodeStyleModel>, Nullable<StyleVariant[]>],
) => {
  const normalized: Array<NodeStyleModel | HashableVariant[]> = []
  for (let i = 0; i < object.length; i++) {
    const item = object[i]
    if (item == null) {
      continue
    }
    if (Array.isArray(item)) {
      const variants = pickVariants(item)
      if (variants) {
        normalized.push(variants)
      }
    } else if (typeof item === 'object') {
      const style = pickStyle(item)
      if (style) {
        normalized.push(style)
      }
    }
  }
  const stringified = JSON.stringify(normalized)
  const cached = CLASSNAME_LOOKUP.get(stringified)
  if (cached !== undefined) {
    return cached
  }
  const className = generateAlphabeticName(hash(stringified))
  CLASSNAME_LOOKUP.set(stringified, className)
  return className
}

// Path classnames are reused heavily (one per node render), so we want to cache them
// Kept separate from CLASSNAME_LOOKUP to avoid key collisions between paths and stringified style objects.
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

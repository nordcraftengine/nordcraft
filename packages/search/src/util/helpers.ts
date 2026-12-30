import type {
  ActionModel,
  CustomActionArgument,
  CustomActionModel,
  ElementNodeModel,
  FunctionArgument,
  Nullable,
} from '@nordcraft/core'
import { isDefined } from '@nordcraft/core'

interface PathIndexNode {
  isListed: boolean
  children?: Map<string | number, PathIndexNode>
}

/**
 * A trie of the paths to visit, keyed by path segment. It is undefined when no
 * paths are listed, which means that all paths are searched.
 */
export type PathIndex = PathIndexNode | undefined

/**
 * Indexes pathsToVisit, so the cost of matching a path doesn't depend on the
 * number of paths to visit.
 */
export function createPathIndex(
  pathsToVisit: (string | number)[][],
): PathIndex {
  if (pathsToVisit.length === 0) {
    return undefined
  }
  const root: PathIndexNode = { isListed: false }
  for (const path of pathsToVisit) {
    let node = root
    for (const segment of path) {
      node.children ??= new Map()
      let child = node.children.get(segment)
      if (!child) {
        child = { isListed: false }
        node.children.set(segment, child)
      }
      node = child
    }
    // Paths below a listed path must stay in the index, as they can still be
    // matched exactly
    node.isListed = true
  }
  return root
}

/**
 * Matches a path against the indexed paths to visit
 * - `exact`: the path is listed
 * - `tree`: the path is above or below a listed path, or no paths are listed
 * - `none`: the path should not be visited
 */
export function matchPath(
  index: PathIndex,
  path: (string | number)[],
): 'exact' | 'tree' | 'none' {
  if (!index) {
    return 'tree'
  }
  let node = index
  let isBelowListedPath = node.isListed
  for (const segment of path) {
    const child = node.children?.get(segment)
    if (!child) {
      return isBelowListedPath ? 'tree' : 'none'
    }
    node = child
    isBelowListedPath ||= node.isListed
  }
  return node.isListed ? 'exact' : 'tree'
}

export const isLegacyAction = (
  model: ActionModel,
): model is CustomActionModel => {
  switch (model.type) {
    case 'Custom':
    case undefined:
      // Legacy action has no version, while newer ones have a version 2+
      return !model.version && LEGACY_CUSTOM_ACTIONS.has(model.name)
    default:
      return false
  }
}

const LEGACY_CUSTOM_ACTIONS = new Set([
  'If',
  'PreventDefault',
  'StopPropagation',
  'CopyToClipboard',
  'UpdateVariable',
  'Update Variable',
  'Update URL parameter',
  'updateUrlParameters',
  'UpdateQueryParam',
  'Fetch',
  'SetTimeout',
  'SetInterval',
  'FocusElement',
  'Debug',
  'GoToURL',
  'TriggerEvent',
  'Set session cookies',
  '@toddle/setSessionCookies',
])

interface BaseInteractiveContent {
  tag: string
}

interface InteractiveContentWithAttributeRequirement extends BaseInteractiveContent {
  whenAttributeIsPresent: string
}

interface InteractiveContentWithNegativeAttributeRequirement extends BaseInteractiveContent {
  whenAttributeIsNot: { attribute: string; value: string }
}

export type InteractiveContent =
  | BaseInteractiveContent
  | InteractiveContentWithAttributeRequirement
  | InteractiveContentWithNegativeAttributeRequirement

const INTERACTIVE_CONTENT: InteractiveContent[] = [
  { tag: 'button' },
  { tag: 'details' },
  { tag: 'embed' },
  { tag: 'iframe' },
  { tag: 'label' },
  { tag: 'select' },
  { tag: 'textarea' },
  { tag: 'a', whenAttributeIsPresent: 'href' },
  { tag: 'audio', whenAttributeIsPresent: 'controls' },
  { tag: 'img', whenAttributeIsPresent: 'usemap' },
  { tag: 'input', whenAttributeIsNot: { attribute: 'type', value: 'hidden' } },
  { tag: 'object', whenAttributeIsPresent: 'usemap' },
  { tag: 'video', whenAttributeIsPresent: 'controls' },
]

export const interactiveContentElementDefinition = (
  element: ElementNodeModel,
) =>
  INTERACTIVE_CONTENT.find((ic) => {
    if (element.tag !== ic.tag) {
      return false
    }
    if ('whenAttributeIsPresent' in ic) {
      return isDefined(element.attrs?.[ic.whenAttributeIsPresent])
    }
    if ('whenAttributeIsNot' in ic) {
      const attributeFormula = element.attrs?.[ic.whenAttributeIsNot.attribute]
      return (
        attributeFormula?.type === 'value' &&
        attributeFormula.value === ic.whenAttributeIsNot.value
      )
    }
    return true
  })

export const ARRAY_ARGUMENT_MAPPINGS = { List: 'Array' }
export const PREDICATE_ARGUMENT_MAPPINGS = {
  ...ARRAY_ARGUMENT_MAPPINGS,
  'Predicate fx': 'Formula',
}

export const renameArguments = <
  T extends FunctionArgument | CustomActionArgument,
>(
  mappings: Record<string, string>,
  args: Nullable<Partial<T[]>>,
): T[] =>
  args
    ?.filter((arg) => isDefined(arg))
    .map((arg) => ({
      ...arg,
      // Let's adjust the names
      name:
        typeof arg.name === 'string'
          ? (mappings[arg.name] ?? arg.name)
          : arg.name,
    })) ?? []

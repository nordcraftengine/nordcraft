import { isDefined, type Component } from '@nordcraft/core'
import type { Base } from '../../../types'
import {
  matchesSegment,
  type SegmentMatcher,
} from '../../../util/parseSearchQuery'

export type ComponentMemberType =
  | 'formulas'
  | 'workflows'
  | 'attributes'
  | 'apis'

const CSS_VAR_REGEX = /var\(\s*(--[\w-]+)/g

export function matcherMemoKey(matcher: SegmentMatcher | undefined): string {
  return matcher ? `${matcher.matchType}:${matcher.value}` : ''
}

/**
 * Splits a 1-, 2-, or 3-segment reference path into `{ pkgMatcher, compMatcher, targetMatcher }`:
 * - `[target]` -> `{ targetMatcher }`
 * - `[comp, target]` -> `{ compMatcher, targetMatcher }`
 * - `[pkg, comp, target]` -> `{ pkgMatcher, compMatcher, targetMatcher }`
 */
export function parseHierarchicalSegments(segments: SegmentMatcher[]): {
  pkgMatcher?: SegmentMatcher
  compMatcher?: SegmentMatcher
  targetMatcher: SegmentMatcher
} {
  return {
    pkgMatcher: segments.length === 3 ? segments[0] : undefined,
    compMatcher:
      segments.length === 3
        ? segments[1]
        : segments.length === 2
          ? segments[0]
          : undefined,
    targetMatcher: segments[segments.length - 1],
  }
}

/**
 * Checks whether a `(providerName, packageName)` pair matches optional component and package matchers.
 * When `pkgMatcher` is omitted, packaged providers are excluded unless `allowUnscopedPackage` is true.
 */
export function matchesProvider(options: {
  providerName: string | undefined
  packageName: string | null | undefined
  compMatcher?: SegmentMatcher
  pkgMatcher?: SegmentMatcher
  allowUnscopedPackage?: boolean
}): boolean {
  const {
    providerName,
    packageName,
    compMatcher,
    pkgMatcher,
    allowUnscopedPackage = false,
  } = options

  if (pkgMatcher) {
    if (!matchesSegment(packageName, pkgMatcher)) {
      return false
    }
  } else if (!allowUnscopedPackage && isDefined(packageName)) {
    return false
  }

  if (compMatcher && !matchesSegment(providerName, compMatcher)) {
    return false
  }

  return true
}

export function getTargetComponent(
  files: Base['files'],
  componentName: string,
  packageName?: string,
): Component | undefined {
  return packageName
    ? files.packages?.[packageName]?.components[componentName]
    : files.components[componentName]
}

/**
 * Collects all record keys (and optionally display `name`s) matching `matcher`.
 */
export function collectMatchingRecordKeys(
  record:
    | Record<string, { name?: string | null } | null | undefined>
    | null
    | undefined,
  matcher: SegmentMatcher,
  includeNames = false,
): Set<string> {
  const result = new Set<string>()
  if (!record) {
    return result
  }
  for (const key in record) {
    const item = record[key]
    if (matchesSegment(key, matcher) || matchesSegment(item?.name, matcher)) {
      result.add(key)
      if (includeNames && item?.name) {
        result.add(item.name)
      }
    }
  }
  return result
}

export function getMemoizedRecordIds(options: {
  data: Base
  memoKey: string
  record:
    | Record<string, { name?: string | null } | null | undefined>
    | null
    | undefined
  matcher: SegmentMatcher
}): Set<string> {
  const { data, memoKey, record, matcher } = options
  return data.memo(`${memoKey}/${matcherMemoKey(matcher)}`, () =>
    collectMatchingRecordKeys(record, matcher, true),
  )
}

export function getMemoizedComponentMemberKeys(options: {
  data: Base
  componentName: string
  memberType: ComponentMemberType
  matcher: SegmentMatcher
  packageName?: string
}): { keys: Set<string>; hasComp: boolean } {
  const { data, componentName, memberType, matcher, packageName } = options
  return data.memo(
    `ref-cm/${memberType}/${packageName ?? ''}/${componentName}/${matcherMemoKey(matcher)}`,
    () => {
      const comp = getTargetComponent(data.files, componentName, packageName)
      return {
        keys: collectMatchingRecordKeys(comp?.[memberType], matcher),
        hasComp: isDefined(comp),
      }
    },
  )
}

export function matchesComponentMemberKey(options: {
  data: Base
  componentName: string
  memberType: ComponentMemberType
  matcher: SegmentMatcher
  key: string
  packageName?: string
}): boolean {
  const { data, componentName, memberType, matcher, key, packageName } = options
  const { keys, hasComp } = getMemoizedComponentMemberKeys({
    data,
    componentName,
    memberType,
    matcher,
    packageName,
  })
  return hasComp ? keys.has(key) : matchesSegment(key, matcher)
}

export function resolveContextProvider(
  files: Base['files'],
  consumingCompName: string,
  contextKey: string,
): { providerName: string; packageName?: string } {
  const ctx = files.components[consumingCompName]?.contexts?.[contextKey]
  if (ctx) {
    return {
      providerName: ctx.componentName ?? contextKey,
      packageName: ctx.package ?? undefined,
    }
  }
  const slashIdx = contextKey.indexOf('/')
  if (slashIdx > 0) {
    return {
      packageName: contextKey.slice(0, slashIdx),
      providerName: contextKey.slice(slashIdx + 1),
    }
  }
  return { providerName: contextKey }
}

export function componentHasMatchingContext(
  comp: Component,
  compMatcher: SegmentMatcher,
  pkgMatcher?: SegmentMatcher,
): boolean {
  if (!comp.contexts) {
    return false
  }
  for (const ctxKey in comp.contexts) {
    const ctx = comp.contexts[ctxKey]
    if (!ctx) {
      continue
    }
    if (
      matchesProvider({
        providerName: ctx.componentName ?? ctxKey,
        packageName: ctx.package,
        compMatcher,
        pkgMatcher,
      })
    ) {
      return true
    }
  }
  return false
}

export function matchesCssVarName(
  actualVar: string,
  matcher: SegmentMatcher,
): boolean {
  if (matchesSegment(actualVar, matcher)) {
    return true
  }
  return (
    actualVar.startsWith('--') &&
    !matcher.value.startsWith('--') &&
    matchesSegment(actualVar.slice(2), matcher)
  )
}

export function hasCssVarRef(
  styleValue: string,
  matcher: SegmentMatcher,
): boolean {
  if (!styleValue.includes('var(')) {
    return false
  }
  for (const match of styleValue.matchAll(CSS_VAR_REGEX)) {
    if (matchesCssVarName(match[1], matcher)) {
      return true
    }
  }
  return false
}

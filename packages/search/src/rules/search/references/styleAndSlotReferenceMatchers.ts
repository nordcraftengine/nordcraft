import { isDefined } from '@nordcraft/core'
import type { NodeType } from '../../../types'
import {
  matchesSegment,
  type ReferenceToken,
} from '../../../util/parseSearchQuery'
import {
  hasCssVarRef,
  matcherMemoKey,
  matchesCssVarName,
  matchesProvider,
  parseHierarchicalSegments,
} from './referenceSearchUtils'

export function matchSlotReference(
  data: NodeType,
  token: ReferenceToken,
): boolean {
  if (data.nodeType !== 'component-node' || !isDefined(data.value)) {
    return false
  }
  const { pkgMatcher, compMatcher, targetMatcher } = parseHierarchicalSegments(
    token.segments,
  )
  const node = data.value
  const currentCompName = String(data.path[1] ?? '')
  const nodeId = String(data.path[3] ?? '')

  // 1. Slot node definition inside target component
  if (
    !isDefined(pkgMatcher) &&
    node.type === 'slot' &&
    (!isDefined(compMatcher) || matchesSegment(currentCompName, compMatcher)) &&
    matchesSegment(node.name ?? 'default', targetMatcher)
  ) {
    return true
  }

  // 2. Child node passed into an instance of the target component
  if (!matchesSegment(node.slot ?? 'default', targetMatcher)) {
    return false
  }

  const slottedChildIds = data.memo(
    `ref-slot-children/${currentCompName}/${matcherMemoKey(pkgMatcher)}/${matcherMemoKey(compMatcher)}`,
    () => {
      const childIds = new Set<string>()
      const currentComp = data.files.components[currentCompName]
      for (const k in currentComp?.nodes) {
        const candidateParent = currentComp.nodes[k]
        if (
          candidateParent?.type === 'component' &&
          matchesProvider({
            providerName: candidateParent.name,
            packageName: candidateParent.package,
            compMatcher,
            pkgMatcher,
          })
        ) {
          for (const cId of candidateParent.children ?? []) {
            childIds.add(cId)
          }
        }
      }
      return childIds
    },
  )

  return slottedChildIds.has(nodeId)
}

export function matchCssReference(
  data: NodeType,
  token: ReferenceToken,
): boolean {
  const matcher = token.segments[0]

  if (data.nodeType === 'style-declaration') {
    return (
      typeof data.value.styleValue === 'string' &&
      hasCssVarRef(data.value.styleValue, matcher)
    )
  }

  if (data.nodeType === 'custom-property') {
    return matchesCssVarName(data.value.key, matcher)
  }

  if (data.nodeType === 'project-theme-property') {
    const propDef = data.value.value
    if (
      typeof propDef.initialValue === 'string' &&
      hasCssVarRef(propDef.initialValue, matcher)
    ) {
      return true
    }
    for (const k in propDef.values) {
      const val = propDef.values[k]
      if (typeof val === 'string' && hasCssVarRef(val, matcher)) {
        return true
      }
    }
  }

  return false
}

export function matchPackageReference(
  data: NodeType,
  token: ReferenceToken,
): boolean {
  const pkgMatcher = token.segments[0]

  switch (data.nodeType) {
    case 'component-node':
      return (
        data.value?.type === 'component' &&
        matchesSegment(data.value.package, pkgMatcher)
      )
    case 'component-context':
      return matchesSegment(data.value.package, pkgMatcher)
    case 'formula':
      return (
        data.value.type === 'function' &&
        matchesSegment(data.value.package, pkgMatcher)
      )
    case 'action-model':
      return (
        (data.value.type === 'Custom' || data.value.type === undefined) &&
        matchesSegment(data.value.package, pkgMatcher)
      )
    default:
      return false
  }
}

import { isDefined, isLegacyApi } from '@nordcraft/core'
import type { NodeType } from '../../../types'
import { isLegacyAction } from '../../../util/helpers'
import {
  matchesSegment,
  type ReferenceToken,
} from '../../../util/parseSearchQuery'
import {
  getMemoizedComponentMemberKeys,
  getMemoizedRecordIds,
  matchesComponentMemberKey,
  matchesProvider,
  parseHierarchicalSegments,
} from './referenceSearchUtils'

export function matchActionReference(
  data: NodeType,
  token: ReferenceToken,
): boolean {
  if (data.nodeType !== 'action-model') {
    return false
  }
  const action = data.value
  const { segments, rootScoped } = token

  if (segments.length === 1) {
    const targetMatcher = segments[0]
    if (
      !rootScoped &&
      action.type !== 'Custom' &&
      isDefined(action.type) &&
      matchesSegment(action.type, targetMatcher)
    ) {
      return true
    }
    if (action.type === 'Custom' || action.type === undefined) {
      if (rootScoped && action.package) {
        return false
      }
      if (matchesSegment(action.name, targetMatcher)) {
        return true
      }
      const actionIds = getMemoizedRecordIds({
        data,
        memoKey: 'ref-pa',
        record: data.files.actions,
        matcher: targetMatcher,
      })
      return actionIds.has(action.name)
    }
    return false
  }

  if (segments.length === 2) {
    const [pkgMatcher, targetMatcher] = segments
    if (
      (action.type === 'Custom' || action.type === undefined) &&
      isDefined(action.package) &&
      matchesSegment(action.package, pkgMatcher)
    ) {
      if (matchesSegment(action.name, targetMatcher)) {
        return true
      }
      const pkgActionIds = getMemoizedRecordIds({
        data,
        memoKey: `ref-pkga/${action.package}`,
        record: data.files.packages?.[action.package]?.actions,
        matcher: targetMatcher,
      })
      return pkgActionIds.has(action.name)
    }
  }

  return false
}

export function matchVariableReference(
  data: NodeType,
  token: ReferenceToken,
): boolean {
  if (data.path[0] !== 'components') {
    return false
  }
  const { compMatcher, targetMatcher } = parseHierarchicalSegments(
    token.segments,
  )
  if (isDefined(compMatcher) && !matchesSegment(data.path[1], compMatcher)) {
    return false
  }
  if (data.nodeType === 'formula') {
    return (
      data.value.type === 'path' &&
      data.value.path[0] === 'Variables' &&
      matchesSegment(data.value.path[1], targetMatcher)
    )
  }
  if (data.nodeType === 'action-model') {
    return (
      data.value.type === 'SetVariable' &&
      matchesSegment(data.value.variable, targetMatcher)
    )
  }
  return false
}

export function matchAttributeReference(
  data: NodeType,
  token: ReferenceToken,
): boolean {
  const { pkgMatcher, compMatcher, targetMatcher } = parseHierarchicalSegments(
    token.segments,
  )

  if (data.nodeType === 'formula') {
    if (
      isDefined(pkgMatcher) ||
      data.value.type !== 'path' ||
      data.value.path[0] !== 'Attributes' ||
      !isDefined(data.value.path[1]) ||
      data.path[0] !== 'components'
    ) {
      return false
    }
    const currentComp = String(data.path[1])
    if (isDefined(compMatcher) && !matchesSegment(currentComp, compMatcher)) {
      return false
    }
    return matchesComponentMemberKey({
      data,
      componentName: currentComp,
      memberType: 'attributes',
      matcher: targetMatcher,
      key: String(data.value.path[1]),
    })
  }

  if (data.nodeType === 'component-node-attribute') {
    const { node, value } = data
    if (node.type !== 'component') {
      return false
    }
    if (
      !matchesProvider({
        providerName: node.name,
        packageName: node.package,
        compMatcher,
        pkgMatcher,
        allowUnscopedPackage: !isDefined(compMatcher),
      })
    ) {
      return false
    }
    return matchesComponentMemberKey({
      data,
      componentName: node.name,
      memberType: 'attributes',
      matcher: targetMatcher,
      key: value.key,
      packageName: node.package ?? undefined,
    })
  }

  return false
}

export function matchEventReference(
  data: NodeType,
  token: ReferenceToken,
): boolean {
  const { pkgMatcher, compMatcher, targetMatcher } = parseHierarchicalSegments(
    token.segments,
  )

  if (data.nodeType === 'action-model') {
    if (isDefined(pkgMatcher) || data.path[0] !== 'components') {
      return false
    }
    if (isDefined(compMatcher) && !matchesSegment(data.path[1], compMatcher)) {
      return false
    }
    const action = data.value
    if (isLegacyAction(action)) {
      if (
        'name' in action &&
        'arguments' in action &&
        action.name === 'TriggerEvent' &&
        !isDefined(action.version)
      ) {
        const nameArg = action.arguments?.find(
          (a) => a?.name === 'name',
        )?.formula
        return (
          nameArg?.type === 'value' &&
          typeof nameArg.value === 'string' &&
          matchesSegment(nameArg.value, targetMatcher)
        )
      }
      return false
    }
    return (
      action.type === 'TriggerEvent' &&
      matchesSegment(action.event, targetMatcher)
    )
  }

  if (data.nodeType === 'component-node') {
    const node = data.value
    if (
      !node ||
      (node.type !== 'component' && node.type !== 'element') ||
      !node.events
    ) {
      return false
    }
    if (isDefined(compMatcher)) {
      if (
        node.type !== 'component' ||
        !matchesProvider({
          providerName: node.name,
          packageName: node.package,
          compMatcher,
          pkgMatcher,
        })
      ) {
        return false
      }
    }
    for (const eventKey in node.events) {
      if (
        isDefined(node.events[eventKey]) &&
        matchesSegment(eventKey, targetMatcher)
      ) {
        return true
      }
    }
  }

  return false
}

export function matchApiReference(
  data: NodeType,
  token: ReferenceToken,
): boolean {
  if (data.path[0] !== 'components') {
    return false
  }
  const { compMatcher, targetMatcher } = parseHierarchicalSegments(
    token.segments,
  )
  const currentComp = String(data.path[1])
  if (isDefined(compMatcher) && !matchesSegment(currentComp, compMatcher)) {
    return false
  }

  let apiKey: string | undefined
  if (
    data.nodeType === 'formula' &&
    data.value.type === 'path' &&
    data.value.path[0] === 'Apis' &&
    typeof data.value.path[1] === 'string'
  ) {
    apiKey = data.value.path[1]
  } else if (
    data.nodeType === 'action-model' &&
    (data.value.type === 'Fetch' || data.value.type === 'AbortFetch')
  ) {
    apiKey = data.value.api
  }

  if (!isDefined(apiKey)) {
    return false
  }

  const { keys: apiKeys } = getMemoizedComponentMemberKeys({
    data,
    componentName: currentComp,
    memberType: 'apis',
    matcher: targetMatcher,
  })
  return apiKeys.has(apiKey) || matchesSegment(apiKey, targetMatcher)
}

export function matchApiServiceReference(
  data: NodeType,
  token: ReferenceToken,
): boolean {
  if (
    data.nodeType !== 'component-api' ||
    isLegacyApi(data.value) ||
    typeof data.value.service !== 'string'
  ) {
    return false
  }
  const targetMatcher = token.segments[0]
  const serviceNames = getMemoizedRecordIds({
    data,
    memoKey: 'ref-svc',
    record: data.files.services,
    matcher: targetMatcher,
  })
  return (
    serviceNames.has(data.value.service) ||
    matchesSegment(data.value.service, targetMatcher)
  )
}

export function matchUrlParamReference(
  data: NodeType,
  token: ReferenceToken,
): boolean {
  const { compMatcher, targetMatcher } = parseHierarchicalSegments(
    token.segments,
  )
  if (
    isDefined(compMatcher) &&
    (data.path[0] !== 'components' ||
      !matchesSegment(data.path[1], compMatcher))
  ) {
    return false
  }

  if (data.nodeType === 'formula' && data.value.type === 'path') {
    const root = data.value.path[0]
    if (root === 'URL parameters') {
      return matchesSegment(data.value.path[1], targetMatcher)
    }
    if (root === 'Route parameters') {
      return matchesSegment(data.value.path[2], targetMatcher)
    }
  }

  if (data.nodeType === 'action-model') {
    if (data.value.type === 'SetURLParameter') {
      return matchesSegment(data.value.parameter, targetMatcher)
    }
    if (data.value.type === 'SetURLParameters') {
      for (const paramKey in data.value.parameters) {
        if (
          isDefined(data.value.parameters[paramKey]) &&
          matchesSegment(paramKey, targetMatcher)
        ) {
          return true
        }
      }
    }
  }

  return false
}

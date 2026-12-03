import { isDefined } from '@nordcraft/core'
import type { NodeType } from '../../../types'
import {
  matchesSegment,
  type ReferenceToken,
  type SegmentMatcher,
} from '../../../util/parseSearchQuery'
import {
  getMemoizedComponentMemberKeys,
  getMemoizedRecordIds,
  matchesComponentMemberKey,
  matchesProvider,
  parseHierarchicalSegments,
  resolveContextProvider,
} from './referenceSearchUtils'

export function matchComponentReference(
  data: NodeType,
  token: ReferenceToken,
): boolean {
  const { segments, rootScoped } = token
  const pkgMatcher = segments.length >= 2 ? segments[0] : undefined
  const compMatcher = segments.length >= 2 ? segments[1] : segments[0]

  if (data.nodeType === 'component-node') {
    const node = data.value
    if (node?.type !== 'component') {
      return false
    }
    return matchesProvider({
      providerName: node.name,
      packageName: node.package,
      compMatcher,
      pkgMatcher,
      allowUnscopedPackage: !rootScoped,
    })
  }

  if (data.nodeType === 'component-context') {
    const contextKey = String(data.path[3] ?? '')
    return matchesProvider({
      providerName: data.value.componentName ?? contextKey,
      packageName: data.value.package,
      compMatcher,
      pkgMatcher,
      allowUnscopedPackage: !rootScoped,
    })
  }

  return false
}

/**
 * Shared matcher for component formulas (`apply`, `Contexts.*`, context subscriptions)
 * and component workflows (`TriggerWorkflow`, context subscriptions).
 */
export function matchComponentMemberNode(options: {
  data: NodeType
  memberType: 'formulas' | 'workflows'
  compMatcher?: SegmentMatcher
  memberMatcher: SegmentMatcher
  pkgMatcher?: SegmentMatcher
  includeInternal: boolean
}): boolean {
  const {
    data,
    memberType,
    compMatcher,
    memberMatcher,
    pkgMatcher,
    includeInternal,
  } = options

  const checkMember = (
    componentName: string,
    packageName: string | undefined,
    key: string,
  ) =>
    matchesComponentMemberKey({
      data,
      componentName,
      memberType,
      matcher: memberMatcher,
      key,
      packageName,
    })

  if (data.nodeType === 'component-context') {
    const contextKey = String(data.path[3] ?? '')
    const providerName = data.value.componentName ?? contextKey
    const packageName = data.value.package ?? undefined
    if (
      !matchesProvider({
        providerName,
        packageName,
        compMatcher,
        pkgMatcher,
      })
    ) {
      return false
    }
    return data.value[memberType].some((key) =>
      checkMember(providerName, packageName, key),
    )
  }

  if (data.path[0] !== 'components') {
    return false
  }
  const currentCompName = String(data.path[1])

  if (memberType === 'formulas' && data.nodeType === 'formula') {
    const formula = data.value
    if (formula.type === 'apply') {
      return (
        includeInternal &&
        !pkgMatcher &&
        (!compMatcher || matchesSegment(currentCompName, compMatcher)) &&
        checkMember(currentCompName, undefined, formula.name)
      )
    }
    if (
      formula.type === 'path' &&
      formula.path[0] === 'Contexts' &&
      typeof formula.path[1] === 'string' &&
      typeof formula.path[2] === 'string'
    ) {
      const { providerName, packageName } = resolveContextProvider(
        data.files,
        currentCompName,
        formula.path[1],
      )
      return (
        matchesProvider({
          providerName,
          packageName,
          compMatcher,
          pkgMatcher,
        }) && checkMember(providerName, packageName, formula.path[2])
      )
    }
  }

  if (
    memberType === 'workflows' &&
    data.nodeType === 'action-model' &&
    data.value.type === 'TriggerWorkflow'
  ) {
    const action = data.value
    if (!action.contextProvider) {
      return (
        includeInternal &&
        !pkgMatcher &&
        (!compMatcher || matchesSegment(currentCompName, compMatcher)) &&
        checkMember(currentCompName, undefined, action.workflow)
      )
    }
    const { providerName, packageName } = resolveContextProvider(
      data.files,
      currentCompName,
      action.contextProvider,
    )
    return (
      matchesProvider({
        providerName,
        packageName,
        compMatcher,
        pkgMatcher,
      }) && checkMember(providerName, packageName, action.workflow)
    )
  }

  return false
}

export function matchFormulaReference(
  data: NodeType,
  token: ReferenceToken,
): boolean {
  const { segments, rootScoped } = token

  // 1. Explicit project formula: @formula:/<name>
  if (rootScoped && segments.length === 1) {
    if (
      data.nodeType !== 'formula' ||
      data.value.type !== 'function' ||
      Boolean(data.value.package)
    ) {
      return false
    }
    const targetMatcher = segments[0]
    const ids = getMemoizedRecordIds({
      data,
      memoKey: 'ref-pf',
      record: data.files.formulas,
      matcher: targetMatcher,
    })
    return (
      ids.has(data.value.name) ||
      matchesSegment(data.value.name, targetMatcher) ||
      matchesSegment(data.value.display_name, targetMatcher)
    )
  }

  // 2. Unqualified 1-segment: @formula:<name>
  if (segments.length === 1) {
    const targetMatcher = segments[0]
    if (data.nodeType === 'formula' && data.value.type === 'function') {
      const pkg = data.value.package
      const ids = getMemoizedRecordIds({
        data,
        memoKey: pkg ? `ref-pkgf/${pkg}` : 'ref-pf',
        record: pkg
          ? data.files.packages?.[pkg]?.formulas
          : data.files.formulas,
        matcher: targetMatcher,
      })
      return (
        ids.has(data.value.name) ||
        matchesSegment(data.value.name, targetMatcher) ||
        matchesSegment(data.value.display_name, targetMatcher)
      )
    }
    return matchComponentMemberNode({
      data,
      memberType: 'formulas',
      memberMatcher: targetMatcher,
      includeInternal: true,
    })
  }

  // 3. 2 segments: @formula:<CompOrPkg>/<Name>
  if (segments.length === 2) {
    const [firstMatcher, secondMatcher] = segments
    if (data.nodeType === 'formula' && data.value.type === 'function') {
      if (
        !isDefined(data.value.package) ||
        !matchesSegment(data.value.package, firstMatcher)
      ) {
        return false
      }
      const pkgIds = getMemoizedRecordIds({
        data,
        memoKey: `ref-pkgf/${data.value.package}`,
        record: data.files.packages?.[data.value.package]?.formulas,
        matcher: secondMatcher,
      })
      return (
        pkgIds.has(data.value.name) ||
        matchesSegment(data.value.name, secondMatcher)
      )
    }
    return matchComponentMemberNode({
      data,
      memberType: 'formulas',
      compMatcher: firstMatcher,
      memberMatcher: secondMatcher,
      includeInternal: true,
    })
  }

  // 4. 3 segments: @formula:<Pkg>/<Comp>/<Name>
  if (segments.length === 3) {
    const [pkgMatcher, compMatcher, memberMatcher] = segments
    return matchComponentMemberNode({
      data,
      memberType: 'formulas',
      pkgMatcher,
      compMatcher,
      memberMatcher,
      includeInternal: false,
    })
  }

  return false
}

export function matchWorkflowReference(
  data: NodeType,
  token: ReferenceToken,
): boolean {
  if (token.segments.length < 1 || token.segments.length > 3) {
    return false
  }
  const { pkgMatcher, compMatcher, targetMatcher } = parseHierarchicalSegments(
    token.segments,
  )
  return matchComponentMemberNode({
    data,
    memberType: 'workflows',
    pkgMatcher,
    compMatcher,
    memberMatcher: targetMatcher,
    includeInternal: token.segments.length < 3,
  })
}

export function matchWorkflowParamReference(
  data: NodeType,
  token: ReferenceToken,
): boolean {
  const { segments } = token
  if (segments.length < 2) {
    return false
  }
  const compMatcher = segments.length >= 3 ? segments[0] : undefined
  const wfMatcher = segments.length >= 3 ? segments[1] : segments[0]
  const paramMatcher = segments[segments.length - 1]

  // 1. Inside workflow definition: Parameters.<paramName>
  if (data.nodeType === 'formula') {
    if (
      data.value.type !== 'path' ||
      data.value.path[0] !== 'Parameters' ||
      data.path[0] !== 'components' ||
      data.path[2] !== 'workflows' ||
      typeof data.path[3] !== 'string' ||
      !matchesSegment(data.value.path[1], paramMatcher)
    ) {
      return false
    }
    const compName = String(data.path[1])
    if (compMatcher && !matchesSegment(compName, compMatcher)) {
      return false
    }
    const { keys } = getMemoizedComponentMemberKeys({
      data,
      componentName: compName,
      memberType: 'workflows',
      matcher: wfMatcher,
    })
    return keys.has(data.path[3])
  }

  // 2. At TriggerWorkflow call sites passing the parameter
  if (
    data.nodeType === 'action-model' &&
    data.value.type === 'TriggerWorkflow' &&
    data.value.parameters
  ) {
    const hasMatchingParam = Object.entries(data.value.parameters).some(
      ([paramKey, paramVal]) =>
        isDefined(paramVal) && matchesSegment(paramKey, paramMatcher),
    )
    if (!hasMatchingParam) {
      return false
    }
    return matchComponentMemberNode({
      data,
      memberType: 'workflows',
      compMatcher,
      memberMatcher: wfMatcher,
      includeInternal: true,
    })
  }

  return false
}

export function matchContextReference(
  data: NodeType,
  token: ReferenceToken,
): boolean {
  const { segments } = token

  // 1 segment: @context:<Comp>
  if (segments.length === 1) {
    const providerMatcher = segments[0]
    if (data.nodeType === 'component-context') {
      const contextKey = String(data.path[3] ?? '')
      return matchesSegment(
        data.value.componentName ?? contextKey,
        providerMatcher,
      )
    }
    if (data.path[0] !== 'components') {
      return false
    }
    let contextKey: string | undefined
    if (
      data.nodeType === 'formula' &&
      data.value.type === 'path' &&
      data.value.path[0] === 'Contexts' &&
      typeof data.value.path[1] === 'string'
    ) {
      contextKey = data.value.path[1]
    } else if (
      data.nodeType === 'action-model' &&
      data.value.type === 'TriggerWorkflow' &&
      typeof data.value.contextProvider === 'string'
    ) {
      contextKey = data.value.contextProvider
    }
    if (!isDefined(contextKey)) {
      return false
    }
    const { providerName } = resolveContextProvider(
      data.files,
      String(data.path[1]),
      contextKey,
    )
    return matchesSegment(providerName, providerMatcher)
  }

  // 2 or 3 segments: @context:<Comp>/<Member> or @context:<Pkg>/<Comp>/<Member>
  if (segments.length === 2 || segments.length === 3) {
    const { pkgMatcher, compMatcher, targetMatcher } =
      parseHierarchicalSegments(segments)
    return (
      matchComponentMemberNode({
        data,
        memberType: 'formulas',
        pkgMatcher,
        compMatcher,
        memberMatcher: targetMatcher,
        includeInternal: false,
      }) ||
      matchComponentMemberNode({
        data,
        memberType: 'workflows',
        pkgMatcher,
        compMatcher,
        memberMatcher: targetMatcher,
        includeInternal: false,
      })
    )
  }

  return false
}

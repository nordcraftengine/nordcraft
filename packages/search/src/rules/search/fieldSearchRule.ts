import { isDefined } from '@nordcraft/core'
import type { NodeType, SearchRule } from '../../types'
import {
  parseSearchQuery,
  type FreetextToken,
  type SearchQueryToken,
} from '../../util/parseSearchQuery'
import { matchNodeSelector } from './nodeSelectorSearchRule'
import {
  getNodeTypesForReference,
  matchReferenceToken,
  shouldReferenceTraverseComponentChild,
} from './referenceSearchRule'

const ALL_NODE_TYPES_MAP: Record<NodeType['nodeType'], true> = {
  'action-custom-model-argument': true,
  'action-custom-model-event': true,
  'action-model': true,
  animation: true,
  'api-service': true,
  component: true,
  'component-api': true,
  'component-api-input': true,
  'component-attribute': true,
  'component-context': true,
  'component-event': true,
  'component-formula': true,
  'component-node': true,
  'component-node-attribute': true,
  'component-test-scenario': true,
  'component-variable': true,
  'component-workflow': true,
  'custom-property': true,
  formula: true,
  'project-action': true,
  'project-config': true,
  'project-formula': true,
  'project-instruction': true,
  'project-package': true,
  'project-route': true,
  'project-theme': true,
  'project-theme-property': true,
  'style-declaration': true,
  'style-variable': true,
  'style-variant': true,
}

const ALL_NODE_TYPES = Object.keys(ALL_NODE_TYPES_MAP) as NodeType['nodeType'][]

const INTERNAL_IGNORED_FIELDS: Partial<
  Record<NodeType['nodeType'], ReadonlySet<string>>
> = {
  component: new Set(['version']),
  'component-api': new Set(['version']),
  'component-node': new Set(['type']),
  formula: new Set(['type']),
  'action-model': new Set(['version']),
  'project-action': new Set(['version']),
  'style-declaration': new Set(['element']),
  'style-variable': new Set(['element']),
  'style-variant': new Set(['element']),
  'custom-property': new Set(['element', 'variant']),
  'component-event': new Set(['component']),
  'action-custom-model-argument': new Set(['action']),
  'action-custom-model-event': new Set(['action', 'event']),
}

interface MatchContext {
  before: string
  matched: string
  after: string
}

type MatchResult =
  | {
      hasMatch: true
      context: MatchContext
      field?: string
    }
  | false

function makeMatch(str: string, index: number, length: number): MatchResult {
  return {
    hasMatch: true,
    context: {
      before: str.slice(0, index),
      matched: str.slice(index, index + length),
      after: str.slice(index + length),
    },
  }
}

function fullMatch(matched: string): MatchResult {
  return { hasMatch: true, context: { before: '', matched, after: '' } }
}

function checkStringMatch(
  stringVal: string,
  targetLower: string,
  exact: boolean,
): MatchResult {
  if (targetLower === '') {
    return stringVal === '' ? fullMatch('') : false
  }

  if (exact) {
    if (stringVal.length !== targetLower.length) {
      return false
    }
    return stringVal.toLowerCase() === targetLower
      ? fullMatch(stringVal)
      : false
  }

  if (stringVal.length < targetLower.length) {
    return false
  }

  const index = stringVal.toLowerCase().indexOf(targetLower)
  return index !== -1 ? makeMatch(stringVal, index, targetLower.length) : false
}

function matchRegex(
  value: unknown,
  matcher: RegExp,
  key?: string,
): MatchResult {
  if (value === null || value === undefined || typeof value === 'object') {
    return false
  }

  const str = String(value)
  const m = str.match(matcher)
  if (!m) {
    if (key) {
      const combined = `${key}: ${str}`
      const mCombined = combined.match(matcher)
      if (mCombined) {
        return makeMatch(combined, mCombined.index ?? 0, mCombined[0].length)
      }
    }
    return false
  }

  return makeMatch(str, m.index ?? 0, m[0].length)
}

function matchString(
  valToCheck: unknown,
  targetLower: string,
  exact: boolean,
): MatchResult {
  if (typeof valToCheck === 'string') {
    return checkStringMatch(valToCheck, targetLower, exact)
  }

  if (typeof valToCheck === 'boolean' || typeof valToCheck === 'number') {
    return checkStringMatch(String(valToCheck), targetLower, exact)
  }

  if (!Array.isArray(valToCheck)) {
    return false
  }

  let allPrimitives = true
  for (let i = 0; i < valToCheck.length; i++) {
    const v: unknown = valToCheck[i]
    if (typeof v === 'object' && v !== null && !Array.isArray(v)) {
      allPrimitives = false
      const recordVal = v as Record<string, unknown>
      if (recordVal.type === 'value' || recordVal.type === 'formula') {
        const inner = matchString(recordVal.value, targetLower, exact)
        if (inner) {
          return inner
        }
      }
      continue
    }
    if (typeof v !== 'string' && typeof v !== 'number') {
      allPrimitives = false
    }
    const m = matchString(v, targetLower, exact)
    if (m) {
      return m
    }
  }

  if (targetLower.includes(',') && allPrimitives && valToCheck.length > 0) {
    for (const sep of [',', ', ']) {
      const res = checkStringMatch(valToCheck.join(sep), targetLower, exact)
      if (res) {
        return res
      }
    }
  }

  return false
}

function evaluateFreetextOnValue(
  val: unknown,
  token: FreetextToken,
  key?: string,
): MatchResult {
  if (token.value instanceof RegExp) {
    return matchRegex(val, token.value, key)
  }
  return matchString(val, token.value.toLowerCase(), token.exact)
}

function matchMetadataComments(
  metadata: unknown,
  token: FreetextToken,
): MatchResult {
  if (typeof metadata !== 'object' || metadata === null) {
    return false
  }
  const comments = (metadata as Record<string, unknown>).comments
  if (typeof comments !== 'object' || comments === null) {
    return false
  }
  const commentsRecord = comments as Record<string, unknown>
  for (const commentKey in commentsRecord) {
    const entry = commentsRecord[commentKey]
    if (typeof entry === 'object' && entry !== null) {
      const text = (entry as Record<string, unknown>).text
      if (typeof text === 'string') {
        const m = evaluateFreetextOnValue(text, token, 'comments')
        if (m) {
          return { ...m, field: 'comments' }
        }
      }
    }
  }
  return false
}

function matchFreetextOnNode(options: {
  data: NodeType
  token: FreetextToken
  skippedFields?: Record<string, string[]>
  allowChildTextMatch: boolean
}): MatchResult {
  const { data, token, skippedFields, allowChildTextMatch } = options
  const { value, nodeType } = data
  if (typeof value !== 'object' || value === null) {
    return false
  }

  let target = value as Record<string, unknown>
  if (
    nodeType === 'component-test-scenario' &&
    'scenarioKey' in data &&
    'component' in data
  ) {
    target = {
      name: data.scenarioKey,
      scenarioKey: data.scenarioKey,
      component: data.component.name,
      ...target,
    }
  } else if (data.nodeType === 'project-instruction') {
    // Instructions are keyed by name and have no name field of their own
    target = { name: data.instructionName, ...target }
  }

  // Unwrap synthetic wrapper NodeTypes so their actual user-facing fields are searched
  if (nodeType === 'component-event') {
    const nameMatch = evaluateFreetextOnValue(
      data.value.event.name,
      token,
      'name',
    )
    if (nameMatch) {
      return { ...nameMatch, field: 'name' }
    }
    return matchMetadataComments(data.value.event['@nordcraft/metadata'], token)
  }

  if (nodeType === 'project-theme-property') {
    const keyMatch = evaluateFreetextOnValue(data.value.key, token, 'key')
    if (keyMatch) {
      return { ...keyMatch, field: 'key' }
    }
    const propDef = data.value.value
    const initMatch = evaluateFreetextOnValue(
      propDef.initialValue,
      token,
      'initialValue',
    )
    if (initMatch) {
      return { ...initMatch, field: 'initialValue' }
    }
    const descMatch = evaluateFreetextOnValue(
      propDef.description,
      token,
      'description',
    )
    if (descMatch) {
      return { ...descMatch, field: 'description' }
    }
    return false
  }

  const skippedForType = skippedFields?.[nodeType]
  const internalIgnored = INTERNAL_IGNORED_FIELDS[nodeType]

  for (const k in target) {
    if (skippedForType?.includes(k) || internalIgnored?.has(k)) {
      continue
    }
    if (k === '@nordcraft/metadata') {
      const commentMatch = matchMetadataComments(target[k], token)
      if (commentMatch) {
        return commentMatch
      }
      continue
    }
    const v = target[k]
    if (
      nodeType === 'component' &&
      k === 'meta' &&
      typeof v === 'object' &&
      v !== null &&
      !Array.isArray(v) &&
      'description' in v
    ) {
      const descMatch = evaluateFreetextOnValue(
        (v as Record<string, unknown>).description,
        token,
        'meta.description',
      )
      if (descMatch) {
        return {
          ...descMatch,
          field: descMatch.field ?? 'meta.description',
        }
      }
    }
    if (
      nodeType === 'component-test-scenario' &&
      typeof v === 'object' &&
      v !== null &&
      !Array.isArray(v)
    ) {
      for (const subKey in v) {
        const subVal = (v as Record<string, unknown>)[subKey]
        const subMatch = evaluateFreetextOnValue(subVal, token, subKey)
        if (subMatch) {
          return {
            ...subMatch,
            field: subMatch.field ?? `${k}.${subKey}`,
          }
        }
      }
      continue
    }
    if (v === null && nodeType === 'formula' && k === 'value') {
      const m = evaluateFreetextOnValue('null', token, k)
      if (m) {
        return { ...m, field: k }
      }
      continue
    }
    if (
      v === null ||
      v === undefined ||
      (typeof v === 'object' && !Array.isArray(v))
    ) {
      continue
    }
    const fieldMatch = evaluateFreetextOnValue(v, token, k)
    if (fieldMatch) {
      return {
        ...fieldMatch,
        field: fieldMatch.field ?? k,
      }
    }
  }

  // If paired with a node selector (e.g. `<button> "Submit"`), also inspect immediate child text nodes
  if (
    allowChildTextMatch &&
    data.nodeType === 'component-node' &&
    isDefined(data.value) &&
    (data.value.type === 'element' || data.value.type === 'component') &&
    data.path[0] === 'components'
  ) {
    const compName = String(data.path[1])
    const compNodes = data.files.components[compName]?.nodes
    for (const childId of data.value.children ?? []) {
      const childNode = compNodes?.[childId]
      if (childNode?.type === 'text' && childNode.value.type === 'value') {
        const textMatch = evaluateFreetextOnValue(
          childNode.value.value,
          token,
          'children',
        )
        if (textMatch) {
          return {
            ...textMatch,
            field: 'children',
          }
        }
      }
    }
  }

  return false
}

function computeTargetNodeTypes(
  tokens: SearchQueryToken[],
): NodeType['nodeType'][] {
  let candidateSet: Set<NodeType['nodeType']> | null = null

  for (const token of tokens) {
    let tokenTypes: NodeType['nodeType'][] | null = null
    switch (token.kind) {
      case 'selector':
        tokenTypes = ['component-node']
        break
      case 'reference':
        tokenTypes = getNodeTypesForReference(token)
        break
      case 'freetext':
        tokenTypes = null
        break
    }

    if (tokenTypes !== null) {
      if (candidateSet === null) {
        candidateSet = new Set(tokenTypes)
      } else {
        const nextSet = new Set<NodeType['nodeType']>()
        for (const t of tokenTypes) {
          if (candidateSet.has(t)) {
            nextSet.add(t)
          }
        }
        candidateSet = nextSet
      }
    }
  }

  return candidateSet ? Array.from(candidateSet) : ALL_NODE_TYPES
}

export function createFieldSearchRule({
  query,
  skippedFields,
}: {
  query: string
  withDetails?: boolean
  skippedFields?: Record<string, string[]>
}): SearchRule {
  const parsedTokens = parseSearchQuery(query)
  const reportedPaths = new Set<string>()
  const hasSelectorToken = parsedTokens.some((t) => t.kind === 'selector')
  const targetNodeTypes =
    parsedTokens.length > 0 ? computeTargetNodeTypes(parsedTokens) : []

  return {
    nodeTypes: targetNodeTypes,
    shouldTraverseChildType: (parent, childNodeType) => {
      if (parent.nodeType !== 'component') {
        return true
      }
      for (const token of parsedTokens) {
        if (token.kind === 'reference') {
          if (
            !shouldReferenceTraverseComponentChild(parent, childNodeType, token)
          ) {
            return false
          }
        }
      }
      return true
    },
    visit: (report, data) => {
      const { path, value, nodeType } = data
      if (
        typeof value !== 'object' ||
        value === null ||
        parsedTokens.length === 0
      ) {
        return
      }

      let matchContext: MatchContext | null = null
      let matchedFieldName: string | null = null

      for (const token of parsedTokens) {
        switch (token.kind) {
          case 'selector': {
            if (!matchNodeSelector(data, token)) {
              return
            }
            break
          }
          case 'reference': {
            if (!matchReferenceToken(data, token)) {
              return
            }
            break
          }
          case 'freetext': {
            const freetextRes = matchFreetextOnNode({
              data,
              token,
              skippedFields,
              allowChildTextMatch: hasSelectorToken,
            })
            if (!freetextRes) {
              return
            }
            matchContext = freetextRes.context
            matchedFieldName = freetextRes.field ?? matchedFieldName
            break
          }
        }
      }

      const pk = path.join('.')
      if (!reportedPaths.has(pk)) {
        reportedPaths.add(pk)
        report({
          path,
          details: {
            context: matchContext,
            field: matchedFieldName,
            nodeType,
          },
        })
      }
    },
  }
}

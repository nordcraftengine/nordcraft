import type { NodeType } from '../../types'
import {
  matchesSegment,
  type ReferenceToken,
} from '../../util/parseSearchQuery'
import {
  matchComponentReference,
  matchContextReference,
  matchFormulaReference,
  matchWorkflowParamReference,
  matchWorkflowReference,
} from './references/componentReferenceMatchers'
import {
  matchActionReference,
  matchApiReference,
  matchApiServiceReference,
  matchAttributeReference,
  matchEventReference,
  matchUrlParamReference,
  matchVariableReference,
} from './references/memberReferenceMatchers'
import { componentHasMatchingContext } from './references/referenceSearchUtils'
import {
  matchCssReference,
  matchPackageReference,
  matchSlotReference,
} from './references/styleAndSlotReferenceMatchers'

export function getNodeTypesForReference(
  token: ReferenceToken,
): NodeType['nodeType'][] {
  switch (token.targetKind) {
    case 'component':
      return ['component-node', 'component-context']
    case 'formula':
      return ['formula', 'component-context']
    case 'workflow':
      return ['action-model', 'component-context']
    case 'context':
      return ['component-context', 'formula', 'action-model']
    case 'action':
      return ['action-model']
    case 'variable':
      return ['formula', 'action-model']
    case 'attribute':
      return ['formula', 'component-node-attribute']
    case 'event':
      return ['action-model', 'component-node']
    case 'api':
      return ['formula', 'action-model']
    case 'api-service':
      return ['component-api']
    case 'url-param':
      return ['formula', 'action-model']
    case 'workflow-param':
      return ['formula', 'action-model']
    case 'slot':
      return ['component-node']
    case 'css':
      return ['style-declaration', 'custom-property', 'project-theme-property']
    case 'package':
      return ['component-node', 'component-context', 'formula', 'action-model']
  }
}

export function matchReferenceToken(
  data: NodeType,
  token: ReferenceToken,
): boolean {
  switch (token.targetKind) {
    case 'component':
      return matchComponentReference(data, token)
    case 'formula':
      return matchFormulaReference(data, token)
    case 'workflow':
      return matchWorkflowReference(data, token)
    case 'context':
      return matchContextReference(data, token)
    case 'action':
      return matchActionReference(data, token)
    case 'variable':
      return matchVariableReference(data, token)
    case 'attribute':
      return matchAttributeReference(data, token)
    case 'event':
      return matchEventReference(data, token)
    case 'api':
      return matchApiReference(data, token)
    case 'api-service':
      return matchApiServiceReference(data, token)
    case 'url-param':
      return matchUrlParamReference(data, token)
    case 'workflow-param':
      return matchWorkflowParamReference(data, token)
    case 'slot':
      return matchSlotReference(data, token)
    case 'css':
      return matchCssReference(data, token)
    case 'package':
      return matchPackageReference(data, token)
  }
}

export function shouldReferenceTraverseComponentChild(
  parent: NodeType,
  childNodeType: NodeType['nodeType'],
  token: ReferenceToken,
): boolean {
  if (parent.nodeType !== 'component') {
    return true
  }
  const compName = String(parent.path[1] ?? '')
  const comp = parent.value
  const { segments } = token

  switch (token.targetKind) {
    case 'variable':
    case 'api':
    case 'url-param':
      return segments.length >= 2 ? matchesSegment(compName, segments[0]) : true

    case 'attribute':
      if (childNodeType === 'formula' && segments.length >= 2) {
        return segments.length === 2 && matchesSegment(compName, segments[0])
      }
      return true

    case 'event':
      if (childNodeType === 'action-model' && segments.length >= 2) {
        return segments.length === 2 && matchesSegment(compName, segments[0])
      }
      return true

    case 'formula':
      if (childNodeType === 'formula') {
        if (segments.length === 2) {
          const matchesAnyPackage = Object.keys(
            parent.files.packages ?? {},
          ).some((p) => matchesSegment(p, segments[0]))
          if (!matchesAnyPackage) {
            return (
              matchesSegment(compName, segments[0]) ||
              componentHasMatchingContext(comp, segments[0])
            )
          }
        }
        if (segments.length === 3) {
          return componentHasMatchingContext(comp, segments[1], segments[0])
        }
      }
      return true

    case 'workflow':
      if (childNodeType === 'action-model') {
        if (segments.length === 2) {
          return (
            matchesSegment(compName, segments[0]) ||
            componentHasMatchingContext(comp, segments[0])
          )
        }
        if (segments.length === 3) {
          return componentHasMatchingContext(comp, segments[1], segments[0])
        }
      }
      return true

    case 'context':
      if (childNodeType === 'formula' || childNodeType === 'action-model') {
        if (segments.length === 1 || segments.length === 2) {
          return componentHasMatchingContext(comp, segments[0])
        }
        if (segments.length === 3) {
          return componentHasMatchingContext(comp, segments[1], segments[0])
        }
      }
      return true

    case 'workflow-param':
      if (segments.length >= 3) {
        if (childNodeType === 'formula') {
          return matchesSegment(compName, segments[0])
        }
        if (childNodeType === 'action-model') {
          return (
            matchesSegment(compName, segments[0]) ||
            componentHasMatchingContext(comp, segments[0])
          )
        }
      }
      return true

    default:
      return true
  }
}

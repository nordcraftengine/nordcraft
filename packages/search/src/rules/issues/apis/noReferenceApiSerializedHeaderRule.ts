import { isDefined, isLegacyApi, type ToddleComponent } from '@nordcraft/core'
import type { ComponentAPINode, IssueRule, MemoFn } from '../../../types'
import { getFormulasInComponent } from '../../../util/componentTraversal'

interface ApiHeaderReferenceState {
  allHeaders: boolean
  headers: Set<string>
}

const getApiHeaderReferences = <Handler>(
  memo: MemoFn,
  component: ToddleComponent<Handler>,
) =>
  memo(`apiHeaderReferences/${component.name}`, () => {
    const references = new Map<string, ApiHeaderReferenceState>()

    const getOrCreate = (apiName: string) => {
      let entry = references.get(apiName)
      if (!entry) {
        entry = { allHeaders: false, headers: new Set<string>() }
        references.set(apiName, entry)
      }
      return entry
    }

    for (const { formula, path } of getFormulasInComponent(memo, component)) {
      if (formula.type !== 'path') {
        continue
      }

      if (formula.path[0] === 'Apis' && typeof formula.path[1] === 'string') {
        const refApiName = formula.path[1]
        // Skip references inside the API's own isError or redirectRules formulas,
        // which always receive unfiltered response headers during SSR.
        if (
          path[0] === 'apis' &&
          typeof path[1] === 'string' &&
          (path[2] === 'isError' || path[2] === 'redirectRules')
        ) {
          const ownerApi = component.apis[path[1]]
          if (ownerApi?.name === refApiName) {
            continue
          }
        }

        if (
          formula.path.length === 2 ||
          (formula.path.length === 3 && formula.path[2] === 'response') ||
          (formula.path.length === 4 &&
            formula.path[2] === 'response' &&
            formula.path[3] === 'headers')
        ) {
          getOrCreate(refApiName).allHeaders = true
        } else if (
          formula.path.length >= 5 &&
          formula.path[2] === 'response' &&
          formula.path[3] === 'headers' &&
          typeof formula.path[4] === 'string'
        ) {
          getOrCreate(refApiName).headers.add(formula.path[4].toLowerCase())
        }
      } else if (formula.path[0] === 'Event') {
        const [
          apis,
          apiKey,
          client,
          eventName,
          _actions,
          _actionIndex,
          ...remainingPath
        ] = path
        if (
          typeof apis === 'string' &&
          apis.toLocaleLowerCase() === 'apis' &&
          typeof apiKey === 'string' &&
          client === 'client' &&
          typeof eventName === 'string' &&
          ['onCompleted', 'onFailed', 'onMessage'].includes(eventName) &&
          !remainingPath.includes('actions')
        ) {
          const ownerApiName = component.apis[apiKey]?.name ?? apiKey
          if (
            formula.path.length === 1 ||
            (formula.path.length === 2 && formula.path[1] === 'headers')
          ) {
            getOrCreate(ownerApiName).allHeaders = true
          } else if (
            formula.path.length >= 3 &&
            formula.path[1] === 'headers' &&
            typeof formula.path[2] === 'string'
          ) {
            getOrCreate(ownerApiName).headers.add(formula.path[2].toLowerCase())
          }
        }
      }
    }

    return references
  })

export const noReferenceApiSerializedHeaderRule: IssueRule<
  { api: string; headers?: string[] },
  ComponentAPINode
> = {
  code: 'no-reference api serialized header',
  level: 'warning',
  category: 'No References',
  nodeTypes: 'component-api',
  visit: (report, args) => {
    const { value, memo, component, path } = args
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    if (!component || isLegacyApi(value)) {
      return
    }

    // Only applies to APIs that are evaluated during SSR (ssr.enabled + autoFetch)
    if (
      value.server?.ssr?.enabled?.formula === undefined ||
      (value.server.ssr.enabled.formula.type === 'value' &&
        value.server.ssr.enabled.formula.value === false) ||
      !isDefined(value.autoFetch) ||
      (value.autoFetch.type === 'value' && value.autoFetch.value === false)
    ) {
      return
    }

    const serializedHeaders = value.server.ssr.serializedHeaders
    if (Array.isArray(serializedHeaders) && serializedHeaders.length === 0) {
      return
    }

    const headerRefs = getApiHeaderReferences(memo, component).get(value.name)
    if (headerRefs?.allHeaders) {
      return
    }

    const referencedHeaders = headerRefs?.headers ?? new Set<string>()

    if (Array.isArray(serializedHeaders)) {
      const unusedHeaders = serializedHeaders.filter(
        (header) => !referencedHeaders.has(header.toLowerCase()),
      )
      if (unusedHeaders.length === 0) {
        return
      }
      const formattedHeaders = unusedHeaders.map((h) => `**${h}**`).join(', ')
      report({
        path,
        info: {
          title: 'Unused serialized API headers',
          description: `The API **${value.name}** serializes response headers (${formattedHeaders}) during SSR that are never referenced. Consider removing them to reduce serialized page state.`,
        },
        details: { api: value.name, headers: unusedHeaders },
        fixes: ['remove-unused-api-serialized-headers'],
      })
      return
    }

    // Legacy API without serializedHeaders set: all response headers are serialized
    if (referencedHeaders.size === 0) {
      report({
        path,
        info: {
          title: 'Unused serialized API headers',
          description: `The API **${value.name}** serializes all response headers during SSR, but no response headers are referenced. Consider omitting unreferenced headers to reduce serialized page state.`,
        },
        details: { api: value.name },
        fixes: ['remove-unused-api-serialized-headers'],
      })
      return
    }

    const formattedRefs = Array.from(referencedHeaders)
      .map((h) => `**${h}**`)
      .join(', ')
    const verb = referencedHeaders.size === 1 ? 'is' : 'are'
    report({
      path,
      info: {
        title: 'Unused serialized API headers',
        description: `The API **${value.name}** serializes all response headers during SSR, but only ${formattedRefs} ${verb} referenced. Consider restricting serialized headers to only referenced headers.`,
      },
      details: { api: value.name },
      fixes: ['remove-unused-api-serialized-headers'],
    })
  },
  fixes: {
    'remove-unused-api-serialized-headers': ({ data }) => {
      if (isLegacyApi(data.value)) {
        return
      }
      const headerRefs = getApiHeaderReferences(data.memo, data.component).get(
        data.value.name,
      )
      const referencedHeaders = headerRefs?.headers ?? new Set<string>()
      const existing = data.value.server?.ssr?.serializedHeaders
      const nextSerializedHeaders = Array.isArray(existing)
        ? existing.filter((header) =>
            referencedHeaders.has(header.toLowerCase()),
          )
        : Array.from(referencedHeaders)

      return {
        path: [...data.path, 'server', 'ssr', 'serializedHeaders'],
        value: nextSerializedHeaders,
      }
    },
  },
}

export type NoReferenceApiSerializedHeaderRuleFix =
  'remove-unused-api-serialized-headers'

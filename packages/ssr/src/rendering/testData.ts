import type {
  ActionModel,
  Component,
  ComponentAPI,
  ComponentAttribute,
  ComponentFormula,
  ComponentVariable,
  ComponentWorkflow,
  CustomActionArgument,
  CustomActionModel,
  CustomProperty,
  CustomPropertyName,
  EventActionModel,
  EventModel,
  FunctionArgument,
  MetaEntry,
  NodeModel,
  Nullable,
  PageRoute,
  SetURLParameterAction,
  SlotNodeModel,
  StyleVariant,
  SwitchActionModel,
  TextNodeModel,
  VariableActionModel,
  WorkflowActionModel,
  WorkflowCallbackActionModel,
} from '@nordcraft/core'
import {
  filterObject,
  isDefined,
  isFormula,
  isLegacyApi,
  mapObject,
  mapValues,
  omitKeys,
  type ApplyOperation,
  type Formula,
} from '@nordcraft/core'

export const removeTestData = (component: Component): Component => {
  const { meta: _meta, ...componentWithoutMeta } = component

  return removeOptionalPropertiesIfEmpty<Component>(
    {
      ...componentWithoutMeta,
      attributes: mapObject(
        filterObject<Nullable<ComponentAttribute>, ComponentAttribute>(
          component.attributes ?? {},
          ([_, value]) => isDefined(value),
        ),
        ([key, value]) => [key, omitKeys(value, ['testValue'])],
      ),
      ...(component.events
        ? {
            events: component.events
              .filter(isDefined)
              .map((event) => omitKeys(event, ['dummyEvent'])),
          }
        : undefined),
      nodes: processNodes(component.nodes),
      ...(component.route
        ? {
            route: removeRouteTestData(component.route),
          }
        : {}),
      ...(component.formulas
        ? {
            formulas: mapObject(
              filterObject<Nullable<ComponentFormula>, ComponentFormula>(
                component.formulas,
                ([_, value]) => isDefined(value),
              ),
              ([key, value]) => [
                key,
                {
                  ...value,
                  arguments: (value.arguments ?? []).map((a) =>
                    omitKeys(a, ['testValue']),
                  ),
                  formula: removeFormulaTestData(value.formula),
                },
              ],
            ),
          }
        : {}),
      ...(component.variables
        ? {
            variables: mapObject(
              filterObject<Nullable<ComponentVariable>, ComponentVariable>(
                component.variables,
                ([_, variable]) => isDefined(variable),
              ),
              // On legacy variables, the name was persisted as part of the variable itself, but it's redundant information and should be removed
              ([key, variable]) => [
                key,
                {
                  ...omitKeys(variable, ['name']),
                  initialValue: removeFormulaTestData(variable.initialValue),
                },
              ],
            ),
          }
        : {}),
      ...(component.workflows
        ? {
            workflows: mapObject(
              filterObject<Nullable<ComponentWorkflow>, ComponentWorkflow>(
                component.workflows,
                ([_, value]) => isDefined(value),
              ),
              ([key, value]) => [
                key,
                {
                  ...omitKeys(value, ['testValue']),
                  // We should find all actions (also nested actions and non-workflow actions) and remove
                  // the description from them. This is a start though
                  actions: value.actions.map(removeActionTestData),
                  parameters: (value.parameters ?? []).map((p) =>
                    omitKeys(p, ['testValue']),
                  ),
                  callbacks: value.callbacks?.map((c) =>
                    omitKeys(c, ['testValue']),
                  ),
                },
              ],
            ),
          }
        : {}),
      apis: mapObject(
        filterObject<Nullable<ComponentAPI>, ComponentAPI>(
          component.apis ?? {},
          ([_, api]) => isDefined(api),
        ),
        ([key, api]) => [key, removeApiTestData(api)],
      ),
      ...(component.onLoad
        ? {
            onLoad: removeEventTestData(component.onLoad),
          }
        : undefined),
      ...(component.onAttributeChange
        ? {
            onAttributeChange: removeEventTestData(component.onAttributeChange),
          }
        : undefined),
      ...(component.customElement
        ? {
            customElement: {
              ...component.customElement,
              ...(component.customElement.enabled
                ? {
                    enabled: removeFormulaTestData(
                      component.customElement.enabled,
                    ),
                  }
                : undefined),
            },
          }
        : undefined),
    },
    [
      'version',
      'page',
      'route',
      'attributes',
      'variables',
      'formulas',
      'contexts',
      'workflows',
      'apis',
      'nodes',
      'events',
      'onLoad',
      'onAttributeChange',
      'exported',
      'customElement',
      'meta',
    ],
  )
}

const removeFormulaWrapperTestData = <T extends { formula: Formula }>(
  wrapper: T,
): T => ({
  ...wrapper,
  formula: removeFormulaTestData(wrapper.formula),
})

const removeEventTestData = (event: EventModel): EventModel => ({
  ...event,
  actions: event.actions?.map(removeActionTestData),
})

const removeRouteTestData = (route: PageRoute): PageRoute => ({
  ...route,
  path: route.path.map((p) => omitKeys(p, ['testValue'])),
  query: mapObject(route.query, ([key, value]) => [
    key,
    omitKeys(value, ['testValue']),
  ]),
  ...(route.response
    ? {
        response: {
          ...route.response,
          ...(route.response.status
            ? { status: removeFormulaTestData(route.response.status) }
            : undefined),
          ...(route.response.headers
            ? {
                headers: mapValues(route.response.headers, (header) =>
                  isDefined(header) && isFormula(header)
                    ? removeFormulaTestData(header)
                    : header,
                ),
              }
            : undefined),
        },
      }
    : undefined),
  ...(route.info
    ? {
        info: {
          ...route.info,
          ...(route.info.language
            ? {
                language: removeFormulaWrapperTestData(route.info.language),
              }
            : undefined),
          ...(route.info.theme
            ? {
                theme: removeFormulaWrapperTestData(route.info.theme),
              }
            : undefined),
          ...(route.info.title
            ? {
                title: removeFormulaWrapperTestData(route.info.title),
              }
            : undefined),
          ...(route.info.description
            ? {
                description: removeFormulaWrapperTestData(
                  route.info.description,
                ),
              }
            : undefined),
          ...(route.info.icon
            ? {
                icon: removeFormulaWrapperTestData(route.info.icon),
              }
            : undefined),
          ...(route.info.charset
            ? {
                charset: removeFormulaWrapperTestData(route.info.charset),
              }
            : undefined),
          ...(route.info.meta
            ? {
                meta: mapValues(route.info.meta, removeMetaEntryTestData),
              }
            : undefined),
        },
      }
    : undefined),
})

const removeMetaEntryTestData = (entry: MetaEntry): MetaEntry => ({
  ...entry,
  ...(entry.content
    ? { content: removeFormulaTestData(entry.content) }
    : undefined),
  ...(entry.enabled
    ? { enabled: removeFormulaTestData(entry.enabled) }
    : undefined),
  ...(entry.attrs
    ? {
        attrs: mapValues(entry.attrs, (attr) =>
          isDefined(attr) ? removeFormulaTestData(attr) : attr,
        ),
      }
    : undefined),
})

const removeApiTestData = (api: ComponentAPI): ComponentAPI => {
  if (isLegacyApi(api)) {
    return {
      ...api,
      ...(api.autoFetch
        ? { autoFetch: removeFormulaTestData(api.autoFetch) }
        : undefined),
      ...(api.url ? { url: removeFormulaTestData(api.url) } : undefined),
      ...(api.body ? { body: removeFormulaTestData(api.body) } : undefined),
      ...(api.path
        ? { path: api.path.map(removeFormulaWrapperTestData) }
        : undefined),
      ...(api.queryParams
        ? {
            queryParams: mapValues(
              api.queryParams,
              removeFormulaWrapperTestData,
            ),
          }
        : undefined),
      ...(api.headers
        ? {
            headers: isFormula(api.headers)
              ? removeFormulaTestData(api.headers)
              : mapValues(api.headers, removeFormulaTestData),
          }
        : undefined),
      ...(api.onCompleted
        ? { onCompleted: removeEventTestData(api.onCompleted) }
        : undefined),
      ...(api.onFailed
        ? { onFailed: removeEventTestData(api.onFailed) }
        : undefined),
    }
  }

  return {
    // service and servicePath are only necessary in the editor. All information about an API
    // request is available on the api object itself
    ...omitKeys(api, ['service', 'servicePath']),
    ...(api.url ? { url: removeFormulaTestData(api.url) } : undefined),
    ...(api.autoFetch
      ? { autoFetch: removeFormulaTestData(api.autoFetch) }
      : undefined),
    ...(api.body ? { body: removeFormulaTestData(api.body) } : undefined),
    ...(api.hash
      ? { hash: removeFormulaWrapperTestData(api.hash) }
      : undefined),
    ...(api.path
      ? { path: mapValues(api.path, removeFormulaWrapperTestData) }
      : undefined),
    ...(api.queryParams
      ? {
          queryParams: mapValues(api.queryParams, (param) => ({
            ...param,
            formula: removeFormulaTestData(param.formula),
            ...(param.enabled
              ? { enabled: removeFormulaTestData(param.enabled) }
              : undefined),
          })),
        }
      : undefined),
    ...(api.headers
      ? {
          headers: mapValues(api.headers, (header) => ({
            ...header,
            formula: removeFormulaTestData(header.formula),
            ...(header.enabled
              ? { enabled: removeFormulaTestData(header.enabled) }
              : undefined),
          })),
        }
      : undefined),
    inputs: mapValues(api.inputs, (input) => ({
      ...input,
      ...(input.formula
        ? { formula: removeFormulaTestData(input.formula) }
        : undefined),
    })),
    ...(api.server
      ? {
          server: {
            ...api.server,
            ...(api.server.proxy
              ? {
                  proxy: {
                    ...api.server.proxy,
                    enabled: removeFormulaWrapperTestData(
                      api.server.proxy.enabled,
                    ),
                    ...(api.server.proxy.useTemplatesInBody
                      ? {
                          useTemplatesInBody: removeFormulaWrapperTestData(
                            api.server.proxy.useTemplatesInBody,
                          ),
                        }
                      : undefined),
                  },
                }
              : undefined),
            ...(api.server.ssr
              ? {
                  ssr: {
                    ...api.server.ssr,
                    ...(api.server.ssr.enabled
                      ? {
                          enabled: removeFormulaWrapperTestData(
                            api.server.ssr.enabled,
                          ),
                        }
                      : undefined),
                  },
                }
              : undefined),
          },
        }
      : undefined),
    ...(api.client
      ? {
          client: {
            ...api.client,
            ...(api.client.debounce
              ? {
                  debounce: removeFormulaWrapperTestData(api.client.debounce),
                }
              : undefined),
            ...(api.client.onCompleted
              ? { onCompleted: removeEventTestData(api.client.onCompleted) }
              : undefined),
            ...(api.client.onFailed
              ? { onFailed: removeEventTestData(api.client.onFailed) }
              : undefined),
            ...(api.client.onMessage
              ? { onMessage: removeEventTestData(api.client.onMessage) }
              : undefined),
          },
        }
      : undefined),
    ...(api.redirectRules
      ? {
          redirectRules: mapValues(api.redirectRules, (rule) => ({
            ...rule,
            formula: removeFormulaTestData(rule.formula),
            ...(rule.statusCode
              ? { statusCode: removeFormulaTestData(rule.statusCode) }
              : undefined),
          })),
        }
      : undefined),
    ...(api.isError
      ? { isError: removeFormulaWrapperTestData(api.isError) }
      : undefined),
    ...(api.timeout
      ? { timeout: removeFormulaWrapperTestData(api.timeout) }
      : undefined),
  }
}

const removeCustomPropertiesTestData = (
  customProperties: Record<CustomPropertyName, CustomProperty>,
) => mapValues(customProperties, removeFormulaWrapperTestData)

const removeVariantsTestData = (variants: StyleVariant[]): StyleVariant[] =>
  variants.map((variant) =>
    variant.customProperties
      ? {
          ...variant,
          customProperties: removeCustomPropertiesTestData(
            variant.customProperties,
          ),
        }
      : variant,
  )

const processNodes = (
  nodes: Component['nodes'],
): Record<string, NodeModel> | undefined => {
  if (!isDefined(nodes)) {
    return undefined
  }
  return mapObject(
    filterObject<NodeModel | undefined | null, NodeModel>(nodes, ([_, value]) =>
      isDefined(value),
    ),
    ([key, value]) => {
      switch (value.type) {
        case 'element': {
          const updatedNode: NodeModel = {
            ...value,
            events: mapObject(value.events ?? {}, ([eventKey, eventValue]) => [
              eventKey,
              eventValue ? removeEventTestData(eventValue) : null,
            ]),
            condition: value.condition
              ? removeFormulaTestData(value.condition)
              : undefined,
            repeat: value.repeat
              ? removeFormulaTestData(value.repeat)
              : undefined,
            repeatKey: value.repeatKey
              ? removeFormulaTestData(value.repeatKey)
              : undefined,
            ...(value.attrs
              ? {
                  attrs: mapValues(value.attrs, (attr) =>
                    isDefined(attr) ? removeFormulaTestData(attr) : attr,
                  ),
                }
              : undefined),
            ...(value.classes
              ? {
                  classes: mapValues(value.classes, (c) => ({
                    ...c,
                    ...(c.formula
                      ? { formula: removeFormulaTestData(c.formula) }
                      : undefined),
                  })),
                }
              : undefined),
            ...(value['style-variables']
              ? {
                  'style-variables': value['style-variables'].map(
                    removeFormulaWrapperTestData,
                  ),
                }
              : undefined),
            ...(value.customProperties
              ? {
                  customProperties: removeCustomPropertiesTestData(
                    value.customProperties,
                  ),
                }
              : undefined),
            ...(value.variants
              ? { variants: removeVariantsTestData(value.variants) }
              : undefined),
          }
          return [
            key,
            removeOptionalPropertiesIfEmpty(updatedNode, [
              'animations',
              'attrs',
              'children',
              'condition',
              'classes',
              'customProperties',
              'events',
              'id',
              'repeat',
              'repeatKey',
              'slot',
              'style-variables',
              'style',
              'styleVariables',
              'variants',
            ]) as NodeModel,
          ]
        }
        case 'text': {
          return [
            key,
            removeOptionalPropertiesIfEmpty<TextNodeModel>(
              {
                ...value,
                value: removeFormulaTestData(value.value),
                condition: value.condition
                  ? removeFormulaTestData(value.condition)
                  : undefined,
                repeat: value.repeat
                  ? removeFormulaTestData(value.repeat)
                  : undefined,
                repeatKey: value.repeatKey
                  ? removeFormulaTestData(value.repeatKey)
                  : undefined,
              },
              ['id', 'slot', 'condition', 'repeat', 'repeatKey'],
            ) as NodeModel,
          ]
        }
        case 'component': {
          const updatedNode: NodeModel = {
            ...value,
            events: mapObject(value.events ?? {}, ([eventKey, eventValue]) => [
              eventKey,
              eventValue ? removeEventTestData(eventValue) : null,
            ]),
            condition: value.condition
              ? removeFormulaTestData(value.condition)
              : undefined,
            repeat: value.repeat
              ? removeFormulaTestData(value.repeat)
              : undefined,
            repeatKey: value.repeatKey
              ? removeFormulaTestData(value.repeatKey)
              : undefined,
            ...(value.attrs
              ? { attrs: mapValues(value.attrs, removeFormulaTestData) }
              : undefined),
            ...(value.customProperties
              ? {
                  customProperties: removeCustomPropertiesTestData(
                    value.customProperties,
                  ),
                }
              : undefined),
            ...(value.variants
              ? { variants: removeVariantsTestData(value.variants) }
              : undefined),
          }
          return [
            key,
            removeOptionalPropertiesIfEmpty(updatedNode, [
              'id',
              'slot',
              'path',
              'package',
              'condition',
              'repeat',
              'repeatKey',
              'variants',
              'animations',
              'attrs',
              'children',
              'customProperties',
              'events',
            ]) as NodeModel,
          ]
        }
        case 'slot': {
          return [
            key,
            removeOptionalPropertiesIfEmpty<SlotNodeModel>(
              {
                ...omitKeys(
                  value,
                  // Always remove repeat and repeatKey from slots as they're not supported
                  ['repeat', 'repeatKey'],
                ),
                condition: value.condition
                  ? removeFormulaTestData(value.condition)
                  : undefined,
              },
              ['children', 'condition', 'events', 'name', 'slot'],
            ) as NodeModel,
          ]
        }
      }
    },
  )
}

type OptionalKeys<T extends object> = {
  [K in keyof T]-?: object extends Pick<T, K> ? K : never
}[keyof T]

const removeOptionalPropertiesIfEmpty = <T extends object>(
  obj: T,
  keysToRemove: OptionalKeys<T>[],
): T => {
  const newObj = { ...obj }
  for (const key of keysToRemove) {
    const value = obj[key]
    if (
      value === null ||
      value === undefined ||
      (Array.isArray(value) && value.length === 0) || // Covers empty arrays
      (typeof value === 'object' && Object.keys(value).length === 0) // Covers empty objects
    ) {
      delete newObj[key]
    }
  }
  return newObj
}

const removeActionTestData = (action: ActionModel): ActionModel => {
  if (!isDefined(action)) {
    return action
  }
  switch (action.type) {
    case 'SetVariable':
      return removeOptionalPropertiesIfEmpty<VariableActionModel>(
        {
          ...action,
          ...(action.data
            ? { data: removeFormulaTestData(action.data) }
            : undefined),
        },
        ['arguments'],
      )
    case 'TriggerEvent':
    case 'SetURLParameter':
    case 'TriggerWorkflowCallback':
      return removeOptionalPropertiesIfEmpty<
        EventActionModel | SetURLParameterAction | WorkflowCallbackActionModel
      >(
        {
          ...action,
          ...(action.data
            ? { data: removeFormulaTestData(action.data) }
            : undefined),
        },
        ['arguments'],
      )
    case 'Switch':
      return removeOptionalPropertiesIfEmpty<SwitchActionModel>(
        {
          ...action,
          ...(isDefined(action.data) && isFormula(action.data)
            ? { data: removeFormulaTestData(action.data) }
            : undefined),
          cases: (action.cases ?? []).map((c) => ({
            ...c,
            ...(c.condition
              ? { condition: removeFormulaTestData(c.condition) }
              : undefined),
            actions: c.actions.map(removeActionTestData),
          })),
          default: {
            ...action.default,
            actions: (action.default?.actions ?? []).map(removeActionTestData),
          },
        },
        ['arguments'],
      )
    case 'Fetch':
      return {
        ...omitKeys(action, ['arguments']),
        inputs: action.inputs
          ? mapObject(action.inputs, ([key, value]) => [
              key,
              {
                ...value,
                ...(value.formula
                  ? { formula: removeFormulaTestData(value.formula) }
                  : undefined),
              },
            ])
          : action.inputs,
        onSuccess: {
          ...omitKeys(action.onSuccess ?? {}, ['trigger']),
          actions: (action.onSuccess?.actions ?? []).map(removeActionTestData),
        },
        onError: {
          ...omitKeys(action.onError ?? {}, ['trigger']),
          actions: (action.onError?.actions ?? []).map(removeActionTestData),
        },
        onMessage: action.onMessage
          ? {
              ...omitKeys(action.onMessage, ['trigger']),
              actions: (action.onMessage.actions ?? []).map(
                removeActionTestData,
              ),
            }
          : undefined,
      }
    case 'Custom':
    case undefined:
    case null:
      return removeOptionalPropertiesIfEmpty<CustomActionModel>(
        {
          // Definition metadata should not have been persisted on action references
          ...omitKeys(action, [
            'description',
            'group',
            'label',
            'handler',
            'handlerRaw',
            'exported',
            'key',
            '__recent-file',
            'deprecated',
            'superceededBy',
          ]),
          ...(isDefined(action.data) && isFormula(action.data)
            ? { data: removeFormulaTestData(action.data) }
            : undefined),
          ...(action.arguments
            ? {
                arguments: action.arguments.map((a) =>
                  a ? removeActionArgumentTestData(a) : a,
                ),
              }
            : undefined),
          ...(action.events
            ? {
                events: mapObject(
                  action.events ?? {},
                  ([eventKey, eventValue]) => [
                    eventKey,
                    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
                    eventValue
                      ? {
                          ...omitKeys(eventValue, [
                            'description',
                            'dummyEvent',
                            'trigger',
                          ]),
                          actions: (eventValue.actions ?? []).map(
                            removeActionTestData,
                          ),
                        }
                      : eventValue,
                  ],
                ),
              }
            : undefined),
        },
        ['arguments', 'events', 'package'],
      )
    case 'SetURLParameters':
      return {
        ...omitKeys(action, ['arguments']),
        parameters: mapObject(action.parameters, ([key, value]) => [
          key,
          removeFormulaTestData(value),
        ]),
      }
    case 'TriggerWorkflow':
      return removeOptionalPropertiesIfEmpty<WorkflowActionModel>(
        {
          ...omitKeys(action, ['arguments']),
          ...(action.parameters
            ? {
                parameters: mapObject(action.parameters, ([key, value]) => [
                  key,
                  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
                  value?.formula
                    ? {
                        ...value,
                        formula: removeFormulaTestData(value.formula),
                      }
                    : value,
                ]),
              }
            : undefined),
          ...(action.callbacks
            ? {
                callbacks: mapObject(action.callbacks, ([key, value]) => [
                  key,
                  {
                    ...omitKeys(value ?? {}, ['trigger']),
                    actions:
                      value?.actions?.map((a) =>
                        a ? removeActionTestData(a) : a,
                      ) ?? [],
                  },
                ]),
              }
            : undefined),
        },
        ['callbacks', 'contextProvider', 'parameters'],
      )
    case 'AbortFetch':
      return omitKeys(action, ['arguments'])
  }
}

const removeActionArgumentTestData = (action: CustomActionArgument) => {
  if (!isDefined(action)) {
    return action
  }
  return {
    ...omitKeys(action, ['description', 'type']),
    formula: action.formula
      ? removeFormulaTestData(action.formula)
      : action.formula,
  }
}

const removeFormulaArgumentTestData = (
  arg: FunctionArgument,
): FunctionArgument => {
  if (!isDefined(arg)) {
    return arg
  }
  return {
    ...omitKeys(arg, ['type', 'testValue']),
    formula: removeFormulaTestData(arg.formula),
  }
}

const removeFormulaTestData = (_formula: Formula): Formula => {
  if (!isFormula(_formula)) {
    return _formula
  }
  const formula = omitKeys(_formula, ['label', '@nordcraft/metadata'])
  switch (formula.type) {
    case 'path':
      return formula
    case 'value':
      return formula
    case 'function':
      return removeOptionalPropertiesIfEmpty(
        {
          ...omitKeys(formula, ['display_name', 'variableArguments']),
          ...(formula.arguments
            ? {
                arguments: formula.arguments.map(removeFormulaArgumentTestData),
              }
            : undefined),
        },
        ['arguments', 'package'],
      )
    case 'record':
      return {
        ...formula,
        entries: Array.isArray(formula.entries)
          ? formula.entries.map(removeFormulaArgumentTestData)
          : (formula.entries ?? []),
      }
    case 'array':
    case 'or':
    case 'and':
    case 'object':
      return {
        ...formula,
        arguments: formula.arguments?.map(removeFormulaArgumentTestData) ?? [],
      }
    case 'apply':
      return removeOptionalPropertiesIfEmpty<ApplyOperation>(
        {
          ...formula,
          arguments: (formula.arguments ?? []).map(
            removeFormulaArgumentTestData,
          ),
        },
        ['arguments'],
      )
    case 'switch':
      return {
        ...formula,
        cases: (formula.cases ?? []).map((c) => ({
          ...c,
          condition: removeFormulaTestData(c.condition),
          formula: removeFormulaTestData(c.formula),
        })),
        default: removeFormulaTestData(formula.default),
      }
  }
}

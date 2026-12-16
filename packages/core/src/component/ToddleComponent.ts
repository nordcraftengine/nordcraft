import { isLegacyApi } from '../api/api'
import type { ComponentAPI } from '../api/apiTypes'
import { LegacyToddleApi } from '../api/LegacyToddleApi'
import { ToddleApiV2 } from '../api/ToddleApiV2'
import { BUILTIN_PREFIX } from '../const'
import { isFormula, type Formula } from '../formula/formula'
import type { GlobalFormulas } from '../formula/formulaTypes'
import {
  getFormulasInAction,
  getFormulasInFormula,
} from '../formula/formulaUtils'
import type { Nullable } from '../types'
import { isDefined } from '../utils/util'
import { getActionsInAction } from './actionUtils'
import type {
  ActionModel,
  Component,
  CustomActionModel,
  NodeModel,
} from './component.types'
import { isPageComponent } from './isPageComponent'

export type ComponentItemSection = keyof Pick<
  Component,
  'variables' | 'formulas' | 'workflows' | 'apis' | 'nodes'
>

/**
 * A variable, formula, workflow, API or node of a component, as
 * [section, key]
 */
export type ComponentItem = [ComponentItemSection, string]

const isStdLibName = (name: string) => name.startsWith(BUILTIN_PREFIX)

/**
 * Names of the project formulas (not package or standard library formulas)
 * among the yielded formulas
 */
const projectFormulaNames = (
  formulas: Iterable<{ formula: Formula; packageName?: string }>,
) => {
  const names = new Set<string>()
  for (const { formula, packageName } of formulas) {
    if (
      formula.type === 'function' &&
      !isDefined(formula.package) &&
      !isDefined(packageName) &&
      !isStdLibName(formula.name)
    ) {
      names.add(formula.name)
    }
  }
  return names
}

/**
 * The value of a legacy action argument (e.g. the variable name of a legacy
 * UpdateVariable action), by argument name or index
 */
const legacyArgumentValue = (
  action: CustomActionModel,
  argument: string | number,
) => {
  const arg =
    typeof argument === 'number'
      ? action.arguments?.[argument]
      : action.arguments?.find((a) => a?.name === argument)
  const formula = arg?.formula
  if (
    formula?.type === 'value' &&
    (typeof formula.value === 'string' || typeof formula.value === 'number')
  ) {
    return String(formula.value)
  }
  return undefined
}

export class ToddleComponent<Handler> {
  private component: Component
  private globalFormulas: GlobalFormulas<Handler>
  private getComponent: (
    name: string,
    packageName?: string,
  ) => Component | undefined
  public packageName?: string

  constructor({
    component,
    getComponent,
    packageName,
    globalFormulas,
  }: {
    component: Component
    getComponent: (name: string, packageName?: string) => Component | undefined
    packageName: string | undefined
    globalFormulas: GlobalFormulas<Handler>
  }) {
    this.component = component
    this.getComponent = getComponent
    this.packageName = packageName
    this.globalFormulas = globalFormulas
  }

  /**
   * Names of the project formulas a formula uses, including the ones used
   * inside the project formulas it calls. Package and standard library
   * formulas are left out.
   *
   * Legacy built-in formulas without the `@toddle/` prefix look like project
   * formulas, so look the names up in the project's formulas.
   */
  static projectFormulasInFormula<Handler>({
    formula,
    globalFormulas,
  }: {
    formula: Nullable<Formula>
    globalFormulas: GlobalFormulas<Handler>
  }) {
    return [
      ...projectFormulaNames(getFormulasInFormula({ formula, globalFormulas })),
    ]
  }

  get uniqueSubComponents(): ToddleComponent<Handler>[] {
    const components = new Map<string, ToddleComponent<Handler>>()

    const visitNode = (packageName?: string) => (node: NodeModel) => {
      if (node.type !== 'component') {
        return
      }
      if (components.has(node.name)) {
        return
      }
      const componentPackageName = node.package ?? packageName
      const component = this.getComponent(node.name, componentPackageName)
      if (!component) {
        return
      }
      components.set(
        component.name,
        new ToddleComponent({
          component,
          getComponent: this.getComponent,
          packageName: componentPackageName,
          globalFormulas: this.globalFormulas,
        }),
      )
      Object.values(component.nodes ?? {}).forEach((node) => {
        if (isDefined(node)) {
          const nodePackageName =
            (node.type === 'component' ? node.package : undefined) ??
            componentPackageName ??
            packageName
          visitNode(nodePackageName)(node)
        }
      })
    }
    Object.values(this.nodes ?? {}).forEach((node) => {
      if (isDefined(node)) {
        visitNode()(node)
      }
    })
    return [...components.values()]
  }

  /**
   * The variables, formulas, workflows and APIs of this component that the
   * given items use, directly or through each other, plus the attributes,
   * events and context formulas and workflows they use. The given items
   * themselves are left out, and so is anything this component doesn't have.
   *
   * A node item covers that node only (its condition, repeat, attributes,
   * classes, custom properties and event actions), not its children, so pass
   * every node of a copied tree.
   *
   * Attributes are returned by key, events by name and context formulas and
   * workflows by provider key.
   */
  itemDependencies(items: ComponentItem[]) {
    type DependencySection = Exclude<ComponentItemSection, 'nodes'>
    const found: Record<DependencySection, Set<string>> = {
      variables: new Set<string>(),
      formulas: new Set<string>(),
      workflows: new Set<string>(),
      apis: new Set<string>(),
    }
    const attributeNames = new Set<string>()
    const eventNames = new Set<string>()
    const contexts = new Map<
      string,
      { formulas: Set<string>; workflows: Set<string> }
    >()
    const useContext = (provider: string) => {
      let context = contexts.get(provider)
      if (!context) {
        context = { formulas: new Set(), workflows: new Set() }
        contexts.set(provider, context)
      }
      return context
    }

    const itemId = ([section, key]: ComponentItem) => `${section}/${key}`
    const seen = new Set<string>()
    const queue: ComponentItem[] = []
    for (const item of items) {
      const id = itemId(item)
      if (!seen.has(id)) {
        seen.add(id)
        if (this.hasItem(item)) {
          queue.push(item)
        }
      }
    }
    const add = (item: [DependencySection, string]) => {
      if (seen.has(itemId(item)) || !this.hasItem(item)) {
        return
      }
      seen.add(itemId(item))
      found[item[0]].add(item[1])
      queue.push(item)
    }

    for (let item = queue.shift(); isDefined(item); item = queue.shift()) {
      const itemComponent = this.itemComponent(item)
      for (const { formula } of itemComponent.formulasInComponent()) {
        if (formula.type === 'path') {
          const [root, name, member] = formula.path
          if (!isDefined(name)) {
            continue
          }
          if (root === 'Variables') {
            add(['variables', String(name)])
          } else if (root === 'Apis') {
            add(['apis', String(name)])
          } else if (root === 'Attributes') {
            attributeNames.add(String(name))
          } else if (root === 'Contexts' && isDefined(member)) {
            useContext(String(name)).formulas.add(String(member))
          }
        } else if (formula.type === 'apply') {
          add(['formulas', formula.name])
        }
      }
      for (const [, action] of itemComponent.actionModelsInComponent()) {
        switch (action.type) {
          case 'SetVariable':
            add(['variables', action.variable])
            break
          case 'TriggerWorkflow':
            if (
              isDefined(action.contextProvider) &&
              action.contextProvider !== ''
            ) {
              useContext(action.contextProvider).workflows.add(action.workflow)
            } else {
              add(['workflows', action.workflow])
            }
            break
          case 'Fetch':
          case 'AbortFetch':
            add(['apis', action.api])
            break
          case 'TriggerEvent':
            eventNames.add(action.event)
            break
          case 'Custom':
          case undefined:
          case null:
            // Legacy actions
            if (!isDefined(action.version) && !isDefined(action.package)) {
              if (
                action.name === 'UpdateVariable' ||
                action.name === 'Update Variable'
              ) {
                const variable = legacyArgumentValue(action, 0)
                if (isDefined(variable)) {
                  add(['variables', variable])
                }
              } else if (action.name === 'TriggerEvent') {
                const event = legacyArgumentValue(action, 'name')
                if (isDefined(event)) {
                  eventNames.add(event)
                }
              }
            }
            break
          case 'Switch':
          case 'SetURLParameter':
          case 'SetURLParameters':
          case 'TriggerWorkflowCallback':
            break
        }
      }
    }

    return {
      variables: [...found.variables],
      formulas: [...found.formulas],
      workflows: [...found.workflows],
      apis: [...found.apis],
      attributes: Object.entries(this.attributes ?? {})
        .filter(
          ([key, attribute]) =>
            isDefined(attribute) &&
            (attributeNames.has(attribute.name) || attributeNames.has(key)),
        )
        .map(([key]) => key),
      events: [
        ...new Set(
          (this.events ?? [])
            .filter(isDefined)
            .map((event) => event.name)
            .filter((name) => eventNames.has(name)),
        ),
      ],
      contexts: Object.fromEntries(
        [...contexts].flatMap(([provider, used]) => {
          const subscribed = this.contexts?.[provider]
          if (!isDefined(subscribed)) {
            return []
          }
          const subscribedFormulas = new Set(subscribed.formulas)
          const subscribedWorkflows = new Set(subscribed.workflows)
          const formulas = [...used.formulas].filter((f) =>
            subscribedFormulas.has(f),
          )
          const workflows = [...used.workflows].filter((w) =>
            subscribedWorkflows.has(w),
          )
          if (formulas.length === 0 && workflows.length === 0) {
            return []
          }
          return [[provider, { formulas, workflows }]] as const
        }),
      ),
    }
  }

  /**
   * The project files this component uses directly: project formulas
   * (including the ones used inside other project formulas), custom actions,
   * components used as nodes, services its APIs are connected to and the
   * context providers it subscribes to, by name. Package and standard library
   * items are left out, and a package component uses no project files.
   *
   * Legacy custom actions and legacy built-in formulas without the `@toddle/`
   * prefix look like project actions and formulas, so look the names up in
   * the project's actions and formulas.
   */
  projectDependencies() {
    const formulas = new Set<string>()
    const actions = new Set<string>()
    const components = new Set<string>()
    const services = new Set<string>()
    const contextProviders = new Set<string>()

    if (!isDefined(this.packageName)) {
      for (const name of projectFormulaNames(this.formulasInComponent())) {
        formulas.add(name)
      }
      for (const [, action] of this.actionModelsInComponent()) {
        switch (action.type) {
          case 'Custom':
          case undefined:
          case null:
            if (!isDefined(action.package) && !isStdLibName(action.name)) {
              actions.add(action.name)
            }
            break
          case 'SetVariable':
          case 'TriggerEvent':
          case 'Switch':
          case 'Fetch':
          case 'AbortFetch':
          case 'SetURLParameter':
          case 'SetURLParameters':
          case 'TriggerWorkflow':
          case 'TriggerWorkflowCallback':
            break
        }
      }
      for (const node of Object.values(this.nodes ?? {})) {
        if (node?.type === 'component' && !isDefined(node.package)) {
          components.add(node.name)
        }
      }
      for (const api of Object.values(this.component.apis ?? {})) {
        if (
          isDefined(api) &&
          !isLegacyApi(api) &&
          isDefined(api.service) &&
          api.service !== ''
        ) {
          services.add(api.service)
        }
      }
      for (const [provider, context] of Object.entries(this.contexts ?? {})) {
        if (!isDefined(context.package)) {
          contextProviders.add(context.componentName ?? provider)
        }
      }
    }

    return {
      formulas: [...formulas],
      actions: [...actions],
      components: [...components],
      services: [...services],
      contextProviders: [...contextProviders],
    }
  }

  /**
   * Traverse all formulas in the component.
   * @returns An iterable that yields the path and formula.
   */
  *formulasInComponent(): Generator<{
    path: (string | number)[]
    formula: Formula
    packageName?: string
  }> {
    const globalFormulas = this.globalFormulas
    const packageName = this.packageName
    function* visitNode(
      node: NodeModel,
      path: (string | number)[] = [],
    ): Generator<{
      path: (string | number)[]
      formula: Formula
      packageName?: string
    }> {
      switch (node.type) {
        case 'text':
          yield* getFormulasInFormula({
            formula: node.condition,
            globalFormulas,
            path: [...path, 'condition'],
            packageName,
          })
          yield* getFormulasInFormula({
            formula: node.repeat,
            globalFormulas,
            path: [...path, 'repeat'],
            packageName,
          })
          yield* getFormulasInFormula({
            formula: node.repeatKey,
            globalFormulas,
            path: [...path, 'repeatKey'],
            packageName,
          })
          yield* getFormulasInFormula({
            formula: node.value,
            globalFormulas,
            path: [...path, 'value'],
            packageName,
          })
          break
        case 'slot':
          yield* getFormulasInFormula({
            formula: node.condition,
            globalFormulas,
            path: [...path, 'condition'],
            packageName,
          })
          break
        case 'component':
          yield* getFormulasInFormula({
            formula: node.condition,
            globalFormulas,
            path: [...path, 'condition'],
            packageName,
          })
          yield* getFormulasInFormula({
            formula: node.repeat,
            globalFormulas,
            path: [...path, 'repeat'],
            packageName,
          })
          yield* getFormulasInFormula({
            formula: node.repeatKey,
            globalFormulas,
            path: [...path, 'repeatKey'],
            packageName,
          })
          for (const [attrKey, attr] of Object.entries(node.attrs ?? {})) {
            yield* getFormulasInFormula({
              formula: attr,
              globalFormulas,
              path: [...path, 'attrs', attrKey],
              packageName,
            })
          }
          for (const [eventKey, event] of Object.entries(node.events ?? {})) {
            for (const [actionKey, action] of Object.entries(
              event?.actions ?? {},
            )) {
              yield* getFormulasInAction({
                action,
                globalFormulas,
                path: [...path, 'events', eventKey, 'actions', actionKey],
                packageName,
              })
            }
          }
          for (const [customPropertyKey, customProperty] of Object.entries(
            node.customProperties ?? {},
          )) {
            yield* getFormulasInFormula({
              formula: customProperty.formula,
              globalFormulas,
              path: [...path, 'customProperties', customPropertyKey, 'formula'],
              packageName,
            })
          }
          for (const [variantKey, variant] of Object.entries(
            node.variants ?? {},
          )) {
            for (const [customPropertyKey, customProperty] of Object.entries(
              variant.customProperties ?? {},
            )) {
              yield* getFormulasInFormula({
                formula: customProperty.formula,
                globalFormulas,
                path: [
                  ...path,
                  'variants',
                  variantKey,
                  'customProperties',
                  customPropertyKey,
                  'formula',
                ],
                packageName,
              })
            }
          }
          break
        case 'element':
          yield* getFormulasInFormula({
            formula: node.condition,
            globalFormulas,
            path: [...path, 'condition'],
            packageName,
          })
          yield* getFormulasInFormula({
            formula: node.repeat,
            globalFormulas,
            path: [...path, 'repeat'],
            packageName,
          })
          yield* getFormulasInFormula({
            formula: node.repeatKey,
            globalFormulas,
            path: [...path, 'repeatKey'],
            packageName,
          })
          for (const [attrKey, attr] of Object.entries(node.attrs ?? {})) {
            yield* getFormulasInFormula({
              formula: attr,
              globalFormulas,
              path: [...path, 'attrs', attrKey],
              packageName,
            })
          }
          for (const [eventKey, event] of Object.entries(node.events ?? {})) {
            for (const [actionKey, a] of Object.entries(event?.actions ?? {})) {
              yield* getFormulasInAction({
                action: a,
                globalFormulas,
                path: [...path, 'events', eventKey, 'actions', actionKey],
                packageName,
              })
            }
          }
          for (const [classKey, c] of Object.entries(node.classes ?? {})) {
            yield* getFormulasInFormula({
              formula: c.formula,
              globalFormulas,
              path: [...path, 'classes', classKey, 'formula'],
              packageName,
            })
          }

          for (const [styleVariableKey, styleVariable] of Object.entries(
            node['style-variables'] ?? {},
          )) {
            yield* getFormulasInFormula({
              formula: styleVariable.formula,
              globalFormulas,
              path: [...path, 'style-variables', styleVariableKey, 'formula'],
              packageName,
            })
          }

          for (const [customPropertyKey, customProperty] of Object.entries(
            node.customProperties ?? {},
          )) {
            yield* getFormulasInFormula({
              formula: customProperty.formula,
              globalFormulas,
              path: [...path, 'customProperties', customPropertyKey, 'formula'],
              packageName,
            })
          }

          for (const [variantKey, variant] of Object.entries(
            node.variants ?? {},
          )) {
            for (const [customPropertyKey, customProperty] of Object.entries(
              variant.customProperties ?? {},
            )) {
              yield* getFormulasInFormula({
                formula: customProperty.formula,
                globalFormulas,
                path: [
                  ...path,
                  'variants',
                  variantKey,
                  'customProperties',
                  customPropertyKey,
                  'formula',
                ],
                packageName,
              })
            }
          }
          break
      }
    }

    yield* getFormulasInFormula({
      formula: this.route?.info?.language?.formula,
      globalFormulas,
      path: ['route', 'info', 'language', 'formula'],
      packageName,
    })
    yield* getFormulasInFormula({
      formula: this.route?.info?.title?.formula,
      globalFormulas,
      path: ['route', 'info', 'title', 'formula'],
      packageName,
    })
    yield* getFormulasInFormula({
      formula: this.route?.info?.description?.formula,
      globalFormulas,
      path: ['route', 'info', 'description', 'formula'],
      packageName,
    })
    yield* getFormulasInFormula({
      formula: this.route?.info?.icon?.formula,
      globalFormulas,
      path: ['route', 'info', 'icon', 'formula'],
      packageName,
    })
    yield* getFormulasInFormula({
      formula: this.route?.info?.charset?.formula,
      globalFormulas,
      path: ['route', 'info', 'charset', 'formula'],
      packageName,
    })
    yield* getFormulasInFormula({
      formula: this.route?.info?.theme?.formula,
      globalFormulas,
      path: ['route', 'info', 'theme', 'formula'],
      packageName,
    })
    for (const [metaKey, meta] of Object.entries(
      this.route?.info?.meta ?? {},
    )) {
      yield* getFormulasInFormula({
        formula: meta.content,
        globalFormulas,
        path: ['route', 'info', 'meta', metaKey, 'content'],
        packageName,
      })
      for (const [attrKey, a] of Object.entries(meta.attrs ?? {})) {
        yield* getFormulasInFormula({
          formula: a,
          globalFormulas,
          path: ['route', 'info', 'meta', metaKey, 'attrs', attrKey],
          packageName,
        })
      }
      yield* getFormulasInFormula({
        formula: meta.enabled,
        globalFormulas,
        path: ['route', 'info', 'meta', metaKey, 'enabled'],
        packageName,
      })
    }
    if (this.route?.response) {
      yield* getFormulasInFormula({
        formula: this.route.response.status,
        globalFormulas,
        path: ['route', 'response', 'status'],
        packageName,
      })
      for (const [headerKey, header] of Object.entries(
        this.route.response.headers ?? {},
      )) {
        if (isDefined(header) && isFormula(header)) {
          yield* getFormulasInFormula({
            formula: header,
            globalFormulas,
            path: ['route', 'response', 'headers', headerKey],
            packageName,
          })
        }
      }
    }
    for (const [formulaKey, formula] of Object.entries(this.formulas ?? {})) {
      if (isDefined(formula)) {
        yield* getFormulasInFormula({
          formula: formula.formula,
          globalFormulas,
          path: ['formulas', formulaKey, 'formula'],
          packageName,
        })
      }
    }
    for (const [variableKey, variable] of Object.entries(
      this.variables ?? {},
    )) {
      if (isDefined(variable)) {
        yield* getFormulasInFormula({
          formula: variable.initialValue,
          globalFormulas,
          path: ['variables', variableKey, 'initialValue'],
          packageName,
        })
      }
    }
    for (const [workflowKey, workflow] of Object.entries(
      this.workflows ?? {},
    )) {
      for (const [actionKey, action] of workflow?.actions.entries() ?? []) {
        yield* getFormulasInAction({
          action,
          globalFormulas,
          path: ['workflows', workflowKey, 'actions', actionKey],
          packageName,
        })
      }
    }
    for (const [, api] of Object.entries(this.apis)) {
      yield* api.formulasInApi()
    }
    for (const [actionKey, action] of Object.entries(
      this.component.onLoad?.actions ?? {},
    )) {
      yield* getFormulasInAction({
        action,
        globalFormulas,
        path: ['onLoad', 'actions', actionKey],
        packageName,
      })
    }
    for (const [actionKey, action] of Object.entries(
      this.component.onAttributeChange?.actions ?? {},
    )) {
      yield* getFormulasInAction({
        action,
        globalFormulas,
        path: ['onAttributeChange', 'actions', actionKey],
        packageName,
      })
    }
    for (const [nodeKey, node] of Object.entries(this.nodes ?? {})) {
      if (isDefined(node)) {
        yield* visitNode(node, ['nodes', nodeKey])
      }
    }
  }

  /**
   * Traverse all actions in the component.
   * @returns An iterable that yields the path and action.
   */
  *actionModelsInComponent(): Generator<[(string | number)[], ActionModel]> {
    function* visitNode(
      node: NodeModel,
      path: (string | number)[] = [],
    ): Generator<[(string | number)[], ActionModel]> {
      switch (node.type) {
        case 'text':
        case 'slot':
          break
        case 'component':
        case 'element':
          for (const [eventKey, event] of Object.entries(node.events ?? {})) {
            for (const [actionKey, a] of Object.entries(event?.actions ?? {})) {
              yield* getActionsInAction(a, [
                ...path,
                'events',
                eventKey,
                'actions',
                actionKey,
              ])
            }
          }
          break
      }
    }

    for (const [workflowKey, workflow] of Object.entries(
      this.workflows ?? {},
    )) {
      for (const [key, a] of Object.entries(workflow?.actions ?? {})) {
        yield* getActionsInAction(a, ['workflows', workflowKey, 'actions', key])
      }
    }
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    for (const [apiKey, api] of Object.entries(this.apis ?? {})) {
      if (!isLegacyApi(api)) {
        yield* api.actionModelsInApi()
        continue
      }

      // Legacy API
      for (const [actionKey, a] of Object.entries(
        api.onCompleted?.actions ?? {},
      )) {
        yield* getActionsInAction(a, [
          'apis',
          apiKey,
          'onCompleted',
          'actions',
          actionKey,
        ])
      }
      for (const [actionKey, a] of Object.entries(
        api.onFailed?.actions ?? {},
      )) {
        yield* getActionsInAction(a, [
          'apis',
          apiKey,
          'onFailed',
          'actions',
          actionKey,
        ])
      }
    }
    for (const [actionKey, action] of Object.entries(
      this.component.onLoad?.actions ?? {},
    )) {
      yield* getActionsInAction(action, ['onLoad', 'actions', actionKey])
    }
    for (const [actionKey, action] of Object.entries(
      this.component.onAttributeChange?.actions ?? {},
    )) {
      yield* getActionsInAction(action, [
        'onAttributeChange',
        'actions',
        actionKey,
      ])
    }
    for (const [nodeKey, node] of Object.entries(this.nodes ?? {})) {
      if (isDefined(node)) {
        yield* visitNode(node, ['nodes', nodeKey])
      }
    }
  }

  private hasItem([section, key]: ComponentItem) {
    return isDefined(this.component[section]?.[key])
  }

  /**
   * A component with only the given item of this component and no global
   * formulas, so the walkers visit just that item and not the bodies of the
   * global formulas it calls
   */
  private itemComponent([section, key]: ComponentItem) {
    const component: Component = { name: this.component.name, nodes: {} }
    switch (section) {
      case 'variables':
        component.variables = { [key]: this.component.variables?.[key] }
        break
      case 'formulas':
        component.formulas = { [key]: this.component.formulas?.[key] }
        break
      case 'workflows':
        component.workflows = { [key]: this.component.workflows?.[key] }
        break
      case 'apis':
        component.apis = { [key]: this.component.apis?.[key] }
        break
      case 'nodes':
        component.nodes = { [key]: this.component.nodes?.[key] }
        break
    }
    return new ToddleComponent<Handler>({
      component,
      getComponent: this.getComponent,
      packageName: this.packageName,
      globalFormulas: {},
    })
  }

  get formulas() {
    return this.component.formulas
  }

  get name() {
    return this.component.name
  }

  get route() {
    return this.component.route
  }

  get attributes() {
    return this.component.attributes
  }

  get variables() {
    return this.component.variables
  }

  get workflows() {
    return this.component.workflows
  }

  get apis() {
    return Object.fromEntries(
      Object.entries(this.component.apis ?? {})
        .filter((entry): entry is [string, ComponentAPI] => isDefined(entry[1]))
        .map(([key, api]) => [
          key,
          isLegacyApi(api)
            ? new LegacyToddleApi(api, key, this.globalFormulas)
            : new ToddleApiV2(api, key, this.globalFormulas),
        ]),
    )
  }

  get nodes() {
    return this.component.nodes
  }

  get events() {
    return this.component.events
  }

  get onLoad() {
    return this.component.onLoad
  }

  get onAttributeChange() {
    return this.component.onAttributeChange
  }

  get isPage() {
    return isPageComponent(this.component)
  }

  get contexts() {
    return this.component.contexts
  }

  get exported() {
    return this.component.exported
  }

  get customElement() {
    return this.component.customElement
  }

  get meta() {
    return this.component.meta
  }
}

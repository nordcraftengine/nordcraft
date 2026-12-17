import type {
  Component,
  ComponentFormula,
  ComponentNodeModel,
  ComponentVariable,
  ElementNodeModel,
  Nullable,
} from '@nordcraft/core'
import {
  filterObject,
  getClassName,
  getStaticStyleAndVariants,
  isDefined,
} from '@nordcraft/core'

// Component definitions and nodes are immutable snapshots of a project while a
// page is being rendered. The helpers below memoize derived data on those
// objects so repeated component instances do not redo the same work.
// A node cache may be utilized when multiple instances of a component is used
// or when nodes are used inside a repeat loop.

/**
 * `includedComponents` is created per render. Cache the name lookup per array
 * instance so component nodes can do an O(1) lookup instead of `some()`.
 */
const INCLUDED_COMPONENT_NAMES = new WeakMap<
  ReadonlyArray<Component>,
  ReadonlySet<string>
>()

export const getIncludedComponentNames = (
  components: ReadonlyArray<Component>,
) => {
  let names = INCLUDED_COMPONENT_NAMES.get(components)
  if (!names) {
    names = new Set(components.map((component) => component.name))
    INCLUDED_COMPONENT_NAMES.set(components, names)
  }
  return names
}

const STATIC_CLASS_NAMES = new WeakMap<object, string>()

/**
 * Static styles (including static style-variables) never change across node instances,
 * so caching avoids re-hashing the merged style and variants on every node render.
 */
export const getStaticClassName = (
  node: ElementNodeModel | ComponentNodeModel,
) => {
  const cached = STATIC_CLASS_NAMES.get(node)
  if (cached !== undefined) {
    return cached
  }
  const [style, variants] = getStaticStyleAndVariants(node)
  const className = style || variants ? getClassName([style, variants]) : ''
  STATIC_CLASS_NAMES.set(node, className)
  return className
}

const COMPONENT_VARIABLES = new WeakMap<
  Component,
  Record<string, ComponentVariable>
>()

/**
 * Variables without an initial value are skipped on every component instance.
 * Filter them once per component definition instead.
 */
export const getComponentVariables = (component: Component) => {
  let variables = COMPONENT_VARIABLES.get(component)
  if (!variables) {
    variables = filterObject<Nullable<ComponentVariable>, ComponentVariable>(
      component.variables ?? {},
      ([_, variable]) => isDefined(variable),
    )
    COMPONENT_VARIABLES.set(component, variables)
  }
  return variables
}

const COMPONENT_CONTEXT_FORMULAS = new WeakMap<
  Component,
  Array<[string, ComponentFormula]>
>()

/**
 * Most components do not expose any formulas in their context, but the entries
 * are collected and filtered for every rendered instance. Cache the filtered
 * list per component definition.
 */
export const getExposedContextFormulas = (component: Component) => {
  let formulas = COMPONENT_CONTEXT_FORMULAS.get(component)
  if (!formulas) {
    formulas = Object.entries(component.formulas ?? {}).filter(
      ([, formula]) => formula?.exposeInContext,
    ) as Array<[string, ComponentFormula]>
    COMPONENT_CONTEXT_FORMULAS.set(component, formulas)
  }
  return formulas
}

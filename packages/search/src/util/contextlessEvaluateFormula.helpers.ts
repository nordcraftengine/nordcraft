import {
  applyFormula,
  BUILTIN_PREFIX,
  isDefined,
  isToddleFormula,
  type ApplyOperation,
  type Component,
  type CustomFormulaHandler,
  type FormulaContext,
  type FormulaLookup,
  type FunctionOperation,
  type GlobalFormulas,
  type Nullable,
} from '@nordcraft/core'

/**
 * Context required to statically analyze and (when handlers are available) evaluate a formula.
 *
 * - `component`: The enclosing component used to resolve `apply` formulas.
 * - `formulas` / `packages`: Project and installed-package formula definitions.
 * - `package`: Active package scope when evaluating a formula defined inside a package.
 * - `toddle`: Optional runtime lookups for built-in and custom formulas.
 */
export interface EvaluationContext extends GlobalFormulas {
  component: Component | undefined
  package?: Nullable<string>
  toddle?: {
    getFormula?: FormulaLookup
    getCustomFormula?: CustomFormulaHandler
  }
}

/**
 * Internal recursive traversal state passed down during static analysis.
 *
 * - `inFunctionScope`: True while analyzing a callback or formula body where direct `Args` paths are statically bound by the caller.
 * - `visitedFormulas`: Keys of formulas already on the call stack, used to break cycles.
 * - `package`: Active package scope inherited by unqualified calls inside a package formula.
 */
export interface EvaluationState {
  inFunctionScope?: boolean
  visitedFormulas?: Set<string>
  package?: Nullable<string>
}

/**
 * Formula depends on dynamic runtime state (variables, attributes, impure built-ins, code formulas, etc.).
 */
export type DynamicEvaluation = {
  isStatic: false
  isEvaluated: false
  result: undefined
}

/**
 * Formula has no dynamic dependencies, but its concrete value could not be computed
 * (for example, a pure std-lib formula with no registered handler, or unbound `Args` inside a callback).
 */
export type StaticUnevaluatedEvaluation = {
  isStatic: true
  isEvaluated: false
  result: undefined
}

/**
 * Formula is static and its concrete value was computed
 * (including legitimate `null` or `undefined` results).
 */
export type StaticEvaluatedEvaluation = {
  isStatic: true
  isEvaluated: true
  result: unknown
}

/**
 * Outcome of statically evaluating a formula without runtime data.
 *
 * - `isStatic`: Whether the formula has no dynamic dependencies.
 * - `isEvaluated`: Whether `result` holds the computed runtime value (always `false` when `!isStatic`).
 * - `result`: The evaluated value when `isStatic && isEvaluated`, otherwise `undefined`.
 */
export type ContextlessEvaluation =
  DynamicEvaluation | StaticUnevaluatedEvaluation | StaticEvaluatedEvaluation

export const DYNAMIC: DynamicEvaluation = {
  isStatic: false,
  isEvaluated: false,
  result: undefined,
}

export const STATIC_UNKNOWN: StaticUnevaluatedEvaluation = {
  isStatic: true,
  isEvaluated: false,
  result: undefined,
}

export const staticResult = (result: unknown): StaticEvaluatedEvaluation => ({
  isStatic: true,
  isEvaluated: true,
  result,
})

export const stripBuiltinPrefix = (name: string) =>
  name.startsWith(BUILTIN_PREFIX) ? name.slice(BUILTIN_PREFIX.length) : name

const getGlobalFormulaLookup = (): FormulaLookup | undefined => {
  const globalObj: typeof globalThis & {
    toddle?: { getFormula?: FormulaLookup }
  } = globalThis
  return typeof globalObj.toddle?.getFormula === 'function'
    ? globalObj.toddle.getFormula
    : undefined
}

export const lookupBuiltinFormula = (
  lookup: FormulaLookup | undefined,
  name: string,
) => {
  if (!lookup) {
    return undefined
  }
  const normalized = stripBuiltinPrefix(name)
  return (
    lookup(name) ??
    lookup(`${BUILTIN_PREFIX}${normalized}`) ??
    lookup(normalized)
  )
}

export const lookupCustomFormula = (
  name: string,
  packageName: Nullable<string>,
  ctx: EvaluationContext,
) => {
  const formula = isDefined(packageName)
    ? ctx.packages?.[packageName]?.formulas?.[name]
    : ctx.formulas?.[name]
  return formula ?? ctx.toddle?.getCustomFormula?.(name, packageName)
}

export const tryApplyFormula = (
  formula: FunctionOperation | ApplyOperation,
  ctx: EvaluationContext,
  state?: EvaluationState,
): StaticEvaluatedEvaluation | StaticUnevaluatedEvaluation => {
  // Inside a callback or formula body, Args are not yet bound to concrete values.
  if (state?.inFunctionScope) {
    return STATIC_UNKNOWN
  }

  let hasMissingFormula = false
  const globalLookup = getGlobalFormulaLookup()

  const getCustomFormula: CustomFormulaHandler = (name, packageName) => {
    const found = lookupCustomFormula(name, packageName, ctx)
    return found && isToddleFormula(found) ? found : undefined
  }

  const getFormula: FormulaLookup = (name) => {
    const handler =
      lookupBuiltinFormula(ctx.toddle?.getFormula, name) ??
      lookupBuiltinFormula(globalLookup, name)
    if (!handler) {
      hasMissingFormula = true
    }
    return handler
  }

  const formulaContext: FormulaContext = {
    component: ctx.component,
    package: state?.package ?? ctx.package ?? null,
    toddle: {
      getFormula,
      getCustomFormula,
      errors: [],
    },
    env: undefined,
  }

  try {
    const result = applyFormula(formula, formulaContext, undefined)
    if (!hasMissingFormula) {
      return staticResult(result)
    }
  } catch {
    // Evaluation failed; report static without a concrete result.
  }

  return STATIC_UNKNOWN
}

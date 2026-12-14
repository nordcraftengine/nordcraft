import {
  applyFormula,
  BUILTIN_PREFIX,
  isDefined,
  isToddleFormula,
  toBoolean,
  type ApplyOperation,
  type Component,
  type CustomFormulaHandler,
  type Formula,
  type FormulaContext,
  type FormulaLookup,
  type FunctionArgument,
  type FunctionOperation,
  type GlobalFormulas,
  type Nullable,
} from '@nordcraft/core'
import type { Base } from '../types'
import { PURE_LIB_FORMULAS } from './pureLibFormulas'

export interface EvaluationContext extends GlobalFormulas {
  component: Component | undefined
  package?: Nullable<string>
  toddle?: {
    getFormula?: FormulaLookup
    getCustomFormula?: CustomFormulaHandler
  }
}

interface InternalContext extends EvaluationContext {
  inFunctionScope?: boolean
  visitedFormulas?: Set<string>
}

export type ContextlessEvaluation =
  | { isStatic: false; hasResult: false; result: undefined }
  | { isStatic: true; hasResult: false; result: undefined }
  | { isStatic: true; hasResult: true; result: unknown }

const DYNAMIC: ContextlessEvaluation = {
  isStatic: false,
  hasResult: false,
  result: undefined,
}

const STATIC_UNKNOWN: ContextlessEvaluation = {
  isStatic: true,
  hasResult: false,
  result: undefined,
}

const staticResult = (result: unknown): ContextlessEvaluation => ({
  isStatic: true,
  hasResult: true,
  result,
})

const stripBuiltinPrefix = (name: string) =>
  name.startsWith(BUILTIN_PREFIX) ? name.slice(BUILTIN_PREFIX.length) : name

const getGlobalFormulaLookup = (): FormulaLookup | undefined => {
  const globalObj: typeof globalThis & {
    toddle?: { getFormula?: FormulaLookup }
  } = globalThis
  return typeof globalObj.toddle?.getFormula === 'function'
    ? globalObj.toddle.getFormula
    : undefined
}

const lookupBuiltinFormula = (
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

const lookupCustomFormula = (
  name: string,
  packageName: Nullable<string>,
  ctx: EvaluationContext,
) => {
  const formula = isDefined(packageName)
    ? ctx.packages?.[packageName]?.formulas?.[name]
    : ctx.formulas?.[name]
  return formula ?? ctx.toddle?.getCustomFormula?.(name, packageName)
}

const tryApplyFormula = (
  formula: FunctionOperation | ApplyOperation,
  ctx: InternalContext,
): ContextlessEvaluation => {
  // Inside a callback or formula body, Args are not yet bound to concrete values.
  if (ctx.inFunctionScope) {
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
    package: ctx.package ?? null,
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

const areArgumentsStatic = (
  args: Nullable<FunctionArgument[]>,
  ctx: InternalContext,
) =>
  (args ?? []).every(
    (arg) =>
      evaluate(
        arg.formula,
        arg.isFunction ? { ...ctx, inFunctionScope: true } : ctx,
      ).isStatic,
  )

const evaluateKeyedEntries = (
  entries: Nullable<FunctionArgument[]>,
  ctx: InternalContext,
): ContextlessEvaluation => {
  const evaluated = (entries ?? []).map((entry) => ({
    name: entry.name,
    eval: evaluate(entry.formula, ctx),
  }))

  if (!evaluated.every((entry) => entry.eval.isStatic)) {
    return DYNAMIC
  }
  if (!evaluated.every((entry) => entry.eval.hasResult)) {
    return STATIC_UNKNOWN
  }

  const result: Record<string, unknown> = {}
  for (const entry of evaluated) {
    if (typeof entry.name === 'string') {
      result[entry.name] = entry.eval.result
    }
  }
  return staticResult(result)
}

const evaluateCallableFormula = ({
  formula,
  body,
  formulaKey,
  bodyPackage,
  ctx,
}: {
  formula: FunctionOperation | ApplyOperation
  body: Formula
  formulaKey: string
  bodyPackage: Nullable<string>
  ctx: InternalContext
}): ContextlessEvaluation => {
  if (!areArgumentsStatic(formula.arguments, ctx)) {
    return DYNAMIC
  }
  if (ctx.visitedFormulas?.has(formulaKey)) {
    return DYNAMIC
  }

  const visitedFormulas = new Set(ctx.visitedFormulas)
  visitedFormulas.add(formulaKey)

  const bodyEval = evaluate(body, {
    ...ctx,
    package: bodyPackage,
    inFunctionScope: true,
    visitedFormulas,
  })
  if (!bodyEval.isStatic) {
    return DYNAMIC
  }

  return tryApplyFormula(formula, ctx)
}

const evaluate = (
  formula: Nullable<Formula>,
  ctx: InternalContext,
): ContextlessEvaluation => {
  if (!formula) {
    return staticResult(formula)
  }

  switch (formula.type) {
    case 'value':
      return staticResult(formula.value)

    case 'path':
      // Inside a callback or formula body, direct Args lookups are statically bound
      // by the caller, whereas `@toddle.parent` captures an outer scope we cannot prove static.
      if (
        formula.path?.[0] === 'Args' &&
        formula.path[1] !== '@toddle.parent' &&
        ctx.inFunctionScope
      ) {
        return STATIC_UNKNOWN
      }
      return DYNAMIC

    case 'array': {
      const results = (formula.arguments ?? []).map((arg) =>
        evaluate(arg.formula, ctx),
      )
      if (!results.every((res) => res.isStatic)) {
        return DYNAMIC
      }
      if (!results.every((res) => res.hasResult)) {
        return STATIC_UNKNOWN
      }
      return staticResult(results.map((res) => res.result))
    }

    case 'object':
      return evaluateKeyedEntries(formula.arguments, ctx)

    case 'record':
      return evaluateKeyedEntries(formula.entries, ctx)

    case 'and': {
      const results = (formula.arguments ?? []).map((arg) =>
        evaluate(arg.formula, ctx),
      )
      if (results.some((res) => res.hasResult && !toBoolean(res.result))) {
        return staticResult(false)
      }
      if (!results.every((res) => res.isStatic)) {
        return DYNAMIC
      }
      if (!results.every((res) => res.hasResult)) {
        return STATIC_UNKNOWN
      }
      return staticResult(true)
    }

    case 'or': {
      const results = (formula.arguments ?? []).map((arg) =>
        evaluate(arg.formula, ctx),
      )
      if (results.some((res) => res.hasResult && toBoolean(res.result))) {
        return staticResult(true)
      }
      if (!results.every((res) => res.isStatic)) {
        return DYNAMIC
      }
      if (!results.every((res) => res.hasResult)) {
        return STATIC_UNKNOWN
      }
      return staticResult(false)
    }

    case 'switch': {
      let hasUnknownCondition = false
      for (const switchCase of formula.cases ?? []) {
        const conditionEval = evaluate(switchCase.condition, ctx)
        if (!conditionEval.isStatic) {
          return DYNAMIC
        }
        if (conditionEval.hasResult) {
          if (toBoolean(conditionEval.result)) {
            const branchEval = evaluate(switchCase.formula, ctx)
            if (!hasUnknownCondition) {
              return branchEval
            }
            return branchEval.isStatic ? STATIC_UNKNOWN : DYNAMIC
          }
          continue
        }
        hasUnknownCondition = true
        if (!evaluate(switchCase.formula, ctx).isStatic) {
          return DYNAMIC
        }
      }

      const defaultEval = evaluate(formula.default, ctx)
      if (!hasUnknownCondition) {
        return defaultEval
      }
      return defaultEval.isStatic ? STATIC_UNKNOWN : DYNAMIC
    }

    case 'function': {
      const packageName = formula.package ?? ctx.package ?? undefined
      const isBuiltin = formula.name.startsWith(BUILTIN_PREFIX)

      // Custom/project formulas take precedence over unprefixed built-in names, matching runtime lookup.
      if (!isBuiltin) {
        const customFormula = lookupCustomFormula(
          formula.name,
          packageName,
          ctx,
        )
        if (customFormula) {
          if (!isToddleFormula(customFormula)) {
            return DYNAMIC
          }
          return evaluateCallableFormula({
            formula,
            body: customFormula.formula,
            formulaKey: `${packageName ?? ''}:${formula.name}`,
            bodyPackage: packageName,
            ctx,
          })
        }
      }

      const canBeBuiltin =
        (isBuiltin && !formula.package) || (!isBuiltin && !packageName)
      if (
        canBeBuiltin &&
        PURE_LIB_FORMULAS.has(stripBuiltinPrefix(formula.name))
      ) {
        if (!areArgumentsStatic(formula.arguments, ctx)) {
          return DYNAMIC
        }
        return tryApplyFormula(formula, ctx)
      }

      return DYNAMIC
    }

    case 'apply': {
      const componentFormula = ctx.component?.formulas?.[formula.name]
      if (!componentFormula) {
        return DYNAMIC
      }
      return evaluateCallableFormula({
        formula,
        body: componentFormula.formula,
        formulaKey: `component:${formula.name}`,
        bodyPackage: ctx.package,
        ctx,
      })
    }
  }
}

/**
 * Static evaluation of a formula without runtime data.
 *
 * Returns whether the formula is static (`isStatic`), whether a concrete value
 * could be computed (`hasResult`), and the evaluated `result` when available.
 */
export const contextlessEvaluateFormula = (
  formula: Nullable<Formula>,
  ctx: EvaluationContext,
): ContextlessEvaluation => evaluate(formula, ctx)

export const evaluateProjectFormula = (
  formula: Nullable<Formula>,
  ctx: {
    component: Component | undefined
    files: Base['files']
  },
) =>
  contextlessEvaluateFormula(formula, {
    component: ctx.component,
    formulas: ctx.files.formulas,
    packages: ctx.files.packages,
  })

import {
  BUILTIN_PREFIX,
  isToddleFormula,
  toBoolean,
  type ApplyOperation,
  type Formula,
  type FunctionArgument,
  type FunctionOperation,
  type Nullable,
} from '@nordcraft/core'
import {
  DYNAMIC,
  lookupCustomFormula,
  STATIC_UNKNOWN,
  staticResult,
  stripBuiltinPrefix,
  tryApplyFormula,
  type ContextlessEvaluation,
  type EvaluationContext,
  type EvaluationState,
} from './contextlessEvaluateFormula.helpers'
import { PURE_LIB_FORMULAS } from './pureLibFormulas'

const areArgumentsStatic = (
  args: Nullable<FunctionArgument[]>,
  ctx: EvaluationContext,
  state?: EvaluationState,
) =>
  (args ?? []).every(
    (arg) =>
      contextlessEvaluateFormula(
        arg.formula,
        ctx,
        arg.isFunction ? { ...state, inFunctionScope: true } : state,
      ).isStatic,
  )

const evaluateKeyedEntries = (
  entries: Nullable<FunctionArgument[]>,
  ctx: EvaluationContext,
  state?: EvaluationState,
): ContextlessEvaluation => {
  const evaluated = (entries ?? []).map((entry) => ({
    name: entry.name,
    eval: contextlessEvaluateFormula(entry.formula, ctx, state),
  }))

  if (!evaluated.every((entry) => entry.eval.isStatic)) {
    return DYNAMIC
  }
  if (!evaluated.every((entry) => entry.eval.isEvaluated)) {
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
  state,
}: {
  formula: FunctionOperation | ApplyOperation
  body: Formula
  formulaKey: string
  bodyPackage: Nullable<string>
  ctx: EvaluationContext
  state?: EvaluationState
}): ContextlessEvaluation => {
  if (!areArgumentsStatic(formula.arguments, ctx, state)) {
    return DYNAMIC
  }
  if (state?.visitedFormulas?.has(formulaKey)) {
    return DYNAMIC
  }

  const visitedFormulas = new Set(state?.visitedFormulas)
  visitedFormulas.add(formulaKey)

  const bodyEval = contextlessEvaluateFormula(body, ctx, {
    package: bodyPackage,
    inFunctionScope: true,
    visitedFormulas,
  })
  if (!bodyEval.isStatic) {
    return DYNAMIC
  }

  return tryApplyFormula(formula, ctx, state)
}

/**
 * Static evaluation of a formula without runtime data.
 *
 * Returns whether the formula is static (`isStatic`), whether a concrete value
 * could be computed (`isEvaluated`), and the evaluated `result` when available.
 */
export const contextlessEvaluateFormula = (
  formula: Nullable<Formula>,
  ctx: EvaluationContext,
  state?: EvaluationState,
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
        state?.inFunctionScope
      ) {
        return STATIC_UNKNOWN
      }
      return DYNAMIC

    case 'array': {
      const results = (formula.arguments ?? []).map((arg) =>
        contextlessEvaluateFormula(arg.formula, ctx, state),
      )
      if (!results.every((res) => res.isStatic)) {
        return DYNAMIC
      }
      if (!results.every((res) => res.isEvaluated)) {
        return STATIC_UNKNOWN
      }
      return staticResult(results.map((res) => res.result))
    }

    case 'object':
      return evaluateKeyedEntries(formula.arguments, ctx, state)

    case 'record':
      return evaluateKeyedEntries(formula.entries, ctx, state)

    case 'and': {
      const results = (formula.arguments ?? []).map((arg) =>
        contextlessEvaluateFormula(arg.formula, ctx, state),
      )
      if (results.some((res) => res.isEvaluated && !toBoolean(res.result))) {
        return staticResult(false)
      }
      if (!results.every((res) => res.isStatic)) {
        return DYNAMIC
      }
      if (!results.every((res) => res.isEvaluated)) {
        return STATIC_UNKNOWN
      }
      return staticResult(true)
    }

    case 'or': {
      const results = (formula.arguments ?? []).map((arg) =>
        contextlessEvaluateFormula(arg.formula, ctx, state),
      )
      if (results.some((res) => res.isEvaluated && toBoolean(res.result))) {
        return staticResult(true)
      }
      if (!results.every((res) => res.isStatic)) {
        return DYNAMIC
      }
      if (!results.every((res) => res.isEvaluated)) {
        return STATIC_UNKNOWN
      }
      return staticResult(false)
    }

    case 'switch': {
      let hasUnknownCondition = false
      for (const switchCase of formula.cases ?? []) {
        const conditionEval = contextlessEvaluateFormula(
          switchCase.condition,
          ctx,
          state,
        )
        if (!conditionEval.isStatic) {
          return DYNAMIC
        }
        if (conditionEval.isEvaluated) {
          if (toBoolean(conditionEval.result)) {
            const branchEval = contextlessEvaluateFormula(
              switchCase.formula,
              ctx,
              state,
            )
            if (!hasUnknownCondition) {
              return branchEval
            }
            return branchEval.isStatic ? STATIC_UNKNOWN : DYNAMIC
          }
          continue
        }
        hasUnknownCondition = true
        if (
          !contextlessEvaluateFormula(switchCase.formula, ctx, state).isStatic
        ) {
          return DYNAMIC
        }
      }

      const defaultEval = contextlessEvaluateFormula(
        formula.default,
        ctx,
        state,
      )
      if (!hasUnknownCondition) {
        return defaultEval
      }
      return defaultEval.isStatic ? STATIC_UNKNOWN : DYNAMIC
    }

    case 'function': {
      const activePackage = state?.package ?? ctx.package ?? undefined
      const packageName = formula.package ?? activePackage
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
            state,
          })
        }
      }

      const canBeBuiltin =
        (isBuiltin && !formula.package) || (!isBuiltin && !packageName)
      if (
        canBeBuiltin &&
        PURE_LIB_FORMULAS.has(stripBuiltinPrefix(formula.name))
      ) {
        if (!areArgumentsStatic(formula.arguments, ctx, state)) {
          return DYNAMIC
        }
        return tryApplyFormula(formula, ctx, state)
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
        bodyPackage: state?.package ?? ctx.package,
        ctx,
        state,
      })
    }
  }
}

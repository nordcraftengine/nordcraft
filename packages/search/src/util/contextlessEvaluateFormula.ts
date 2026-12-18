import {
  BUILTIN_PREFIX,
  isFormula,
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
  isPureLibFormula,
  lookupCustomFormula,
  STATIC_UNKNOWN,
  staticResult,
  tryApplyFormula,
  type ContextlessEvaluation,
  type EvaluationContext,
  type EvaluationState,
} from './contextlessEvaluateFormula.helpers'

const toFormulaList = (
  args: Nullable<Array<{ formula: Formula }>>,
): Array<
  Nullable<{ formula?: Nullable<Formula>; isFunction?: Nullable<boolean> }>
> | null => {
  if (args == null) {
    return []
  }
  return Array.isArray(args) ? args : null
}

const areArgumentsStatic = (
  args: Nullable<FunctionArgument[]>,
  ctx: EvaluationContext,
  state?: EvaluationState,
) => {
  const list = toFormulaList(args)
  if (!list) {
    return false
  }
  return list.every(
    (arg) =>
      arg != null &&
      contextlessEvaluateFormula(
        arg.formula,
        ctx,
        arg.isFunction ? { ...state, inFunctionScope: true } : state,
      ).isStatic,
  )
}

const normalizeKeyedEntries = (
  entries: unknown,
): Array<{ name: unknown; formula: Nullable<Formula> }> | null => {
  if (entries == null) {
    return []
  }
  if (Array.isArray(entries)) {
    const normalized: Array<{ name: unknown; formula: Nullable<Formula> }> = []
    for (const entry of entries) {
      if (entry == null || typeof entry !== 'object') {
        return null
      }
      const typed = entry as { name?: unknown; formula?: Nullable<Formula> }
      normalized.push({ name: typed.name, formula: typed.formula })
    }
    return normalized
  }
  if (typeof entries === 'object') {
    const normalized: Array<{ name: unknown; formula: Nullable<Formula> }> = []
    for (const [name, value] of Object.entries(entries)) {
      if (value == null || typeof value !== 'object') {
        return null
      }
      const typed = value as { formula?: Nullable<Formula> }
      normalized.push({ name, formula: typed.formula })
    }
    return normalized
  }
  return null
}

const evaluateKeyedEntries = (
  entries: unknown,
  ctx: EvaluationContext,
  state?: EvaluationState,
): ContextlessEvaluation => {
  const normalized = normalizeKeyedEntries(entries)
  if (!normalized) {
    return DYNAMIC
  }

  const evaluated = normalized.map((entry) => ({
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
  if (!isFormula(formula)) {
    return DYNAMIC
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
      const args = toFormulaList(formula.arguments)
      if (!args) {
        return DYNAMIC
      }
      const results = args.map((arg) =>
        arg != null
          ? contextlessEvaluateFormula(arg.formula, ctx, state)
          : DYNAMIC,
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
      const args = toFormulaList(formula.arguments)
      if (!args) {
        return DYNAMIC
      }
      const results = args.map((arg) =>
        arg != null
          ? contextlessEvaluateFormula(arg.formula, ctx, state)
          : DYNAMIC,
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
      const args = toFormulaList(formula.arguments)
      if (!args) {
        return DYNAMIC
      }
      const results = args.map((arg) =>
        arg != null
          ? contextlessEvaluateFormula(arg.formula, ctx, state)
          : DYNAMIC,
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
      if (formula.cases != null && !Array.isArray(formula.cases)) {
        return DYNAMIC
      }
      let hasUnknownCondition = false
      for (const switchCase of formula.cases ?? []) {
        if (!switchCase) {
          return DYNAMIC
        }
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
      if (typeof formula.name !== 'string') {
        return DYNAMIC
      }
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
      if (canBeBuiltin && isPureLibFormula(formula.name)) {
        if (!areArgumentsStatic(formula.arguments, ctx, state)) {
          return DYNAMIC
        }
        return tryApplyFormula(formula, ctx, state)
      }

      return DYNAMIC
    }

    case 'apply': {
      if (typeof formula.name !== 'string') {
        return DYNAMIC
      }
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

import { duplicateFormulaArgumentNameRule } from './duplicateFormulaArgumentNameRule'
import { invalidPathRule } from './invalidPathRule'
import { legacyFormulaRule } from './legacyFormulaRule'
import { namedComponentFormulaRule } from './namedComponentFormulaRule'
import { noApplyFormulaTestValueRule } from './noApplyFormulaTestValueRule'
import { noReferenceComponentFormulaRule } from './noReferenceComponentFormulaRule'
import { noReferenceProjectFormulaRule } from './noReferenceProjectFormulaRule'
import { unknownBuiltinFormulaRule } from './unknownBuiltinFormulaRule'
import { workflowParameterOutsideWorkflowRule } from './workflowParameterOutsideWorkflowRule'

export default [
  duplicateFormulaArgumentNameRule,
  invalidPathRule,
  legacyFormulaRule,
  namedComponentFormulaRule,
  noApplyFormulaTestValueRule,
  noReferenceComponentFormulaRule,
  noReferenceProjectFormulaRule,
  unknownBuiltinFormulaRule,
  workflowParameterOutsideWorkflowRule,
  // unknownComponentFormulaInputRule,
  // unknownProjectFormulaInputRule
]

import type { ComponentWorkflowNode, IssueRule } from '../../../types'
import { removeWorkflowTestValue } from './noWorkflowTestValueRule.fix'

export const noWorkflowTestValueRule: IssueRule<
  {
    name: string
  },
  ComponentWorkflowNode
> = {
  code: 'no workflow test value',
  level: 'info',
  category: 'Quality',
  nodeTypes: 'component-workflow',
  visit: (report, { path, value }) => {
    if (!Object.hasOwn(value, 'testValue')) {
      return
    }

    const workflowName = value.name || String(path.at(-1))

    report({
      path,
      info: {
        title: 'Workflow has irrelevant testValue',
        description: `The **${workflowName}** workflow has an irrelevant top-level \`testValue\` property. Test values only belong on workflow parameters and callbacks and can be safely removed.`,
      },
      details: {
        name: workflowName,
      },
      fixes: ['remove-workflow-test-value'],
    })
  },
  fixes: {
    'remove-workflow-test-value': {
      fix: removeWorkflowTestValue,
      message: 'Remove testValue property',
      scopes: ['instance', 'component', 'project'],
    },
  },
}

export type NoWorkflowTestValueRuleFix = 'remove-workflow-test-value'

import { describe, expect, test } from 'bun:test'
import { searchProject } from '../../../searchProject'
import { applyFixResult } from '../../../util/applyFix'
import { noReferenceContextWorkflowRule } from './noReferenceContextWorkflowRule'

describe('noReferenceContextWorkflowRule', () => {
  test('should detect context workflows that are not used', () => {
    const problems = Array.from(
      searchProject({
        files: {
          components: {
            consumer: {
              name: 'consumer',
              nodes: {},
              formulas: {},
              apis: {},
              attributes: {},
              variables: {},
              contexts: {
                provider1: {
                  formulas: [],
                  workflows: ['unusedWorkflow', 'usedWorkflow'],
                  componentName: 'provider1',
                },
              },
            },
          },
        },
        rules: [noReferenceContextWorkflowRule],
      }),
    )

    expect(
      problems.filter((p: any) => p.code === 'no-reference context workflow'),
    ).toHaveLength(2)
  })

  test('should not detect used context workflows', () => {
    const problems = Array.from(
      searchProject({
        files: {
          components: {
            consumer: {
              name: 'consumer',
              nodes: {},
              formulas: {},
              apis: {},
              attributes: {},
              variables: {},
              workflows: {
                trigger: {
                  name: 'trigger',
                  parameters: [],
                  actions: [
                    {
                      type: 'TriggerWorkflow',
                      contextProvider: 'provider1',
                      workflow: 'usedWorkflow',
                      parameters: {},
                    },
                  ],
                },
              },
              contexts: {
                provider1: {
                  formulas: [],
                  workflows: ['usedWorkflow'],
                  componentName: 'provider1',
                },
              },
            },
          },
        },
        rules: [noReferenceContextWorkflowRule],
      }),
    )

    expect(
      problems.filter((p: any) => p.code === 'no-reference context workflow'),
    ).toHaveLength(0)
  })

  test('should apply remove-context-workflow-subscription fix', () => {
    const files = {
      components: {
        consumer: {
          name: 'consumer',
          nodes: {},
          formulas: {},
          apis: {},
          attributes: {},
          variables: {},
          contexts: {
            provider1: {
              formulas: ['someFormula'],
              workflows: ['unusedWorkflow', 'usedWorkflow'],
              componentName: 'provider1',
            },
          },
        },
      },
    }

    const problems = Array.from(
      searchProject({
        files,
        rules: [noReferenceContextWorkflowRule],
      }),
    )

    const unusedProblem = problems.find(
      (p) => p.details?.workflowName === 'unusedWorkflow',
    )
    expect(unusedProblem).toBeDefined()

    const fix =
      noReferenceContextWorkflowRule.fixes?.[
        'remove-context-workflow-subscription'
      ]
    const fixResult = fix?.fix({
      data: {
        files,
        path: ['components', 'consumer'],
      } as any,
      details: unusedProblem?.details,
    })
    const result = applyFixResult(files, fixResult)

    expect(result?.components.consumer?.contexts?.provider1.workflows).toEqual([
      'usedWorkflow',
    ])
    expect(result?.components.consumer?.contexts?.provider1.formulas).toEqual([
      'someFormula',
    ])
  })

  test('should remove entire context if no formulas/workflows remain', () => {
    const files = {
      components: {
        consumer: {
          name: 'consumer',
          nodes: {},
          formulas: {},
          apis: {},
          attributes: {},
          variables: {},
          contexts: {
            provider1: {
              formulas: [],
              workflows: ['unusedWorkflow'],
              componentName: 'provider1',
            },
          },
        },
      },
    }

    const problems = Array.from(
      searchProject({
        files,
        rules: [noReferenceContextWorkflowRule],
      }),
    )

    const fix =
      noReferenceContextWorkflowRule.fixes?.[
        'remove-context-workflow-subscription'
      ]
    const fixResult = fix?.fix({
      data: {
        files,
        path: ['components', 'consumer'],
      } as any,
      details: problems[0]?.details,
    })
    const result = applyFixResult(files, fixResult)

    expect(result?.components.consumer?.contexts?.provider1).toBeUndefined()
  })
})

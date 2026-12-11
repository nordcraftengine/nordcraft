import type { ProjectFiles } from '@nordcraft/ssr'
import { describe, expect, test } from 'bun:test'
import { fixProblems } from '../../../fixProblems'
import { fixProject } from '../../../fixProject'
import { searchProject } from '../../../searchProject'
import type { FixProblemsResponse, IssueResult } from '../../../types'
import { ISSUE_RULES } from '../issueRules.index'
import { noWorkflowTestValueRule } from './noWorkflowTestValueRule'

describe('noWorkflowTestValueRule', () => {
  test('should detect workflow with top-level testValue', () => {
    const problems = Array.from(
      searchProject({
        files: {
          components: {
            myComponent: {
              name: 'myComponent',
              nodes: {},
              workflows: {
                resetCount: {
                  parameters: [{ name: 'count', testValue: 5 }],
                  callbacks: [{ name: 'onDone', testValue: true }],
                  actions: [],
                  testValue: '<Event>',
                },
              },
              formulas: {},
              apis: {},
              attributes: {},
              variables: {},
            },
          },
        },
        rules: [noWorkflowTestValueRule],
      }),
    )

    expect(problems).toEqual([
      {
        path: ['components', 'myComponent', 'workflows', 'resetCount'],
        code: 'no workflow test value',
        category: 'Quality',
        level: 'info',
        info: {
          title: 'Workflow has irrelevant testValue',
          description:
            'The **resetCount** workflow has an irrelevant top-level `testValue` property. Test values only belong on workflow parameters and callbacks and can be safely removed.',
        },
        details: {
          name: 'resetCount',
        },
        fixes: [
          {
            type: 'remove-workflow-test-value',
            message: 'Remove testValue property',
            scopes: ['instance', 'component', 'project'],
          },
        ],
      },
    ] satisfies IssueResult[])
  })

  test('should use legacy workflow name when defined and detect falsy testValues', () => {
    const problems = Array.from(
      searchProject({
        files: {
          components: {
            myComponent: {
              name: 'myComponent',
              nodes: {},
              workflows: {
                wfKey1: {
                  name: 'Display Workflow',
                  parameters: [],
                  actions: [],
                  testValue: null,
                },
                withEmpty: {
                  parameters: [],
                  actions: [],
                  testValue: '',
                },
                withZero: {
                  parameters: [],
                  actions: [],
                  testValue: 0,
                },
                withFalse: {
                  parameters: [],
                  actions: [],
                  testValue: false,
                },
              },
              formulas: {},
              apis: {},
              attributes: {},
              variables: {},
            },
          },
        },
        rules: [noWorkflowTestValueRule],
      }),
    )

    expect(problems).toEqual([
      {
        path: ['components', 'myComponent', 'workflows', 'wfKey1'],
        code: 'no workflow test value',
        category: 'Quality',
        level: 'info',
        info: {
          title: 'Workflow has irrelevant testValue',
          description:
            'The **Display Workflow** workflow has an irrelevant top-level `testValue` property. Test values only belong on workflow parameters and callbacks and can be safely removed.',
        },
        details: { name: 'Display Workflow' },
        fixes: [
          {
            type: 'remove-workflow-test-value',
            message: 'Remove testValue property',
            scopes: ['instance', 'component', 'project'],
          },
        ],
      },
      {
        path: ['components', 'myComponent', 'workflows', 'withEmpty'],
        code: 'no workflow test value',
        category: 'Quality',
        level: 'info',
        info: {
          title: 'Workflow has irrelevant testValue',
          description:
            'The **withEmpty** workflow has an irrelevant top-level `testValue` property. Test values only belong on workflow parameters and callbacks and can be safely removed.',
        },
        details: { name: 'withEmpty' },
        fixes: [
          {
            type: 'remove-workflow-test-value',
            message: 'Remove testValue property',
            scopes: ['instance', 'component', 'project'],
          },
        ],
      },
      {
        path: ['components', 'myComponent', 'workflows', 'withZero'],
        code: 'no workflow test value',
        category: 'Quality',
        level: 'info',
        info: {
          title: 'Workflow has irrelevant testValue',
          description:
            'The **withZero** workflow has an irrelevant top-level `testValue` property. Test values only belong on workflow parameters and callbacks and can be safely removed.',
        },
        details: { name: 'withZero' },
        fixes: [
          {
            type: 'remove-workflow-test-value',
            message: 'Remove testValue property',
            scopes: ['instance', 'component', 'project'],
          },
        ],
      },
      {
        path: ['components', 'myComponent', 'workflows', 'withFalse'],
        code: 'no workflow test value',
        category: 'Quality',
        level: 'info',
        info: {
          title: 'Workflow has irrelevant testValue',
          description:
            'The **withFalse** workflow has an irrelevant top-level `testValue` property. Test values only belong on workflow parameters and callbacks and can be safely removed.',
        },
        details: { name: 'withFalse' },
        fixes: [
          {
            type: 'remove-workflow-test-value',
            message: 'Remove testValue property',
            scopes: ['instance', 'component', 'project'],
          },
        ],
      },
    ] satisfies IssueResult[])
  })

  test('should not report workflows without top-level testValue even when parameters and callbacks have testValue', () => {
    const problems = Array.from(
      searchProject({
        files: {
          components: {
            myComponent: {
              name: 'myComponent',
              nodes: {},
              workflows: {
                cleanWorkflow: {
                  parameters: [{ name: 'input', testValue: 'hello' }],
                  callbacks: [{ name: 'onResult', testValue: { ok: true } }],
                  actions: [],
                  exposeInContext: false,
                },
              },
              formulas: {},
              apis: {},
              attributes: {},
              variables: {},
            },
          },
        },
        rules: [noWorkflowTestValueRule],
      }),
    )

    expect(problems).toEqual([] satisfies IssueResult[])
  })

  test('should fix all workflows while preserving parameter and callback testValues', () => {
    const files: ProjectFiles = {
      components: {
        myComponent: {
          name: 'myComponent',
          nodes: {},
          workflows: {
            first: {
              parameters: [{ name: 'count', testValue: 1 }],
              callbacks: [{ name: 'done', testValue: 'ok' }],
              actions: [],
              exposeInContext: true,
              testValue: '<Event>',
            },
            second: {
              parameters: [],
              actions: [],
              testValue: null,
            },
          },
          formulas: {},
          apis: {},
          attributes: {},
          variables: {},
        },
      },
    }

    const fixedFiles = fixProject({
      files,
      rule: noWorkflowTestValueRule,
      fixType: 'remove-workflow-test-value',
    })

    expect(fixedFiles).toEqual({
      components: {
        myComponent: {
          name: 'myComponent',
          nodes: {},
          workflows: {
            first: {
              parameters: [{ name: 'count', testValue: 1 }],
              callbacks: [{ name: 'done', testValue: 'ok' }],
              actions: [],
              exposeInContext: true,
            },
            second: {
              parameters: [],
              actions: [],
            },
          },
          formulas: {},
          apis: {},
          attributes: {},
          variables: {},
        },
      },
    } satisfies ProjectFiles)

    const remainingProblems = Array.from(
      searchProject({
        files: fixedFiles,
        rules: [noWorkflowTestValueRule],
      }),
    )

    expect(remainingProblems).toEqual([] satisfies IssueResult[])
  })

  test('should support fixing a single instance with pathsToVisit and useExactPaths', () => {
    const files: ProjectFiles = {
      components: {
        myComponent: {
          name: 'myComponent',
          nodes: {},
          workflows: {
            first: {
              parameters: [],
              actions: [],
              testValue: '<Event>',
            },
            second: {
              parameters: [],
              actions: [],
              testValue: '<Event>',
            },
          },
          formulas: {},
          apis: {},
          attributes: {},
          variables: {},
        },
      },
    }

    const fixedFiles = fixProject({
      files,
      rule: noWorkflowTestValueRule,
      fixType: 'remove-workflow-test-value',
      pathsToVisit: [['components', 'myComponent', 'workflows', 'first']],
      useExactPaths: true,
    })

    expect(fixedFiles).toEqual({
      components: {
        myComponent: {
          name: 'myComponent',
          nodes: {},
          workflows: {
            first: {
              parameters: [],
              actions: [],
            },
            second: {
              parameters: [],
              actions: [],
              testValue: '<Event>',
            },
          },
          formulas: {},
          apis: {},
          attributes: {},
          variables: {},
        },
      },
    } satisfies ProjectFiles)
  })

  test('should be registered in ISSUE_RULES and work through fixProblems', async () => {
    expect(ISSUE_RULES.includes(noWorkflowTestValueRule)).toBe(true)

    const responses: FixProblemsResponse[] = []
    await fixProblems(
      {
        id: 'test-fix',
        files: {
          components: {
            myComponent: {
              name: 'myComponent',
              nodes: {},
              workflows: {
                myWorkflow: {
                  parameters: [],
                  actions: [],
                  testValue: '<Event>',
                },
              },
              formulas: {},
              apis: {},
              attributes: {},
              variables: {},
            },
          },
        },
        fixRule: 'no workflow test value',
        fixType: 'remove-workflow-test-value',
      },
      (res) => {
        responses.push(res)
      },
    )

    expect(responses).toEqual([
      {
        id: 'test-fix',
        fixRule: 'no workflow test value',
        fixType: 'remove-workflow-test-value',
        fixed: 0,
        total: 1,
        path: undefined,
        nextPath: undefined,
      },
      {
        id: 'test-fix',
        fixRule: 'no workflow test value',
        fixType: 'remove-workflow-test-value',
        fixed: 1,
        total: 1,
        path: undefined,
        nextPath: undefined,
      },
      {
        id: 'test-fix',
        fixRule: 'no workflow test value',
        fixType: 'remove-workflow-test-value',
        fixed: 1,
        total: 1,
        complete: true,
        patch: {
          components: {
            myComponent: {
              workflows: {
                myWorkflow: {
                  testValue: [0, 0, 0],
                },
              },
            },
          },
        },
      },
    ])
  })
})

import { valueFormula } from '@nordcraft/core'
import type { ProjectFiles } from '@nordcraft/ssr'
import { describe, expect, test } from 'bun:test'
import { fixProblems } from '../../../fixProblems'
import { fixProject } from '../../../fixProject'
import { searchProject } from '../../../searchProject'
import type { FixProblemsResponse, IssueResult } from '../../../types'
import { ISSUE_RULES } from '../issueRules.index'
import { noActionReferenceMetadataRule } from './noActionReferenceMetadataRule'

describe('noActionReferenceMetadataRule', () => {
  test('should detect copied action-definition metadata on custom action references', () => {
    const problems = Array.from(
      searchProject({
        files: {
          components: {
            myComponent: {
              name: 'myComponent',
              nodes: {
                root: {
                  type: 'element',
                  tag: 'button',
                  attrs: {},
                  style: {},
                  events: {
                    click: {
                      trigger: 'click',
                      actions: [
                        {
                          type: 'Custom',
                          name: 'OpenCello',
                          description: 'Opens Cello',
                          exported: true,
                          handlerRaw: 'function OpenCello() {}',
                          key: 'OpenCello',
                          group: 'custom',
                          '__recent-file': true,
                          arguments: [
                            {
                              name: 'token',
                              type: { type: 'String' },
                              description: 'Auth token',
                              formula: valueFormula('abc'),
                            },
                          ],
                          events: {
                            done: {
                              description: 'Fired when done',
                              trigger: 'done',
                              actions: [],
                            },
                          },
                        },
                      ],
                    },
                  },
                  classes: {},
                  children: [],
                },
              },
              formulas: {},
              apis: {},
              attributes: {},
              variables: {},
            },
          },
        },
        rules: [noActionReferenceMetadataRule],
      }),
    )

    expect(problems).toEqual([
      {
        path: [
          'components',
          'myComponent',
          'nodes',
          'root',
          'events',
          'click',
          'actions',
          '0',
        ],
        code: 'no action reference metadata',
        category: 'Quality',
        level: 'info',
        info: {
          title: 'Action reference has irrelevant metadata',
          description:
            'The **OpenCello** action reference contains copied definition metadata or redundant properties that can be safely removed.',
        },
        details: {
          name: 'OpenCello',
        },
        fixes: [
          {
            type: 'remove-action-reference-metadata',
            message: 'Remove irrelevant action metadata',
            scopes: ['instance', 'component', 'project'],
          },
        ],
      },
    ] satisfies IssueResult[])
  })

  test('should detect dummyEvent on custom action reference events including falsy values and legacy custom actions without type', () => {
    const problems = Array.from(
      searchProject({
        files: {
          actions: {
            OpenEyeDropper: {
              name: 'OpenEyeDropper',
              version: 2,
              variableArguments: false,
              handler: 'function OpenEyeDropper() {}',
              events: {
                change: {
                  dummyEvent: '#bababa',
                },
              },
            },
          },
          components: {
            myComponent: {
              name: 'myComponent',
              nodes: {},
              events: [
                {
                  name: 'onPicked',
                  dummyEvent: '#bababa',
                },
              ],
              onLoad: {
                trigger: 'Load',
                actions: [
                  {
                    type: 'Custom',
                    name: 'OpenEyeDropper',
                    events: {
                      change: {
                        actions: [],
                        dummyEvent: '#bababa',
                      },
                    },
                  },
                  {
                    name: 'observe',
                    events: {
                      onInit: {
                        actions: [],
                        dummyEvent: null,
                      },
                      onEmpty: {
                        actions: [],
                        dummyEvent: '',
                      },
                      onZero: {
                        actions: [],
                        dummyEvent: 0,
                      },
                      onFalse: {
                        actions: [],
                        dummyEvent: false,
                      },
                    },
                  },
                ],
              },
              formulas: {},
              apis: {},
              attributes: {},
              variables: {},
            },
          },
        },
        rules: [noActionReferenceMetadataRule],
      }),
    )

    expect(problems).toEqual([
      {
        path: ['components', 'myComponent', 'onLoad', 'actions', '0'],
        code: 'no action reference metadata',
        category: 'Quality',
        level: 'info',
        info: {
          title: 'Action reference has irrelevant metadata',
          description:
            'The **OpenEyeDropper** action reference contains copied definition metadata or redundant properties that can be safely removed.',
        },
        details: {
          name: 'OpenEyeDropper',
        },
        fixes: [
          {
            type: 'remove-action-reference-metadata',
            message: 'Remove irrelevant action metadata',
            scopes: ['instance', 'component', 'project'],
          },
        ],
      },
      {
        path: ['components', 'myComponent', 'onLoad', 'actions', '1'],
        code: 'no action reference metadata',
        category: 'Quality',
        level: 'info',
        info: {
          title: 'Action reference has irrelevant metadata',
          description:
            'The **observe** action reference contains copied definition metadata or redundant properties that can be safely removed.',
        },
        details: {
          name: 'observe',
        },
        fixes: [
          {
            type: 'remove-action-reference-metadata',
            message: 'Remove irrelevant action metadata',
            scopes: ['instance', 'component', 'project'],
          },
        ],
      },
    ] satisfies IssueResult[])
  })

  test('should detect extraneous arguments on non-custom actions and redundant trigger on Fetch and TriggerWorkflow callbacks', () => {
    const problems = Array.from(
      searchProject({
        files: {
          components: {
            myComponent: {
              name: 'myComponent',
              nodes: {},
              onLoad: {
                trigger: 'Load',
                actions: [
                  {
                    type: 'SetVariable',
                    variable: 'count',
                    data: valueFormula(1),
                    arguments: null,
                  },
                  {
                    type: 'Fetch',
                    api: 'users',
                    inputs: {},
                    onSuccess: {
                      trigger: 'onSuccess',
                      actions: [],
                    },
                    onError: {
                      actions: [],
                    },
                  },
                  {
                    type: 'TriggerWorkflow',
                    workflow: 'myWf',
                    parameters: {},
                    callbacks: {
                      onDone: {
                        trigger: 'onDone',
                        actions: [],
                      },
                    },
                  },
                ],
              },
              formulas: {},
              apis: {},
              attributes: {},
              variables: {},
            },
          },
        },
        rules: [noActionReferenceMetadataRule],
      }),
    )

    expect(problems).toEqual([
      {
        path: ['components', 'myComponent', 'onLoad', 'actions', '0'],
        code: 'no action reference metadata',
        category: 'Quality',
        level: 'info',
        info: {
          title: 'Action reference has irrelevant metadata',
          description:
            'The **SetVariable** action reference contains copied definition metadata or redundant properties that can be safely removed.',
        },
        details: { name: 'SetVariable' },
        fixes: [
          {
            type: 'remove-action-reference-metadata',
            message: 'Remove irrelevant action metadata',
            scopes: ['instance', 'component', 'project'],
          },
        ],
      },
      {
        path: ['components', 'myComponent', 'onLoad', 'actions', '1'],
        code: 'no action reference metadata',
        category: 'Quality',
        level: 'info',
        info: {
          title: 'Action reference has irrelevant metadata',
          description:
            'The **Fetch** action reference contains copied definition metadata or redundant properties that can be safely removed.',
        },
        details: { name: 'Fetch' },
        fixes: [
          {
            type: 'remove-action-reference-metadata',
            message: 'Remove irrelevant action metadata',
            scopes: ['instance', 'component', 'project'],
          },
        ],
      },
      {
        path: ['components', 'myComponent', 'onLoad', 'actions', '2'],
        code: 'no action reference metadata',
        category: 'Quality',
        level: 'info',
        info: {
          title: 'Action reference has irrelevant metadata',
          description:
            'The **TriggerWorkflow** action reference contains copied definition metadata or redundant properties that can be safely removed.',
        },
        details: { name: 'TriggerWorkflow' },
        fixes: [
          {
            type: 'remove-action-reference-metadata',
            message: 'Remove irrelevant action metadata',
            scopes: ['instance', 'component', 'project'],
          },
        ],
      },
    ] satisfies IssueResult[])
  })

  test('should not report clean actions, action label, or action definitions', () => {
    const problems = Array.from(
      searchProject({
        files: {
          actions: {
            OpenCello: {
              name: 'OpenCello',
              version: 2,
              variableArguments: false,
              handler: 'function OpenCello() {}',
              description: 'Legitimate description on action definition',
              exported: true,
              arguments: [
                {
                  name: 'token',
                  formula: valueFormula(''),
                },
              ],
            },
          },
          components: {
            myComponent: {
              name: 'myComponent',
              nodes: {},
              onLoad: {
                trigger: 'Load',
                actions: [
                  {
                    name: '@toddle/preventDefault',
                    label: 'Prevent default',
                    arguments: [],
                  },
                  {
                    type: 'Custom',
                    name: 'OpenCello',
                    version: 2,
                    arguments: [
                      {
                        name: 'token',
                        formula: valueFormula('abc'),
                      },
                    ],
                    events: {
                      done: {
                        actions: [],
                      },
                    },
                  },
                  {
                    type: 'SetVariable',
                    variable: 'count',
                    data: valueFormula(1),
                  },
                  {
                    type: 'Fetch',
                    api: 'users',
                    inputs: {},
                    onSuccess: { actions: [] },
                    onError: { actions: [] },
                  },
                  {
                    type: 'TriggerWorkflow',
                    workflow: 'myWf',
                    parameters: {},
                    callbacks: {
                      onDone: { actions: [] },
                    },
                  },
                ],
              },
              formulas: {},
              apis: {},
              attributes: {},
              variables: {},
            },
          },
        },
        rules: [noActionReferenceMetadataRule],
      }),
    )

    expect(problems).toEqual([] satisfies IssueResult[])
  })

  test('should fix nested action references while preserving label, formulas, nested actions, and action definitions', () => {
    const files: ProjectFiles = {
      actions: {
        outerAction: {
          name: 'outerAction',
          version: 2,
          variableArguments: false,
          handler: 'function outerAction() {}',
          description: 'Keep on definition',
          exported: true,
        },
      },
      components: {
        myComponent: {
          name: 'myComponent',
          nodes: {},
          workflows: {
            run: {
              parameters: [],
              actions: [
                {
                  type: 'Custom',
                  name: 'outerAction',
                  label: 'Outer Action',
                  description: 'Remove me',
                  handler: 'function outerAction() {}',
                  handlerRaw: 'function outerAction() {}',
                  group: 'misc',
                  exported: true,
                  key: 'outerAction',
                  '__recent-file': true,
                  deprecated: false,
                  superceededBy: 'other',
                  arguments: [
                    {
                      name: 'arg1',
                      type: { type: 'String' },
                      description: 'Remove arg desc',
                      formula: valueFormula('hello'),
                    },
                  ],
                  events: {
                    tick: {
                      description: 'Remove event desc',
                      trigger: 'tick',
                      actions: [
                        {
                          type: 'SetVariable',
                          variable: 'count',
                          data: valueFormula(1),
                          arguments: null,
                        },
                        {
                          type: 'Fetch',
                          api: 'users',
                          inputs: {},
                          arguments: null,
                          onSuccess: {
                            trigger: 'onSuccess',
                            actions: [
                              {
                                type: 'TriggerWorkflow',
                                workflow: 'child',
                                parameters: {},
                                arguments: null,
                                callbacks: {
                                  done: {
                                    trigger: 'done',
                                    actions: [],
                                  },
                                },
                              },
                            ],
                          },
                          onError: {
                            trigger: 'onError',
                            actions: [],
                          },
                          onMessage: {
                            trigger: 'onMessage',
                            actions: [],
                          },
                        },
                      ],
                    },
                  },
                },
              ],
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
      rule: noActionReferenceMetadataRule,
      fixType: 'remove-action-reference-metadata',
    })

    expect(fixedFiles).toEqual({
      actions: {
        outerAction: {
          name: 'outerAction',
          version: 2,
          variableArguments: false,
          handler: 'function outerAction() {}',
          description: 'Keep on definition',
          exported: true,
        },
      },
      components: {
        myComponent: {
          name: 'myComponent',
          nodes: {},
          workflows: {
            run: {
              parameters: [],
              actions: [
                {
                  type: 'Custom',
                  name: 'outerAction',
                  label: 'Outer Action',
                  arguments: [
                    {
                      name: 'arg1',
                      formula: valueFormula('hello'),
                    },
                  ],
                  events: {
                    tick: {
                      actions: [
                        {
                          type: 'SetVariable',
                          variable: 'count',
                          data: valueFormula(1),
                        },
                        {
                          type: 'Fetch',
                          api: 'users',
                          inputs: {},
                          onSuccess: {
                            actions: [
                              {
                                type: 'TriggerWorkflow',
                                workflow: 'child',
                                parameters: {},
                                callbacks: {
                                  done: {
                                    actions: [],
                                  },
                                },
                              },
                            ],
                          },
                          onError: {
                            actions: [],
                          },
                          onMessage: {
                            actions: [],
                          },
                        },
                      ],
                    },
                  },
                },
              ],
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
        rules: [noActionReferenceMetadataRule],
      }),
    )

    expect(remainingProblems).toEqual([] satisfies IssueResult[])
  })

  test('should fix dummyEvent across nested custom action events while preserving action and component event definitions', () => {
    const files: ProjectFiles = {
      actions: {
        outerAction: {
          name: 'outerAction',
          version: 2,
          variableArguments: false,
          handler: 'function outerAction() {}',
          events: {
            tick: {
              dummyEvent: { step: 1 },
            },
          },
        },
        innerAction: {
          name: 'innerAction',
          version: 2,
          variableArguments: false,
          handler: 'function innerAction() {}',
          events: {
            done: {
              dummyEvent: 'finished',
            },
          },
        },
      },
      components: {
        myComponent: {
          name: 'myComponent',
          nodes: {},
          events: [{ name: 'completed', dummyEvent: { ok: true } }],
          workflows: {
            run: {
              parameters: [],
              actions: [
                {
                  type: 'Custom',
                  name: 'outerAction',
                  events: {
                    tick: {
                      dummyEvent: { step: 1 },
                      actions: [
                        {
                          type: 'Custom',
                          name: 'innerAction',
                          events: {
                            done: {
                              dummyEvent: null,
                              actions: [
                                {
                                  type: 'TriggerEvent',
                                  event: 'completed',
                                  data: valueFormula(true),
                                },
                              ],
                            },
                          },
                        },
                      ],
                    },
                  },
                },
              ],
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
      rule: noActionReferenceMetadataRule,
      fixType: 'remove-action-reference-metadata',
    })

    expect(fixedFiles).toEqual({
      actions: {
        outerAction: {
          name: 'outerAction',
          version: 2,
          variableArguments: false,
          handler: 'function outerAction() {}',
          events: {
            tick: {
              dummyEvent: { step: 1 },
            },
          },
        },
        innerAction: {
          name: 'innerAction',
          version: 2,
          variableArguments: false,
          handler: 'function innerAction() {}',
          events: {
            done: {
              dummyEvent: 'finished',
            },
          },
        },
      },
      components: {
        myComponent: {
          name: 'myComponent',
          nodes: {},
          events: [{ name: 'completed', dummyEvent: { ok: true } }],
          workflows: {
            run: {
              parameters: [],
              actions: [
                {
                  type: 'Custom',
                  name: 'outerAction',
                  events: {
                    tick: {
                      actions: [
                        {
                          type: 'Custom',
                          name: 'innerAction',
                          events: {
                            done: {
                              actions: [
                                {
                                  type: 'TriggerEvent',
                                  event: 'completed',
                                  data: valueFormula(true),
                                },
                              ],
                            },
                          },
                        },
                      ],
                    },
                  },
                },
              ],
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
        rules: [noActionReferenceMetadataRule],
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
          onLoad: {
            trigger: 'Load',
            actions: [
              {
                type: 'SetVariable',
                variable: 'a',
                data: valueFormula(1),
                arguments: null,
              },
              {
                type: 'SetVariable',
                variable: 'b',
                data: valueFormula(2),
                arguments: null,
              },
            ],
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
      rule: noActionReferenceMetadataRule,
      fixType: 'remove-action-reference-metadata',
      pathsToVisit: [['components', 'myComponent', 'onLoad', 'actions', '0']],
      useExactPaths: true,
    })

    expect(fixedFiles).toEqual({
      components: {
        myComponent: {
          name: 'myComponent',
          nodes: {},
          onLoad: {
            trigger: 'Load',
            actions: [
              {
                type: 'SetVariable',
                variable: 'a',
                data: valueFormula(1),
              },
              {
                type: 'SetVariable',
                variable: 'b',
                data: valueFormula(2),
                arguments: null,
              },
            ],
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
    expect(ISSUE_RULES.includes(noActionReferenceMetadataRule)).toBe(true)

    const responses: FixProblemsResponse[] = []
    await fixProblems(
      {
        id: 'test-fix',
        files: {
          components: {
            myComponent: {
              name: 'myComponent',
              nodes: {},
              onLoad: {
                trigger: 'Load',
                actions: [
                  {
                    type: 'Custom',
                    name: 'myAction',
                    exported: true,
                    handlerRaw: 'function myAction() {}',
                  },
                ],
              },
              formulas: {},
              apis: {},
              attributes: {},
              variables: {},
            },
          },
        },
        fixRule: 'no action reference metadata',
        fixType: 'remove-action-reference-metadata',
      },
      (res) => {
        responses.push(res)
      },
    )

    expect(responses).toEqual([
      {
        id: 'test-fix',
        fixRule: 'no action reference metadata',
        fixType: 'remove-action-reference-metadata',
        fixed: 0,
        total: 1,
        path: undefined,
        nextPath: undefined,
      },
      {
        id: 'test-fix',
        fixRule: 'no action reference metadata',
        fixType: 'remove-action-reference-metadata',
        fixed: 1,
        total: 1,
        path: undefined,
        nextPath: undefined,
      },
      {
        id: 'test-fix',
        fixRule: 'no action reference metadata',
        fixType: 'remove-action-reference-metadata',
        fixed: 1,
        total: 1,
        complete: true,
        patch: {
          components: {
            myComponent: {
              onLoad: {
                actions: {
                  0: {
                    exported: [0, 0, 0],
                    handlerRaw: [0, 0, 0],
                  },
                  _t: 'a',
                },
              },
            },
          },
        },
      },
    ])
  })
})

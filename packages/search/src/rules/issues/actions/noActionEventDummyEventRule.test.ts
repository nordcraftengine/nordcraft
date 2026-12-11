import { valueFormula } from '@nordcraft/core'
import type { ProjectFiles } from '@nordcraft/ssr'
import { describe, expect, test } from 'bun:test'
import { fixProblems } from '../../../fixProblems'
import { fixProject } from '../../../fixProject'
import { searchProject } from '../../../searchProject'
import type { FixProblemsResponse, IssueResult } from '../../../types'
import { ISSUE_RULES } from '../issueRules.index'
import { noActionEventDummyEventRule } from './noActionEventDummyEventRule'

describe('noActionEventDummyEventRule', () => {
  test('should detect custom action event handler with dummyEvent', () => {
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
                          name: 'OpenEyeDropper',
                          events: {
                            change: {
                              actions: [],
                              dummyEvent: '#bababa',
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
              events: [
                {
                  name: 'onPicked',
                  dummyEvent: '#bababa',
                },
              ],
              formulas: {},
              apis: {},
              attributes: {},
              variables: {},
            },
          },
        },
        rules: [noActionEventDummyEventRule],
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
          'events',
          'change',
        ],
        code: 'no action event dummy event',
        category: 'Quality',
        level: 'info',
        info: {
          title: 'Action event has irrelevant dummyEvent',
          description:
            'The **change** event handler on **OpenEyeDropper** has an irrelevant `dummyEvent` property. Dummy events are only used on action definitions and can be safely removed.',
        },
        details: {
          name: 'change',
        },
        fixes: [
          {
            type: 'remove-action-event-dummy-event',
            message: 'Remove dummyEvent property',
            scopes: ['instance', 'component', 'project'],
          },
        ],
      },
    ] satisfies IssueResult[])
  })

  test('should detect falsy dummyEvent values and legacy custom actions without type', () => {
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
        rules: [noActionEventDummyEventRule],
      }),
    )

    expect(problems).toEqual([
      {
        path: [
          'components',
          'myComponent',
          'onLoad',
          'actions',
          '0',
          'events',
          'onInit',
        ],
        code: 'no action event dummy event',
        category: 'Quality',
        level: 'info',
        info: {
          title: 'Action event has irrelevant dummyEvent',
          description:
            'The **onInit** event handler on **observe** has an irrelevant `dummyEvent` property. Dummy events are only used on action definitions and can be safely removed.',
        },
        details: { name: 'onInit' },
        fixes: [
          {
            type: 'remove-action-event-dummy-event',
            message: 'Remove dummyEvent property',
            scopes: ['instance', 'component', 'project'],
          },
        ],
      },
      {
        path: [
          'components',
          'myComponent',
          'onLoad',
          'actions',
          '0',
          'events',
          'onEmpty',
        ],
        code: 'no action event dummy event',
        category: 'Quality',
        level: 'info',
        info: {
          title: 'Action event has irrelevant dummyEvent',
          description:
            'The **onEmpty** event handler on **observe** has an irrelevant `dummyEvent` property. Dummy events are only used on action definitions and can be safely removed.',
        },
        details: { name: 'onEmpty' },
        fixes: [
          {
            type: 'remove-action-event-dummy-event',
            message: 'Remove dummyEvent property',
            scopes: ['instance', 'component', 'project'],
          },
        ],
      },
      {
        path: [
          'components',
          'myComponent',
          'onLoad',
          'actions',
          '0',
          'events',
          'onZero',
        ],
        code: 'no action event dummy event',
        category: 'Quality',
        level: 'info',
        info: {
          title: 'Action event has irrelevant dummyEvent',
          description:
            'The **onZero** event handler on **observe** has an irrelevant `dummyEvent` property. Dummy events are only used on action definitions and can be safely removed.',
        },
        details: { name: 'onZero' },
        fixes: [
          {
            type: 'remove-action-event-dummy-event',
            message: 'Remove dummyEvent property',
            scopes: ['instance', 'component', 'project'],
          },
        ],
      },
      {
        path: [
          'components',
          'myComponent',
          'onLoad',
          'actions',
          '0',
          'events',
          'onFalse',
        ],
        code: 'no action event dummy event',
        category: 'Quality',
        level: 'info',
        info: {
          title: 'Action event has irrelevant dummyEvent',
          description:
            'The **onFalse** event handler on **observe** has an irrelevant `dummyEvent` property. Dummy events are only used on action definitions and can be safely removed.',
        },
        details: { name: 'onFalse' },
        fixes: [
          {
            type: 'remove-action-event-dummy-event',
            message: 'Remove dummyEvent property',
            scopes: ['instance', 'component', 'project'],
          },
        ],
      },
    ] satisfies IssueResult[])
  })

  test('should not report when custom action events have no dummyEvent or for action and component event definitions', () => {
    const problems = Array.from(
      searchProject({
        files: {
          actions: {
            myAction: {
              name: 'myAction',
              version: 2,
              variableArguments: false,
              handler: 'function myAction() {}',
              events: {
                done: {
                  dummyEvent: { ok: true },
                },
              },
            },
          },
          components: {
            myComponent: {
              name: 'myComponent',
              nodes: {},
              events: [{ name: 'changed', dummyEvent: 'value' }],
              workflows: {
                run: {
                  parameters: [],
                  actions: [
                    {
                      type: 'Custom',
                      name: 'myAction',
                      events: {
                        done: {
                          actions: [],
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
        },
        rules: [noActionEventDummyEventRule],
      }),
    )

    expect(problems).toEqual([] satisfies IssueResult[])
  })

  test('should fix all dummyEvent properties across nested action events while preserving definitions and actions', () => {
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
      rule: noActionEventDummyEventRule,
      fixType: 'remove-action-event-dummy-event',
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
        rules: [noActionEventDummyEventRule],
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
                type: 'Custom',
                name: 'myAction',
                events: {
                  first: {
                    actions: [],
                    dummyEvent: 'remove me',
                  },
                  second: {
                    actions: [],
                    dummyEvent: 'keep me',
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
    }

    const fixedFiles = fixProject({
      files,
      rule: noActionEventDummyEventRule,
      fixType: 'remove-action-event-dummy-event',
      pathsToVisit: [
        [
          'components',
          'myComponent',
          'onLoad',
          'actions',
          '0',
          'events',
          'first',
        ],
      ],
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
                type: 'Custom',
                name: 'myAction',
                events: {
                  first: {
                    actions: [],
                  },
                  second: {
                    actions: [],
                    dummyEvent: 'keep me',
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
    } satisfies ProjectFiles)
  })

  test('should be registered in ISSUE_RULES and work through fixProblems', async () => {
    expect(ISSUE_RULES.includes(noActionEventDummyEventRule)).toBe(true)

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
                    events: {
                      done: {
                        actions: [],
                        dummyEvent: { ok: true },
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
        fixRule: 'no action event dummy event',
        fixType: 'remove-action-event-dummy-event',
      },
      (res) => {
        responses.push(res)
      },
    )

    expect(responses).toEqual([
      {
        id: 'test-fix',
        fixRule: 'no action event dummy event',
        fixType: 'remove-action-event-dummy-event',
        fixed: 0,
        total: 1,
        path: undefined,
        nextPath: undefined,
      },
      {
        id: 'test-fix',
        fixRule: 'no action event dummy event',
        fixType: 'remove-action-event-dummy-event',
        fixed: 1,
        total: 1,
        path: undefined,
        nextPath: undefined,
      },
      {
        id: 'test-fix',
        fixRule: 'no action event dummy event',
        fixType: 'remove-action-event-dummy-event',
        fixed: 1,
        total: 1,
        complete: true,
        patch: {
          components: {
            myComponent: {
              onLoad: {
                actions: {
                  0: {
                    events: {
                      done: {
                        dummyEvent: [0, 0, 0],
                      },
                    },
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

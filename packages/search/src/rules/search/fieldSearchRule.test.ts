import type { ProjectFiles } from '@nordcraft/ssr'
import { describe, expect, test } from 'bun:test'
import { searchProject } from '../../searchProject'
import { createFieldSearchRule } from './fieldSearchRule'

describe('fieldSearchRule', () => {
  const files: ProjectFiles = {
    formulas: {},
    components: {
      test: {
        name: 'test',
        nodes: {
          myNode: {
            type: 'element',
            tag: 'div',
            attrs: {
              alt: {
                type: 'and',
                arguments: [
                  {
                    formula: {
                      type: 'function',
                      name: 'myFormula',
                      arguments: [],
                    },
                  },
                ],
              },
            },
            children: [],
            events: {},
          },
        },
        formulas: {
          myFormula: {
            name: 'myFormula',
            formula: {
              type: 'function',
              name: 'myFormula',
              arguments: [],
              '@nordcraft/metadata': {
                comments: {
                  0: {
                    index: 0,
                    text: 'This is a comment',
                  },
                },
              },
            },
          },
        },
        apis: {},
        attributes: {},
        variables: {},
        route: {
          path: [],
          query: {},
        },
        workflows: {},
      },
    },
  }

  test('it should find nodes with programmatic search', () => {
    const results = Array.from(
      searchProject({
        withDetails: false,
        files,
        rules: [
          createFieldSearchRule({
            query: '<formula>name:"myFormula"',
          }),
        ],
      }),
    )

    expect(results).toHaveLength(2)
  })

  test('it should find nodes with programmatic search and empty nodeType', () => {
    const results = Array.from(
      searchProject({
        withDetails: false,
        files,
        rules: [
          createFieldSearchRule({
            query: '<>tag:"div"',
          }),
        ],
      }),
    )

    expect(results).toHaveLength(1)
  })

  test('it should find nodes with plain text search', () => {
    const results = Array.from(
      searchProject({
        withDetails: false,
        files,
        rules: [
          createFieldSearchRule({
            query: 'myForm',
          }),
        ],
      }),
    )

    expect(results).toHaveLength(3)
  })

  test('it should find nodes with plain text search (exact match with quotes)', () => {
    const resultsWithSubstring = Array.from(
      searchProject({
        withDetails: false,
        files,
        rules: [
          createFieldSearchRule({
            query: '"myForm"',
          }),
        ],
      }),
    )
    const resultExactMatch = Array.from(
      searchProject({
        withDetails: false,
        files,
        rules: [
          createFieldSearchRule({
            query: '"myFormula"',
          }),
        ],
      }),
    )

    expect(resultsWithSubstring).toHaveLength(0)
    expect(resultExactMatch).toHaveLength(3)
  })

  test('it should find nodes with regex in programmatic search', () => {
    const results = Array.from(
      searchProject({
        withDetails: false,
        files,
        rules: [
          createFieldSearchRule({
            query: '<>tag:"div" attrs.alt.arguments.0.formula.name:"/my.*/"',
          }),
        ],
      }),
    )

    expect(results).toHaveLength(1)
    expect(results[0].path).toEqual(['components', 'test', 'nodes', 'myNode'])
  })

  test('it should find path formulas with array match (Variable,my-var)', () => {
    const _files = {
      components: {
        test: {
          name: 'test',
          nodes: {},
          formulas: {
            myFormula: {
              name: 'myFormula',
              formula: {
                type: 'path',
                path: ['Variables', 'my-var', 'field'],
              } as any,
            },
          },
          apis: {},
          attributes: {},
          variables: {},
        },
      },
    } as any
    const results1 = Array.from(
      searchProject({
        withDetails: true,
        files: _files,
        rules: [
          createFieldSearchRule({
            // Should work with or without whitespace after the comma
            query: 'Variables, my-var',
          }),
        ],
      }),
    )
    const results2 = Array.from(
      searchProject({
        withDetails: true,
        files: _files,
        rules: [
          createFieldSearchRule({
            query: 'Variables,my-var',
          }),
        ],
      }),
    )

    expect(results1).toHaveLength(1)
    expect(results1[0].path).toEqual([
      'components',
      'test',
      'formulas',
      'myFormula',
      'formula',
    ])
    expect(results2).toHaveLength(1)
    expect(results2[0].path).toEqual([
      'components',
      'test',
      'formulas',
      'myFormula',
      'formula',
    ])
  })

  test('it should find nodes with plain text search (includes)', () => {
    const results = Array.from(
      searchProject({
        files,
        rules: [
          createFieldSearchRule({
            query: 'formula',
          }),
        ],
      }),
    )

    expect(results).toHaveLength(3)
  })

  test('it should find nodes with case-sensitive regex', () => {
    const results = Array.from(
      searchProject({
        files,
        rules: [
          createFieldSearchRule({
            query: '/myFormula/',
          }),
        ],
      }),
    )

    expect(results).toHaveLength(3)

    const results2 = Array.from(
      searchProject({
        files,
        rules: [
          createFieldSearchRule({
            query: '/myformula/',
          }),
        ],
      }),
    )
    expect(results2).toHaveLength(0)
  })

  test('it should find nodes with complex object fields', () => {
    const results = Array.from(
      searchProject({
        files,
        rules: [
          createFieldSearchRule({
            query: '<formula>@nordcraft/metadata.comments.0.text:comment',
          }),
        ],
      }),
    )

    expect(results).toHaveLength(3)
    expect(results[0].path).toEqual([
      'components',
      'test',
      'formulas',
      'myFormula',
      'formula',
    ])
  })

  test('it should find nodes with complex object exact match', () => {
    const results = Array.from(
      searchProject({
        files,
        rules: [
          createFieldSearchRule({
            query:
              '<formula>@nordcraft/metadata.comments.0.text:"This is a comment"',
          }),
        ],
      }),
    )

    expect(results).toHaveLength(1)
    expect(results[0].path).toEqual([
      'components',
      'test',
      'formulas',
      'myFormula',
      'formula',
    ])
  })

  test('it has details when withDetails is true', () => {
    const results = Array.from(
      searchProject({
        withDetails: true,
        files,
        rules: [
          createFieldSearchRule({
            query: 'Form',
          }),
        ],
      }),
    )

    expect(results).toHaveLength(3)
    expect(results[1].details.context).toEqual({
      before: 'my',
      matched: 'Form',
      after: 'ula',
    })
    expect(results[1].details.field).toEqual('name')
  })

  test('it should not report from skipped fields', () => {
    const filesWithChildren: ProjectFiles = {
      ...files,
      components: {
        test: {
          ...files.components.test,
          name: 'test',
          nodes: {
            ...files.components.test?.nodes,
            myNode: {
              ...files.components.test?.nodes?.myNode,
              children: ['_xyz_'],
              attrs: {},
              events: {},
              tag: 'div',
              type: 'element',
              classes: {
                myClass: {},
              },
            },
          },
        },
      },
    }
    const results = Array.from(
      searchProject({
        withDetails: true,
        files: filesWithChildren as any,
        rules: [
          createFieldSearchRule({
            query: 'xyz',
            skippedFields: {
              'component-node': ['children'],
            },
          }),
        ],
      }),
    )
    expect(results).toBeEmpty()
  })

  test('regex "value.*person" search should match combined from key and values', () => {
    const filesWithCombinedField: ProjectFiles = {
      ...files,
      components: {
        test: {
          ...files.components.test,
          name: 'test',
          nodes: {
            ...files.components.test?.nodes,
            myNode: {
              ...files.components.test?.nodes?.myNode,
              type: 'element',
              tag: 'img',
              attrs: {
                alt: {
                  type: 'value',
                  value: 'a person',
                },
              },
              events: {},
              children: [],
            },
          },
        },
      },
    }
    const results = Array.from(
      searchProject({
        withDetails: true,
        files: filesWithCombinedField as any,
        rules: [
          createFieldSearchRule({
            query: '/value.*person/',
          }),
        ],
      }),
    )

    expect(results).toHaveLength(1)
    expect(results[0].path).toEqual([
      'components',
      'test',
      'nodes',
      'myNode',
      'attrs',
      'alt',
    ])
  })

  test('match on a key should append the value to the context "after" field', () => {
    const filesWithCombinedField: ProjectFiles = {
      ...files,
      components: {
        test: {
          ...files.components.test,
          name: 'test',
          nodes: {
            ...files.components.test?.nodes,
            myNode: {
              ...files.components.test?.nodes?.myNode,
              type: 'element',
              tag: 'img',
              events: {},
              children: [],
              attrs: {},
              style: {
                'background:': 'var(--dark-blue)',
              },
            },
          },
        },
      },
    }
    const results = Array.from(
      searchProject({
        withDetails: true,
        files: filesWithCombinedField as any,
        rules: [
          createFieldSearchRule({
            query: '/ag/',
          }),
        ],
      }),
    )

    expect(results).toHaveLength(1)
    expect(results[0].details.nodeType).toBe('component-node')
    expect(results[0].details.field).toBe('tag')
    expect(results[0].details.context).toEqual({
      before: 't',
      matched: 'ag',
      after: ': img',
    })
  })

  test('it should find test scenarios by name, component, and mock attributes', () => {
    const filesWithScenario: ProjectFiles = {
      formulas: {},
      components: {
        UserProfile: {
          name: 'UserProfile',
          nodes: {},
          formulas: {},
          apis: {},
          attributes: {},
          variables: {},
          route: {
            path: [],
            query: {},
          },
          workflows: {},
          meta: {
            testScenarios: {
              adminUser: {
                attributes: {
                  role: 'admin',
                },
                variables: {
                  loginCount: 5,
                },
              },
            },
          },
        },
      },
    }

    const byName = Array.from(
      searchProject({
        withDetails: true,
        files: filesWithScenario,
        rules: [
          createFieldSearchRule({
            query: '<component-test-scenario>name:"adminUser"',
          }),
        ],
      }),
    )
    expect(byName).toHaveLength(1)
    expect(byName[0].path).toEqual([
      'components',
      'UserProfile',
      'meta',
      'testScenarios',
      'adminUser',
    ])
    expect(byName[0].details.field).toBe('name')

    const byComponent = Array.from(
      searchProject({
        withDetails: true,
        files: filesWithScenario,
        rules: [
          createFieldSearchRule({
            query: '<component-test-scenario>component:"UserProfile"',
          }),
        ],
      }),
    )
    expect(byComponent).toHaveLength(1)

    const byAttribute = Array.from(
      searchProject({
        withDetails: true,
        files: filesWithScenario,
        rules: [
          createFieldSearchRule({
            query: '<component-test-scenario>attributes.role:"admin"',
          }),
        ],
      }),
    )
    expect(byAttribute).toHaveLength(1)

    const plainTextName = Array.from(
      searchProject({
        withDetails: true,
        files: filesWithScenario,
        rules: [
          createFieldSearchRule({
            query: 'adminUser',
          }),
        ],
      }),
    )
    expect(plainTextName).toHaveLength(1)
    expect(plainTextName[0].details.nodeType).toBe('component-test-scenario')

    const plainTextValue = Array.from(
      searchProject({
        withDetails: true,
        files: filesWithScenario,
        rules: [
          createFieldSearchRule({
            query: 'admin',
          }),
        ],
      }),
    )
    expect(
      plainTextValue.some(
        (r) => r.details.nodeType === 'component-test-scenario',
      ),
    ).toBe(true)
  })

  test('it should find components by meta description', () => {
    const filesWithMeta: ProjectFiles = {
      formulas: {},
      components: {
        ProfileCard: {
          name: 'ProfileCard',
          nodes: {},
          formulas: {},
          apis: {},
          attributes: {},
          variables: {},
          route: {
            path: [],
            query: {},
          },
          workflows: {},
          meta: {
            description: 'Displays a user avatar and profile details',
          },
        },
      },
    }

    const results = Array.from(
      searchProject({
        withDetails: true,
        files: filesWithMeta,
        rules: [
          createFieldSearchRule({
            query:
              '<component>meta.description:"Displays a user avatar and profile details"',
          }),
        ],
      }),
    )
    expect(results).toHaveLength(1)
    expect(results[0].path).toEqual(['components', 'ProfileCard'])
  })

  describe('project instructions', () => {
    const filesWithInstructions: ProjectFiles = {
      components: {},
      formulas: {},
      instructions: {
        AGENTS: {
          description: 'Project conventions',
          mode: 'always',
          content: '# Conventions\nUse kebab-case for page routes.',
        },
        'brand-voice': {
          description: 'Tone and wording rules for user-facing copy',
          mode: 'onDemand',
          agents: ['build'],
          content: 'Write in a friendly tone.',
        },
        old: {
          description: 'Outdated notes',
          mode: 'never',
          content: 'Ignore this.',
        },
      },
    }

    const search = (query: string) =>
      Array.from(
        searchProject({
          withDetails: true,
          files: filesWithInstructions,
          rules: [createFieldSearchRule({ query })],
        }),
      )

    test('it should find text in instruction content', () => {
      expect(search('kebab')).toEqual([
        {
          path: ['instructions', 'AGENTS'],
          details: {
            context: {
              before: '# Conventions\nUse ',
              matched: 'kebab',
              after: '-case for page routes.',
            },
            field: 'content',
            nodeType: 'project-instruction',
          },
        },
      ])
    })

    test('it should find text in instruction description', () => {
      expect(search('wording')).toEqual([
        {
          path: ['instructions', 'brand-voice'],
          details: {
            context: {
              before: 'Tone and ',
              matched: 'wording',
              after: ' rules for user-facing copy',
            },
            field: 'description',
            nodeType: 'project-instruction',
          },
        },
      ])
    })

    test('it should find an instruction by its name', () => {
      expect(search('brand-voice')).toEqual([
        {
          path: ['instructions', 'brand-voice'],
          details: {
            context: { before: '', matched: 'brand-voice', after: '' },
            field: 'name',
            nodeType: 'project-instruction',
          },
        },
      ])
    })

    test('it should skip empty instruction entries', () => {
      expect(
        Array.from(
          searchProject({
            withDetails: true,
            files: {
              components: {},
              instructions: {
                AGENTS: {
                  description: 'Project conventions',
                  mode: 'always',
                  content: 'Use kebab-case for page routes.',
                },
                removed: null,
                missing: undefined,
              },
            },
            rules: [createFieldSearchRule({ query: 'kebab' })],
          }),
        ),
      ).toEqual([
        {
          path: ['instructions', 'AGENTS'],
          details: {
            context: {
              before: 'Use ',
              matched: 'kebab',
              after: '-case for page routes.',
            },
            field: 'content',
            nodeType: 'project-instruction',
          },
        },
      ])
    })

    test('it should find instructions with programmatic search', () => {
      expect(search('<project-instruction>mode:"never"')).toEqual([
        {
          path: ['instructions', 'old'],
          details: {
            context: { before: '', matched: 'never', after: '' },
            field: 'mode',
            nodeType: 'project-instruction',
          },
        },
      ])
    })
  })
})

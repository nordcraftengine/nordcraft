import type { Component } from '@nordcraft/core'
import { pathFormula, valueFormula } from '@nordcraft/core'
import type { ProjectFiles } from '@nordcraft/ssr'
import { describe, expect, test } from 'bun:test'
import { fixProject } from '../../../fixProject'
import { searchProject } from '../../../searchProject'
import { noReferenceApiSerializedHeaderRule } from './noReferenceApiSerializedHeaderRule'

const createFiles = (component: Component): ProjectFiles => ({
  components: {
    [component.name]: component,
  },
  formulas: {},
})

describe('noReferenceApiSerializedHeaderRule', () => {
  test('does not report legacy v1 APIs', () => {
    const problems = Array.from(
      searchProject({
        files: createFiles({
          name: 'test',
          nodes: {},
          formulas: {},
          attributes: {},
          variables: {},
          apis: {
            legacyApi: {
              name: 'legacyApi',
              type: 'REST',
              autoFetch: valueFormula(true),
              onCompleted: null,
              onFailed: null,
            },
          },
        }),
        rules: [noReferenceApiSerializedHeaderRule],
      }),
    )

    expect(problems).toEqual([])
  })

  test('does not report when SSR is disabled or autoFetch is disabled', () => {
    const problems = Array.from(
      searchProject({
        files: createFiles({
          name: 'test',
          nodes: {},
          formulas: {},
          attributes: {},
          variables: {},
          apis: {
            ssrDisabled: {
              name: 'ssrDisabled',
              type: 'http',
              version: 2,
              autoFetch: valueFormula(true),
              inputs: {},
              server: {
                ssr: {
                  enabled: { formula: valueFormula(false) },
                  serializedHeaders: ['x-unused'],
                },
              },
            },
            autoFetchDisabled: {
              name: 'autoFetchDisabled',
              type: 'http',
              version: 2,
              autoFetch: valueFormula(false),
              inputs: {},
              server: {
                ssr: {
                  enabled: { formula: valueFormula(true) },
                  serializedHeaders: ['x-unused'],
                },
              },
            },
          },
        }),
        rules: [noReferenceApiSerializedHeaderRule],
      }),
    )

    expect(problems).toEqual([])
  })

  test('does not report when serializedHeaders is an empty array', () => {
    const problems = Array.from(
      searchProject({
        files: createFiles({
          name: 'test',
          nodes: {},
          formulas: {},
          attributes: {},
          variables: {},
          apis: {
            myApi: {
              name: 'myApi',
              type: 'http',
              version: 2,
              autoFetch: valueFormula(true),
              inputs: {},
              server: {
                ssr: {
                  enabled: { formula: valueFormula(true) },
                  serializedHeaders: [],
                },
              },
            },
          },
        }),
        rules: [noReferenceApiSerializedHeaderRule],
      }),
    )

    expect(problems).toEqual([])
  })

  test('does not report when all included headers are referenced case-insensitively', () => {
    const problems = Array.from(
      searchProject({
        files: createFiles({
          name: 'test',
          nodes: {
            root: {
              type: 'text',
              value: pathFormula([
                'Apis',
                'myApi',
                'response',
                'headers',
                'x-total-count',
              ]),
            },
          },
          formulas: {},
          attributes: {},
          variables: {},
          apis: {
            myApi: {
              name: 'myApi',
              type: 'http',
              version: 2,
              autoFetch: valueFormula(true),
              inputs: {},
              server: {
                ssr: {
                  enabled: { formula: valueFormula(true) },
                  serializedHeaders: ['X-Total-Count'],
                },
              },
            },
          },
        }),
        rules: [noReferenceApiSerializedHeaderRule],
      }),
    )

    expect(problems).toEqual([])
  })

  test('does not report when header is referenced via Event.headers in onCompleted', () => {
    const problems = Array.from(
      searchProject({
        files: createFiles({
          name: 'test',
          nodes: {},
          formulas: {},
          attributes: {},
          variables: {},
          apis: {
            myApi: {
              name: 'myApi',
              type: 'http',
              version: 2,
              autoFetch: valueFormula(true),
              inputs: {},
              server: {
                ssr: {
                  enabled: { formula: valueFormula(true) },
                  serializedHeaders: ['x-request-id'],
                },
              },
              client: {
                onCompleted: {
                  trigger: 'Success',
                  actions: [
                    {
                      type: 'SetVariable',
                      variable: 'reqId',
                      data: pathFormula(['Event', 'headers', 'x-request-id']),
                    },
                  ],
                },
              },
            },
          },
        }),
        rules: [noReferenceApiSerializedHeaderRule],
      }),
    )

    expect(problems).toEqual([])
  })

  test('does not report when the entire headers object is referenced', () => {
    const problems = Array.from(
      searchProject({
        files: createFiles({
          name: 'test',
          nodes: {
            root: {
              type: 'text',
              value: pathFormula(['Apis', 'myApi', 'response', 'headers']),
            },
          },
          formulas: {},
          attributes: {},
          variables: {},
          apis: {
            myApi: {
              name: 'myApi',
              type: 'http',
              version: 2,
              autoFetch: valueFormula(true),
              inputs: {},
              server: {
                ssr: {
                  enabled: { formula: valueFormula(true) },
                  serializedHeaders: ['x-a', 'x-b'],
                },
              },
            },
          },
        }),
        rules: [noReferenceApiSerializedHeaderRule],
      }),
    )

    expect(problems).toEqual([])
  })

  test('reports unreferenced headers in serializedHeaders and fixes by keeping only referenced headers', () => {
    const files = createFiles({
      name: 'test',
      nodes: {
        root: {
          type: 'text',
          value: pathFormula([
            'Apis',
            'myApi',
            'response',
            'headers',
            'x-total-count',
          ]),
        },
      },
      formulas: {},
      attributes: {},
      variables: {},
      apis: {
        myApi: {
          name: 'myApi',
          type: 'http',
          version: 2,
          autoFetch: valueFormula(true),
          inputs: {},
          server: {
            ssr: {
              enabled: { formula: valueFormula(true) },
              serializedHeaders: ['x-total-count', 'x-unused', 'etag'],
            },
          },
        },
      },
    })

    const problems = Array.from(
      searchProject({
        files,
        rules: [noReferenceApiSerializedHeaderRule],
      }),
    )

    expect(problems).toEqual([
      {
        path: ['components', 'test', 'apis', 'myApi'],
        code: 'no-reference api serialized header',
        category: 'No References',
        level: 'warning',
        details: {
          api: 'myApi',
          headers: ['x-unused', 'etag'],
        },
        fixes: ['remove-unused-api-serialized-headers'],
        info: {
          title: 'Unused serialized API headers',
          description:
            'The API **myApi** serializes response headers (**x-unused**, **etag**) during SSR that are never referenced. Consider removing them to reduce serialized page state.',
        },
      },
    ])

    const fixedFiles = fixProject({
      files,
      rule: noReferenceApiSerializedHeaderRule,
      fixType: 'remove-unused-api-serialized-headers',
    })

    expect(fixedFiles.components.test?.apis).toEqual({
      myApi: {
        name: 'myApi',
        type: 'http',
        version: 2,
        autoFetch: valueFormula(true),
        inputs: {},
        server: {
          ssr: {
            enabled: { formula: valueFormula(true) },
            serializedHeaders: ['x-total-count'],
          },
        },
      },
    })
  })

  test('does not treat references inside isError or redirectRules as requiring SSR serialization', () => {
    const files = createFiles({
      name: 'test',
      nodes: {},
      formulas: {},
      attributes: {},
      variables: {},
      apis: {
        myApi: {
          name: 'myApi',
          type: 'http',
          version: 2,
          autoFetch: valueFormula(true),
          inputs: {},
          isError: {
            formula: pathFormula([
              'Apis',
              'myApi',
              'response',
              'headers',
              'x-error-flag',
            ]),
          },
          redirectRules: {
            rule1: {
              index: 0,
              formula: pathFormula([
                'Apis',
                'myApi',
                'response',
                'headers',
                'x-redirect-to',
              ]),
            },
          },
          server: {
            ssr: {
              enabled: { formula: valueFormula(true) },
              serializedHeaders: ['x-error-flag', 'x-redirect-to'],
            },
          },
        },
      },
    })

    const problems = Array.from(
      searchProject({
        files,
        rules: [noReferenceApiSerializedHeaderRule],
      }),
    )

    expect(problems).toEqual([
      {
        path: ['components', 'test', 'apis', 'myApi'],
        code: 'no-reference api serialized header',
        category: 'No References',
        level: 'warning',
        details: {
          api: 'myApi',
          headers: ['x-error-flag', 'x-redirect-to'],
        },
        fixes: ['remove-unused-api-serialized-headers'],
        info: {
          title: 'Unused serialized API headers',
          description:
            'The API **myApi** serializes response headers (**x-error-flag**, **x-redirect-to**) during SSR that are never referenced. Consider removing them to reduce serialized page state.',
        },
      },
    ])
  })

  test('reports legacy SSR API without serializedHeaders when no headers are referenced and fixes to []', () => {
    const files = createFiles({
      name: 'test',
      nodes: {
        root: {
          type: 'text',
          value: pathFormula(['Apis', 'myApi', 'data', 'title']),
        },
      },
      formulas: {},
      attributes: {},
      variables: {},
      apis: {
        myApi: {
          name: 'myApi',
          type: 'http',
          version: 2,
          autoFetch: valueFormula(true),
          inputs: {},
          server: {
            ssr: {
              enabled: { formula: valueFormula(true) },
            },
          },
        },
      },
    })

    const problems = Array.from(
      searchProject({
        files,
        rules: [noReferenceApiSerializedHeaderRule],
      }),
    )

    expect(problems).toEqual([
      {
        path: ['components', 'test', 'apis', 'myApi'],
        code: 'no-reference api serialized header',
        category: 'No References',
        level: 'warning',
        details: {
          api: 'myApi',
        },
        fixes: ['remove-unused-api-serialized-headers'],
        info: {
          title: 'Unused serialized API headers',
          description:
            'The API **myApi** serializes all response headers during SSR, but no response headers are referenced. Consider omitting unreferenced headers to reduce serialized page state.',
        },
      },
    ])

    const fixedFiles = fixProject({
      files,
      rule: noReferenceApiSerializedHeaderRule,
      fixType: 'remove-unused-api-serialized-headers',
    })

    expect(fixedFiles.components.test?.apis).toEqual({
      myApi: {
        name: 'myApi',
        type: 'http',
        version: 2,
        autoFetch: valueFormula(true),
        inputs: {},
        server: {
          ssr: {
            enabled: { formula: valueFormula(true) },
            serializedHeaders: [],
          },
        },
      },
    })
  })

  test('reports legacy SSR API without serializedHeaders when only specific headers are referenced and fixes to those headers', () => {
    const files = createFiles({
      name: 'test',
      nodes: {
        root: {
          type: 'text',
          value: pathFormula([
            'Apis',
            'myApi',
            'response',
            'headers',
            'x-total-count',
          ]),
        },
      },
      formulas: {},
      attributes: {},
      variables: {},
      apis: {
        myApi: {
          name: 'myApi',
          type: 'http',
          version: 2,
          autoFetch: valueFormula(true),
          inputs: {},
          server: {
            ssr: {
              enabled: { formula: valueFormula(true) },
            },
          },
        },
      },
    })

    const problems = Array.from(
      searchProject({
        files,
        rules: [noReferenceApiSerializedHeaderRule],
      }),
    )

    expect(problems).toEqual([
      {
        path: ['components', 'test', 'apis', 'myApi'],
        code: 'no-reference api serialized header',
        category: 'No References',
        level: 'warning',
        details: {
          api: 'myApi',
        },
        fixes: ['remove-unused-api-serialized-headers'],
        info: {
          title: 'Unused serialized API headers',
          description:
            'The API **myApi** serializes all response headers during SSR, but only **x-total-count** is referenced. Consider restricting serialized headers to only referenced headers.',
        },
      },
    ])

    const fixedFiles = fixProject({
      files,
      rule: noReferenceApiSerializedHeaderRule,
      fixType: 'remove-unused-api-serialized-headers',
    })

    expect(fixedFiles.components.test?.apis).toEqual({
      myApi: {
        name: 'myApi',
        type: 'http',
        version: 2,
        autoFetch: valueFormula(true),
        inputs: {},
        server: {
          ssr: {
            enabled: { formula: valueFormula(true) },
            serializedHeaders: ['x-total-count'],
          },
        },
      },
    })
  })
})

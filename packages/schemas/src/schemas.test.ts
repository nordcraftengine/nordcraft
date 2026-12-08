import { describe, expect, test } from 'bun:test'
import * as v from 'valibot'
import { ActionModelSchema } from './action-schema'
import { ComponentAPISchema } from './api-schema'
import {
  ComponentMetaSchema,
  ComponentSchema,
  PageSchema,
  ShallowComponentSchema,
  TestScenarioSchema,
} from './component-schema'
import { FormulaSchema } from './formula-schema'
import { RouteSchema } from './route-schema'
import { record } from './valibot-schemas'

describe('component schemas with valibot', () => {
  describe('record helper', () => {
    const stringRecord = record(v.string(), v.number())

    test('accepts valid record objects', () => {
      const result = v.safeParse(stringRecord, { a: 1, b: 2 })
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.output).toEqual({ a: 1, b: 2 })
      }
    })

    test('accepts empty object', () => {
      const result = v.safeParse(stringRecord, {})
      expect(result.success).toBe(true)
    })

    test('rejects arrays', () => {
      const result = v.safeParse(stringRecord, [1, 2])
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.issues[0].expected).toBe('Object')
        expect(result.issues[0].received).toBe('Array')
      }
    })

    test('rejects non-objects', () => {
      expect(v.safeParse(stringRecord, 'not an object').success).toBe(false)
      expect(v.safeParse(stringRecord, 123).success).toBe(false)
      expect(v.safeParse(stringRecord, null).success).toBe(false)
    })
  })

  describe('FormulaSchema', () => {
    test('validates value formula', () => {
      const result = v.safeParse(FormulaSchema, {
        type: 'value',
        value: 'hello',
      })
      expect(result.success).toBe(true)
    })

    test('validates path formula', () => {
      const result = v.safeParse(FormulaSchema, {
        type: 'path',
        path: ['variables', 'myVar'],
      })
      expect(result.success).toBe(true)
    })

    test('validates array formula', () => {
      const result = v.safeParse(FormulaSchema, {
        type: 'array',
        arguments: [
          { formula: { type: 'value', value: 1 } },
          { formula: { type: 'value', value: 2 } },
        ],
      })
      expect(result.success).toBe(true)
    })

    test('validates object formula', () => {
      const result = v.safeParse(FormulaSchema, {
        type: 'object',
        arguments: [
          { name: 'title', formula: { type: 'value', value: 'Test' } },
        ],
      })
      expect(result.success).toBe(true)
    })

    test('validates switch formula', () => {
      const result = v.safeParse(FormulaSchema, {
        type: 'switch',
        cases: [
          {
            condition: { type: 'value', value: true },
            formula: { type: 'value', value: 'yes' },
          },
        ],
        default: { type: 'value', value: 'no' },
      })
      expect(result.success).toBe(true)
    })
  })

  describe('ActionModelSchema', () => {
    test('validates SetVariable action', () => {
      const result = v.safeParse(ActionModelSchema, {
        type: 'SetVariable',
        variable: 'counter',
        data: { type: 'value', value: 1 },
      })
      expect(result.success).toBe(true)
    })

    test('validates TriggerEvent action', () => {
      const result = v.safeParse(ActionModelSchema, {
        type: 'TriggerEvent',
        event: 'clicked',
        data: { type: 'value', value: null },
      })
      expect(result.success).toBe(true)
    })

    test('validates Switch action with recursive actions', () => {
      const result = v.safeParse(ActionModelSchema, {
        type: 'Switch',
        cases: [
          {
            condition: { type: 'value', value: true },
            actions: [
              {
                type: 'SetVariable',
                variable: 'counter',
                data: { type: 'value', value: 2 },
              },
            ],
          },
        ],
      })
      expect(result.success).toBe(true)
    })
  })

  describe('ComponentSchema and ShallowComponentSchema', () => {
    const validComponent = {
      name: 'MyComponent',
      nodes: {
        root: {
          type: 'element',
          tag: 'div',
          attrs: {},
          style: {},
          children: [],
          events: {},
          classes: {},
        },
      },
      variables: {},
      formulas: {},
      workflows: {},
      apis: {},
      attributes: {},
    }

    test('validates a complete component', () => {
      expect(v.safeParse(ComponentSchema, validComponent).success).toBe(true)
    })

    test('validates page schema', () => {
      const validPage = {
        ...validComponent,
        route: {
          path: [],
          query: {},
        },
      }
      expect(v.safeParse(PageSchema, validPage).success).toBe(true)
    })

    test('validates shallow component schema', () => {
      expect(v.safeParse(ShallowComponentSchema, validComponent).success).toBe(
        true,
      )
    })

    test('rejects component where nodes is an array', () => {
      const invalid = {
        ...validComponent,
        nodes: [],
      }
      const shallowResult = v.safeParse(ShallowComponentSchema, invalid)
      expect(shallowResult.success).toBe(false)
      if (!shallowResult.success) {
        expect(shallowResult.issues[0].path?.[0]).toMatchObject({
          key: 'nodes',
        })
      }
    })

    test('rejects component where name is not a string', () => {
      const invalid = {
        ...validComponent,
        name: 123,
      }
      const result = v.safeParse(ComponentSchema, invalid)
      expect(result.success).toBe(false)
    })
  })

  describe('ComponentAPISchema', () => {
    test('validates api request', () => {
      const api = {
        version: 2,
        name: 'getUser',
        type: 'http',
        inputs: {},
      }
      expect(v.safeParse(ComponentAPISchema, api).success).toBe(true)
    })

    test('validates api request with empty server.ssr.serializedHeaders', () => {
      const api = {
        version: 2 as const,
        name: 'getUser',
        type: 'http' as const,
        inputs: {},
        server: {
          ssr: {
            enabled: { formula: { type: 'value' as const, value: true } },
            serializedHeaders: [] as string[],
          },
        },
      }
      expect(v.safeParse(ComponentAPISchema, api)).toEqual({
        typed: true,
        success: true,
        output: api,
        issues: undefined,
      })
    })

    test('validates api request with allowlisted server.ssr.serializedHeaders', () => {
      const api = {
        version: 2 as const,
        name: 'getUser',
        type: 'http' as const,
        inputs: {},
        server: {
          ssr: {
            enabled: { formula: { type: 'value' as const, value: true } },
            serializedHeaders: ['x-total-count', 'content-type'],
          },
        },
      }
      expect(v.safeParse(ComponentAPISchema, api)).toEqual({
        typed: true,
        success: true,
        output: api,
        issues: undefined,
      })
    })

    test('rejects non-string entries in server.ssr.serializedHeaders', () => {
      const api = {
        version: 2,
        name: 'getUser',
        type: 'http',
        inputs: {},
        server: {
          ssr: {
            enabled: { formula: { type: 'value', value: true } },
            serializedHeaders: [123],
          },
        },
      }
      expect(v.safeParse(ComponentAPISchema, api).success).toBe(false)
    })
  })

  describe('RouteSchema', () => {
    test('validates valid route', () => {
      const route = {
        path: [
          { type: 'static', name: 'users' },
          { type: 'param', name: 'id', testValue: '123' },
        ],
        query: {
          tab: {
            name: 'tab',
            testValue: 'profile',
          },
        },
      }
      expect(v.safeParse(RouteSchema, route).success).toBe(true)
    })
  })

  describe('TestScenarioSchema and ComponentMetaSchema', () => {
    test('validates a complete test scenario', () => {
      const scenario = {
        isDefault: true,
        attributes: {
          theme: 'dark',
          count: 42,
        },
        variables: {
          user: { name: 'Alice' },
        },
        apis: {
          getUser: {
            data: { id: '1' },
            isLoading: false,
            error: null,
            response: {
              status: 200,
              headers: { 'content-type': 'application/json' },
            },
            inputs: { userId: '1' },
          },
        },
        path: {
          id: '123',
        },
        query: {
          tab: 'details',
        },
        contexts: {
          AuthProvider: 'loggedIn',
        },
        '@nordcraft/metadata': {
          comments: null,
        },
      }
      expect(v.safeParse(TestScenarioSchema, scenario).success).toBe(true)
    })

    test('validates an empty test scenario', () => {
      expect(v.safeParse(TestScenarioSchema, {}).success).toBe(true)
    })

    test('rejects a test scenario with invalid isDefault type', () => {
      const invalid = {
        isDefault: 'not-a-boolean',
      }
      expect(v.safeParse(TestScenarioSchema, invalid).success).toBe(false)
    })

    test('validates component metadata with description, tags, and scenarios', () => {
      const meta = {
        description: 'A button component with variant states',
        tags: ['ui', 'button'],
        testScenarios: {
          primary: {
            isDefault: true,
            attributes: { variant: 'primary' },
          },
          secondary: {
            attributes: { variant: 'secondary' },
          },
        },
      }
      const result = v.safeParse(ComponentMetaSchema, meta)
      expect(result).toEqual({
        typed: true,
        success: true,
        output: meta,
        issues: undefined,
      })
    })

    test('rejects invalid tags in ComponentMetaSchema', () => {
      expect(
        v.safeParse(ComponentMetaSchema, {
          tags: [123],
        }).success,
      ).toBe(false)
      expect(
        v.safeParse(ComponentMetaSchema, {
          tags: [null],
        }).success,
      ).toBe(false)
    })

    test('validates component with meta in ComponentSchema', () => {
      const component = {
        name: 'MyComponent',
        nodes: {},
        attributes: {},
        variables: {},
        formulas: {},
        workflows: {},
        apis: {},
        meta: {
          description: 'A component description',
          tags: ['profile'],
          testScenarios: {
            default: {
              isDefault: true,
              attributes: { title: 'Test' },
            },
          },
        },
      }
      const result = v.safeParse(ComponentSchema, component)
      expect(result).toEqual({
        typed: true,
        success: true,
        output: component,
        issues: undefined,
      })
    })

    test('validates and preserves tags in ShallowComponentSchema', () => {
      const component = {
        name: 'MyShallowComponent',
        nodes: {},
        attributes: {},
        variables: {},
        formulas: {},
        workflows: {},
        apis: {},
        meta: {
          description: 'A shallow component description',
          tags: ['card', 'layout'],
          testScenarios: {
            default: {
              isDefault: true,
            },
          },
        },
      }
      const result = v.safeParse(ShallowComponentSchema, component)
      expect(result).toEqual({
        typed: true,
        success: true,
        output: component,
        issues: undefined,
      })
      expect(
        v.safeParse(ShallowComponentSchema, {
          ...component,
          meta: { tags: [123] },
        }).success,
      ).toBe(false)
    })
  })
})

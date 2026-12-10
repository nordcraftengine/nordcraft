import type {
  Component,
  ComponentData,
  Nullable,
  TestScenario,
} from '@nordcraft/core'
import { valueFormula } from '@nordcraft/core'
import { beforeEach, describe, expect, mock, test } from 'bun:test'
import '../happydom'
import type { Signal } from '../signal/signal'
import { signal } from '../signal/signal'
import type { Location } from '../types'
import { EMPTY_COMPONENT_DATA } from './componentData'
import { env } from './global'
import { applyPreviewState, applyTemporaryPreviewState } from './previewState'

describe('applyPreviewState', () => {
  beforeEach(() => {
    window.toddle = {
      ...window.toddle,
      locationSignal: signal<any>({
        path: '/',
        route: { path: [], query: {} },
        params: {},
        query: {},
      }),
    }
  })

  test('applies attribute and variable overrides to component dataSignal', () => {
    const component: Component = {
      name: 'Counter',
      attributes: {
        title: { name: 'title', testValue: 'Default Title' },
        initialCount: { name: 'initialCount', testValue: 0 },
      },
      variables: {
        count: {
          initialValue: valueFormula(10),
        },
      },
      nodes: {},
    }

    const dataSignal = signal<ComponentData>({
      ...EMPTY_COMPONENT_DATA,
      Attributes: { title: 'Default Title', initialCount: 0 },
      Variables: { count: 10 },
    })

    const syncOverlayRects = mock(() => {})

    applyPreviewState({
      overrides: {
        attributes: { title: 'Overridden Title' },
        variables: { count: 99 },
      },
      component,
      dataSignal,
      ctx: null,
      env,
      syncOverlayRects,
    })

    expect(dataSignal.get().Attributes).toEqual({
      title: 'Overridden Title',
      initialCount: 0,
    })
    expect(dataSignal.get().Variables).toEqual({
      count: 99,
    })
    expect(syncOverlayRects).toHaveBeenCalledTimes(1)
  })

  test('restores default attribute and variable values when overrides are cleared with null', () => {
    const component: Component = {
      name: 'Counter',
      attributes: {
        title: { name: 'title', testValue: 'Default Title' },
      },
      variables: {
        count: {
          initialValue: valueFormula(10),
        },
      },
      nodes: {},
    }

    const dataSignal = signal<ComponentData>({
      ...EMPTY_COMPONENT_DATA,
      Attributes: { title: 'Overridden Title' },
      Variables: { count: 99 },
    })

    applyPreviewState({
      overrides: null,
      component,
      dataSignal,
      ctx: null,
      env,
    })

    expect(dataSignal.get().Attributes).toEqual({
      title: 'Default Title',
    })
    expect(dataSignal.get().Variables).toEqual({
      count: 10,
    })
  })

  test('applies route path and query overrides to page component and updates locationSignal', () => {
    const pageComponent: Component = {
      name: 'UserPage',
      route: {
        path: [
          { name: 'users', type: 'static' },
          { name: 'id', type: 'param', testValue: '1' },
        ],
        query: {
          tab: { name: 'tab', testValue: 'overview' },
        },
      },
      variables: {
        isLoaded: {
          initialValue: valueFormula(true),
        },
      },
      nodes: {},
    }

    const dataSignal = signal<ComponentData>({
      ...EMPTY_COMPONENT_DATA,
      'URL parameters': { id: '1', tab: 'overview' },
      Attributes: { id: '1', tab: 'overview' },
      Variables: { isLoaded: true },
    })

    applyPreviewState({
      overrides: {
        path: { id: '42' },
        query: { tab: 'settings' },
        variables: { isLoaded: false },
      },
      component: pageComponent,
      dataSignal,
      ctx: null,
      env,
    })

    expect(window.toddle.locationSignal.get().params).toEqual({ id: '42' })
    expect(window.toddle.locationSignal.get().query).toEqual({
      tab: 'settings',
    })
    expect(dataSignal.get()['URL parameters']).toEqual({
      id: '42',
      tab: 'settings',
    })
    expect(dataSignal.get().Attributes).toEqual({
      id: '42',
      tab: 'settings',
    })
    expect(dataSignal.get().Variables).toEqual({
      isLoaded: false,
    })
  })

  test('switches context provider test scenario from consumer component', () => {
    const authProvider: Component = {
      name: 'AuthProvider',
      attributes: {},
      variables: {
        user: {
          initialValue: valueFormula(null),
        },
      },
      formulas: {
        currentUser: {
          formula: {
            type: 'path',
            path: ['Variables', 'user'],
          },
        },
      },
      nodes: {},
      meta: {
        testScenarios: {
          'Logged in': {
            variables: {
              user: { id: 'user-1', name: 'Alice' },
            },
          },
        },
      },
    }

    const consumerComponent: Component = {
      name: 'UserProfile',
      attributes: {},
      variables: {},
      contexts: {
        AuthProvider: {
          componentName: 'AuthProvider',
          formulas: ['currentUser'],
          workflows: [],
        },
      },
      nodes: {},
    }

    const dataSignal = signal<ComponentData>({
      ...EMPTY_COMPONENT_DATA,
      Contexts: {
        AuthProvider: {
          currentUser: null,
        },
      },
    })

    // Apply scenario override pointing to 'Logged in' on AuthProvider
    applyPreviewState({
      overrides: {
        contexts: {
          AuthProvider: 'Logged in',
        },
      },
      component: consumerComponent,
      components: [authProvider, consumerComponent],
      dataSignal,
      ctx: null,
      env,
    })

    expect(dataSignal.get().Contexts).toEqual({
      AuthProvider: {
        currentUser: { id: 'user-1', name: 'Alice' },
      },
    })

    // Reverting with null restores the default provider state
    applyPreviewState({
      overrides: null,
      component: consumerComponent,
      components: [authProvider, consumerComponent],
      dataSignal,
      ctx: null,
      env,
    })

    expect(dataSignal.get().Contexts).toEqual({
      AuthProvider: {
        currentUser: null,
      },
    })
  })

  test('applies API mock overrides to dataSignal', () => {
    const component: Component = {
      name: 'UserList',
      attributes: {},
      variables: {},
      nodes: {},
    }

    const dataSignal = signal<ComponentData>({
      ...EMPTY_COMPONENT_DATA,
      Apis: {
        getUsers: {
          isLoading: false,
          data: null,
          error: null,
        },
      },
    })

    applyPreviewState({
      overrides: {
        apis: {
          getUsers: {
            isLoading: false,
            data: [{ id: '1', name: 'John' }],
            error: null,
          },
        },
      },
      component,
      dataSignal,
      ctx: null,
      env,
    })

    expect(dataSignal.get().Apis?.getUsers?.data).toEqual([
      { id: '1', name: 'John' },
    ])

    // Reverting with null clears API overrides
    applyPreviewState({
      overrides: null,
      component,
      dataSignal,
      ctx: null,
      env,
    })

    expect(dataSignal.get().Apis?.getUsers).toBeUndefined()
  })
})

describe('applyTemporaryPreviewState', () => {
  const liveLocation: Location = {
    route: undefined,
    path: '/',
    params: {},
    query: {},
  }

  beforeEach(() => {
    window.toddle = {
      ...window.toddle,
      locationSignal: signal<Location>(liveLocation),
    }
  })

  // Mirrors `handleApplyPreviewState` in editor-preview.main.ts, which tracks
  // the active overrides alongside applying them.
  const createPreviewState = (options: {
    component: Component
    dataSignal: Signal<ComponentData>
    initialOverrides: Nullable<TestScenario>
  }) => {
    let overrides = options.initialOverrides
    return {
      getOverrides: () => overrides,
      setOverrides: (next: Nullable<TestScenario>) => {
        overrides = next
      },
      apply: (next: Nullable<TestScenario>) => {
        overrides = next
        applyPreviewState({
          overrides: next,
          component: options.component,
          dataSignal: options.dataSignal,
          ctx: null,
          env,
        })
      },
    }
  }

  test('restores live API responses after capturing with temporary API mocks', () => {
    const component: Component = {
      name: 'UserList',
      attributes: { title: { name: 'title', testValue: 'Users' } },
      variables: {},
      nodes: {},
    }

    const dataSignal = signal<ComponentData>({
      ...EMPTY_COMPONENT_DATA,
      Attributes: { title: 'Users' },
      Apis: {
        getUsers: {
          isLoading: false,
          data: [{ id: 'live-1', name: 'Live User' }],
          error: null,
        },
      },
    })

    const previewState = createPreviewState({
      component,
      dataSignal,
      initialOverrides: null,
    })

    const restore = applyTemporaryPreviewState({
      overrides: {
        attributes: { title: 'Loading Users' },
        apis: {
          getUsers: {
            isLoading: true,
            data: null,
            error: null,
          },
        },
      },
      dataSignal,
      ...previewState,
    })

    const duringCapture = {
      Attributes: dataSignal.get().Attributes,
      Apis: dataSignal.get().Apis,
    }

    restore()

    const afterRestore = {
      Attributes: dataSignal.get().Attributes,
      Apis: dataSignal.get().Apis,
    }

    expect({ duringCapture, afterRestore }).toEqual({
      duringCapture: {
        Attributes: { title: 'Loading Users' },
        Apis: {
          getUsers: {
            isLoading: true,
            data: null,
            error: null,
          },
        },
      },
      afterRestore: {
        Attributes: { title: 'Users' },
        Apis: {
          getUsers: {
            isLoading: false,
            data: [{ id: 'live-1', name: 'Live User' }],
            error: null,
          },
        },
      },
    })
  })

  test('clears previous scenario API mocks during a temporary scenario without APIs and restores them afterward', () => {
    const component: Component = {
      name: 'UserCard',
      attributes: { compact: { name: 'compact', testValue: false } },
      variables: {},
      nodes: {},
    }

    const previousOverrides = {
      attributes: { compact: false },
      apis: {
        getUser: {
          isLoading: false,
          data: null,
          error: 'Previous scenario error',
        },
      },
    }

    const dataSignal = signal<ComponentData>({
      ...EMPTY_COMPONENT_DATA,
      Attributes: { compact: false },
      Apis: {
        getUser: {
          isLoading: false,
          data: null,
          error: 'Previous scenario error',
        },
      },
    })

    const previewState = createPreviewState({
      component,
      dataSignal,
      initialOverrides: previousOverrides,
    })

    const restore = applyTemporaryPreviewState({
      overrides: {
        attributes: { compact: true },
      },
      dataSignal,
      ...previewState,
    })

    const duringCapture = {
      Attributes: dataSignal.get().Attributes,
      Apis: dataSignal.get().Apis,
    }

    restore()

    const afterRestore = {
      Attributes: dataSignal.get().Attributes,
      Apis: dataSignal.get().Apis,
    }

    expect({ duringCapture, afterRestore }).toEqual({
      duringCapture: {
        Attributes: { compact: true },
        Apis: {},
      },
      afterRestore: {
        Attributes: { compact: false },
        Apis: {
          getUser: {
            isLoading: false,
            data: null,
            error: 'Previous scenario error',
          },
        },
      },
    })
  })

  test('restores live variable values instead of resetting them to their initial values', () => {
    const component: Component = {
      name: 'Counter',
      attributes: { title: { name: 'title', testValue: 'Default Title' } },
      variables: {
        count: {
          initialValue: valueFormula(0),
        },
      },
      nodes: {},
    }

    const liveData: ComponentData = {
      ...EMPTY_COMPONENT_DATA,
      Attributes: { title: 'Live Title' },
      Variables: { count: 5 },
      Apis: {
        getItems: {
          isLoading: false,
          data: ['live item'],
          error: null,
        },
      },
    }
    const dataSignal = signal<ComponentData>(liveData)

    const previewState = createPreviewState({
      component,
      dataSignal,
      initialOverrides: null,
    })

    const restore = applyTemporaryPreviewState({
      overrides: {
        attributes: { title: 'Scenario Title' },
        apis: {
          getItems: {
            isLoading: true,
            data: null,
            error: null,
          },
        },
      },
      dataSignal,
      ...previewState,
    })

    const duringCapture = dataSignal.get()

    restore()

    expect({
      duringCapture,
      afterRestore: dataSignal.get(),
      overridesAfterRestore: previewState.getOverrides(),
    }).toEqual({
      duringCapture: {
        ...EMPTY_COMPONENT_DATA,
        Attributes: { title: 'Scenario Title' },
        Variables: { count: 0 },
        Apis: {
          getItems: {
            isLoading: true,
            data: null,
            error: null,
          },
        },
      },
      afterRestore: {
        ...EMPTY_COMPONENT_DATA,
        Attributes: { title: 'Live Title' },
        Variables: { count: 5 },
        Apis: {
          getItems: {
            isLoading: false,
            data: ['live item'],
            error: null,
          },
        },
      },
      overridesAfterRestore: null,
    })
  })

  test('applies scenario path and query to a page during capture and restores the live location afterward', () => {
    const pageComponent: Component = {
      name: 'UserPage',
      route: {
        path: [
          { name: 'users', type: 'static' },
          { name: 'id', type: 'param', testValue: '1' },
        ],
        query: {
          tab: { name: 'tab', testValue: 'overview' },
        },
      },
      variables: {
        isLoaded: {
          initialValue: valueFormula(false),
        },
      },
      nodes: {},
    }

    const pageLocation: Location = {
      route: pageComponent.route,
      path: '/users/7',
      params: { id: '7' },
      query: { tab: 'activity' },
    }
    window.toddle.locationSignal.set(pageLocation)

    const liveData: ComponentData = {
      ...EMPTY_COMPONENT_DATA,
      Location: {
        page: '/',
        hash: '',
        path: '/users/7',
        params: { id: '7' },
        query: { tab: 'activity' },
      },
      'URL parameters': { tab: 'activity', id: '7' },
      Attributes: { tab: 'activity', id: '7' },
      Variables: { isLoaded: true },
    }
    const dataSignal = signal<ComponentData>(liveData)

    const previewState = createPreviewState({
      component: pageComponent,
      dataSignal,
      initialOverrides: null,
    })

    const restore = applyTemporaryPreviewState({
      overrides: {
        path: { id: '42' },
        query: { tab: 'settings' },
      },
      dataSignal,
      ...previewState,
    })

    const duringCapture = {
      location: window.toddle.locationSignal.get(),
      data: dataSignal.get(),
    }

    restore()

    const afterRestore = {
      location: window.toddle.locationSignal.get(),
      data: dataSignal.get(),
    }

    expect({ duringCapture, afterRestore }).toEqual({
      duringCapture: {
        location: {
          route: pageComponent.route,
          path: '/users/7',
          params: { id: '42' },
          query: { tab: 'settings' },
        },
        data: {
          ...EMPTY_COMPONENT_DATA,
          Location: {
            page: '/',
            hash: '',
            path: '/users/7',
            params: { id: '42' },
            query: { tab: 'settings' },
          },
          'URL parameters': { tab: 'settings', id: '42' },
          Attributes: { tab: 'settings', id: '42' },
          Variables: { isLoaded: false },
          Apis: {},
        },
      },
      afterRestore: {
        location: {
          route: pageComponent.route,
          path: '/users/7',
          params: { id: '7' },
          query: { tab: 'activity' },
        },
        data: {
          ...EMPTY_COMPONENT_DATA,
          Location: {
            page: '/',
            hash: '',
            path: '/users/7',
            params: { id: '7' },
            query: { tab: 'activity' },
          },
          'URL parameters': { tab: 'activity', id: '7' },
          Attributes: { tab: 'activity', id: '7' },
          Variables: { isLoaded: true },
        },
      },
    })
  })

  test('keeps a preview state chosen in the editor during the capture instead of restoring the previous one', () => {
    const component: Component = {
      name: 'Counter',
      attributes: { title: { name: 'title', testValue: 'Default Title' } },
      variables: {
        count: {
          initialValue: valueFormula(0),
        },
      },
      nodes: {},
    }

    const scenarioA: TestScenario = { attributes: { title: 'Scenario A' } }
    const scenarioC: TestScenario = { attributes: { title: 'Scenario C' } }

    const dataSignal = signal<ComponentData>({
      ...EMPTY_COMPONENT_DATA,
      Attributes: { title: 'Scenario A' },
      Variables: { count: 5 },
    })

    const previewState = createPreviewState({
      component,
      dataSignal,
      initialOverrides: scenarioA,
    })

    const restore = applyTemporaryPreviewState({
      overrides: {
        attributes: { title: 'Scenario B' },
        variables: { count: 20 },
      },
      dataSignal,
      ...previewState,
    })

    // A `preview_state` message from the editor arrives mid-capture
    previewState.apply(scenarioC)

    restore()

    expect({
      data: dataSignal.get(),
      overrides: previewState.getOverrides(),
    }).toEqual({
      data: {
        ...EMPTY_COMPONENT_DATA,
        Attributes: { title: 'Scenario C' },
        Variables: { count: 0 },
        Apis: {},
      },
      overrides: { attributes: { title: 'Scenario C' } },
    })
  })
})

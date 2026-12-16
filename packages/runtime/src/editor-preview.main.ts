/* eslint-disable no-console */
/* eslint-disable @typescript-eslint/prefer-optional-chain */
/* eslint-disable no-case-declarations */
/* eslint-disable no-fallthrough */
import type {
  Component,
  ComponentData,
  ComponentFormula,
  FormulaContext,
  FormulaEvaluationReporter,
  Theme,
} from '@nordcraft/core'
import {
  applyFormula,
  isDefined,
  isLegacyApi,
  isPageComponent,
  THEME_COOKIE_NAME,
  THEME_DATA_ATTRIBUTE,
} from '@nordcraft/core'
import fastDeepEqual from 'fast-deep-equal'
import { createNode } from './components/createNode'
import { isContextProvider } from './context/isContextProvider'
import { syncComponentApis } from './editor/api'
import { handleCanvasPointerEvent } from './editor/canvasClick'
import {
  EMPTY_COMPONENT_DATA,
  getAttributeTestValues,
  getElementTypeFromCanvasTool,
  getRouteParams,
  getRouteQuery,
  getVariableInitialValues,
} from './editor/componentData'
import {
  CSS_VAR_VIEWPORT_HEIGHT,
  DATA_ATTR_MODE,
  DATA_ATTR_NODE_TYPE,
  DATA_ATTR_VIEWPORT_HEIGHT,
  DATA_NODE_TYPE_TEXT,
  SELECTOR_SELECTED_NODE_STYLES,
} from './editor/const'
import { createStaticContextFromComponent } from './editor/context'
import {
  getCurrentComponent,
  getDOMNodeFromNodeId,
  markHighlightedTextNode,
  stripNodeIdRepeatIndices,
  updateConditionalElements,
} from './editor/dom'
import {
  handleDragAltToggle,
  handleDragEnded,
  handleDragMouseMove,
  handleDragStarted,
  trackHoverTarget,
} from './editor/drag-drop/dragHandlers'
import {
  getFormattedTime,
  handleGetComputedStyle,
  throttleToIdleCallback,
} from './editor/editorUtils'
import { env, registerActions, registerFormulas } from './editor/global'
import { introspectApiRequest } from './editor/graphql'
import { insertHeadTags } from './editor/head'
import {
  cancelHoverInsert,
  dragInsertMove,
  isMultiDrag,
} from './editor/helpers'
import {
  handleInsertEnded,
  handleInsertMouseMove,
  handleInsertStarted,
} from './editor/insert/insertHandlers'
import { initKeyListeners } from './editor/keyboard'
import { updateComponentLinks } from './editor/links'
import { markSelectedElements } from './editor/markSelectedElement'
import { getNodesInMarqueeRect } from './editor/marquee'
import { getRectData, getSelectionRectsData } from './editor/overlay'
import { postMessageToEditor } from './editor/postMessageToEditor'
import { applyPreviewResources } from './editor/previewResources'
import {
  applyPreviewState,
  applyTemporaryPreviewState,
  type PreviewStateOverrides,
} from './editor/previewState'
import {
  applyPreviewStyle,
  clearSelectedStyleVariant,
  updateSelectedStyleVariant,
} from './editor/previewStyle'
import { handleRenderError } from './editor/renderError'
import { requestResizeCanvas, resizeCanvas } from './editor/resizeCanvas'
import { captureScreenshot } from './editor/screenshot'
import {
  areSelectedNodeIdsEqual,
  getSingleSelectedNodeId,
  normalizeSelectedNodeIds,
} from './editor/selection'
import { createSnapTargetsController } from './editor/snap-targets/snapTargets'
import {
  getScrollStateRestorer,
  storeScrollState,
} from './editor/storeScrollState'
import { insertStyles } from './editor/style'
import { handleTextMouseDown } from './editor/text-selection/mouseDown'
import { handleTextMouseMove } from './editor/text-selection/mouseMove'
import { handleTextNodeSelection } from './editor/text-selection/selection'
import { insertTheme, setupThemeSubscription } from './editor/theme'
import {
  handleSetTimelineKeyframes,
  handleSetTimelineTime,
  type AnimationState,
} from './editor/timeline'
import type {
  DragInsertState,
  EditorMode,
  NordcraftPreviewEvent,
  Point,
  PointerState,
  SelectionState,
} from './editor/types'
import { initWheelListeners } from './editor/wheel'
import { handleAction } from './events/handleAction'
import type { Signal } from './signal/signal'
import { signal } from './signal/signal'
import type { ComponentContext } from './types'
import { createFormulaCache } from './utils/createFormulaCache'

export { getDOMNodeFromNodeId } from './editor/dom'
export { initGlobalObject } from './editor/global'

// imported by "/.toddle/preview" (see worker/src/preview.ts)
export const createRoot = (
  domNode: HTMLElement | null = document.getElementById('App'),
) => {
  if (!domNode) {
    throw new Error('Cant find root domNode')
  }

  const dataSignal = signal(EMPTY_COMPONENT_DATA)
  let ctxDataSignal: Signal<ComponentData> | undefined

  let ctx: ComponentContext | null = null
  let mode: EditorMode = 'design'
  // Signal for overriding conditional elements when they're
  // selected in design mode and for reverting back to normal
  // in test mode
  const showSignal = signal<{ displayedNodes: string[]; testMode: boolean }>({
    displayedNodes: [],
    testMode: false,
  })
  const themeSignal = signal<string | null>(null)
  themeSignal.subscribe((theme) => {
    if (isDefined(theme)) {
      document.documentElement.setAttribute(THEME_DATA_ATTRIBUTE, theme)
    } else {
      document.documentElement.removeAttribute(THEME_DATA_ATTRIBUTE)
    }
    dataSignal.update((data) => ({
      ...data,
      Page: {
        ...(data.Page ?? {}),
        Theme: theme ?? null,
      },
    }))
  })
  const resizeCanvasOptions: {
    viewport?: { height: number | null }
    enabled?: boolean
  } = {}
  window.toddle._preview = { showSignal }
  document.body.setAttribute(DATA_ATTR_MODE, 'design')
  let components: Component[] | null = null
  let packageComponents: Component[] | null = null
  const getAllComponents = () => [
    ...(components ?? []),
    ...(packageComponents ?? []),
  ]
  let component: Component | null = null
  let hasLoadedContent = false
  let componentFormulaData: Record<string, any> = {}
  let pendingOverlayRaf: number | null = null

  const reportFormulaEvaluation: FormulaEvaluationReporter = (
    path,
    data,
    ctx,
  ) => {
    if (
      data !== undefined &&
      path.length > 0 &&
      // We are currently skipping all children formulas to lower the scope of reporting to what the user can see in the canvas
      ctx.component?.name === component?.name
    ) {
      try {
        componentFormulaData[path.join('/')] = JSON.parse(JSON.stringify(data))
      } catch {
        componentFormulaData[path.join('/')] =
          `[Unserializable value of type ${typeof data}]`
      } finally {
        reportComponentFormulaData()
      }
    }
  }
  const reportComponentFormulaData = throttleToIdleCallback(() => {
    postMessageToEditor({
      type: 'componentFormulaData',
      data: componentFormulaData,
      component: component?.name,
    })
    componentFormulaData = {}
  })
  const selectionState: SelectionState = {
    anchor: null,
    mode: 'char',
  }
  const pointerState: PointerState = {
    lastPressPosition: { x: 0, y: 0 },
    buttons: 0,
    lastPressTime: 0,
    pressCount: 0,
  }
  let selectedNodeIds: string[] = []
  let highlightedNodeId: string | null = null
  let exactHighlightedNodeId: string | null = null
  let styleVariantSelection: {
    nodeId: string
    styleVariantIndex: number
  } | null = null
  let routeSignal: Signal<any> | null = null
  let dragState: DragInsertState | null = null
  let insertState: DragInsertState | null = null
  let animationState: AnimationState | null = null
  let altKey = false
  let metaKey = false
  let shiftKey = false
  let lastMouseDownPoint: Point | null = null
  let clearPreviewStyleTimeout: ReturnType<typeof setTimeout> | undefined
  let isLiveGapPreview = false
  let pendingPreviewStyle: {
    styles: Record<string, string> | null
    perNodeStyles?: Record<string, Record<string, string>> | null
    theme?: {
      key: string
      value: Theme
    }
  } | null = null
  let pendingPreviewMicrotask = false
  let previewStateOverrides: PreviewStateOverrides | null | undefined = null
  const snapTargets = createSnapTargetsController()

  const setupDataSignalSubscribers = () => {
    dataSignal.subscribe((data) => {
      if (component && components && packageComponents && data) {
        try {
          postMessageToEditor({ type: 'data', data })
        } catch {
          // If we're unable to send the data, let's try to JSON serialize it
          postMessageToEditor({
            type: 'data',
            data: JSON.parse(JSON.stringify(data)),
          })
        }
      }
    })
  }
  setupDataSignalSubscribers()

  const getSelectedDOMNodes = () => {
    const nodes: Element[] = []
    for (const id of selectedNodeIds) {
      const el = getDOMNodeFromNodeId(id)
      if (el) {
        nodes.push(el)
      }
    }
    return nodes
  }

  const handleApplyPreviewState = (
    overrides?: PreviewStateOverrides | null,
  ) => {
    previewStateOverrides = overrides
    applyPreviewState({
      overrides,
      component: getCurrentComponent(component, selectedNodeIds, mode),
      components: getAllComponents(),
      dataSignal,
      ctx,
      env,
      reportFormulaEvaluation,
      syncOverlayRects: requestSyncOverlayRects,
    })
    requestResizeCanvas(resizeCanvasOptions, requestSyncOverlayRects)
  }

  const handleUpdateSelectedStyleVariant = (variantIndex: number | null) => {
    const singleSelectedNodeId = getSingleSelectedNodeId(selectedNodeIds)
    styleVariantSelection = updateSelectedStyleVariant({
      variantIndex,
      selectedNodeId: singleSelectedNodeId,
      component,
      dataSignal,
      ctx,
      env,
      getCurrentComponent: () =>
        getCurrentComponent(component, selectedNodeIds, mode),
      reportFormulaEvaluation,
      currentSelection: styleVariantSelection,
    })
  }

  const runWithOverlaySync = async <T>(
    action: () => Promise<T>,
    onDone: (result: T) => void,
  ) => {
    const interval = setInterval(requestSyncOverlayRects, 1000 / 60)
    try {
      const result = await action()
      onDone(result)
    } finally {
      clearInterval(interval)
    }
  }

  const updateContextComponents = () => {
    if (ctx) {
      ctx.components = getAllComponents()
    }
    updateStyle(component)
  }

  window.addEventListener(
    'message',
    async (message: MessageEvent<NordcraftPreviewEvent>) => {
      if (!message.isTrusted) {
        console.error('UNTRUSTED MESSAGE')
      }
      switch (message.data?.type) {
        case 'component': {
          if (!message.data.component) {
            return
          }
          if (clearPreviewStyleTimeout) {
            clearTimeout(clearPreviewStyleTimeout)
            clearPreviewStyleTimeout = undefined
          }
          let scrollStateRestorer:
            | ReturnType<typeof getScrollStateRestorer>
            | undefined

          const switchComponent =
            message.data.component.name !== component?.name
          if (switchComponent) {
            previewStateOverrides = null
          }
          // Re-initialize state, subscribers, signals and ctx when switching component
          // But only if a component was already loaded
          if (switchComponent && component) {
            snapTargets.stop()
            document.head.querySelector(SELECTOR_SELECTED_NODE_STYLES)?.remove()
            // Store scroll state for the previous component
            storeScrollState(component?.name)
            // Remove all subscribers from the previous showSignal
            showSignal.cleanSubscribers()
            // Clear any previously overridden conditional elements
            showSignal.set({ displayedNodes: [], testMode: mode === 'test' })
            // Restore scroll state for the new component
            scrollStateRestorer = getScrollStateRestorer(
              message.data.component.name,
            )
            // Destroy the dataSignal (including subscribers) for the previous component
            dataSignal.destroy()
            // Reset all evaluated formula data
            componentFormulaData = {}
            highlightedNodeId = null
            markHighlightedTextNode({
              highlightedNodeId: null,
              selectedNodeIds: [],
              mode,
            })
            // Re-subscribe all dataSignal subscribers
            setupDataSignalSubscribers()
            // Re-initialize the data signal for the new component
            ctxDataSignal?.destroy()
            ctx = null
            hasLoadedContent = false
          }

          component = updateComponentLinks(message.data.component)

          if (components && packageComponents && ctx) {
            // Since we're not receiving the current component in
            // "components" updates (see `SetupCanvas` action)
            // we need to manually update the component in components
            const componentIndex = components.findIndex(
              (c) => c.name === component!.name,
            )
            if (componentIndex !== -1) {
              components[componentIndex] = component
            } else {
              components.push(component)
            }
            ctx.components = getAllComponents()
          }

          dataSignal.update((data) => {
            const newData: ComponentData = {
              // When switching component, reset data to empty API data etc.
              ...(switchComponent ? EMPTY_COMPONENT_DATA : data),
              Location: data.Location
                ? {
                    ...data.Location,
                    path: component?.page ?? '',
                  }
                : undefined,
              // Ensure that URL parameters are only available for pages and not components
              'URL parameters': component?.route
                ? data['URL parameters']
                : undefined,
            }
            return newData
          })

          update()

          // If update() didn't remove preview styles (e.g. nodes didn't change), clean them up now
          document.head.querySelector(SELECTOR_SELECTED_NODE_STYLES)?.remove()

          if (getSingleSelectedNodeId(selectedNodeIds)) {
            if (styleVariantSelection) {
              handleUpdateSelectedStyleVariant(
                styleVariantSelection.styleVariantIndex,
              )
            }
          }

          requestAnimationFrame(() => {
            scrollStateRestorer?.((nodeId) =>
              document.querySelector(`[data-id="${nodeId}"]`),
            )
          })

          break
        }
        case 'components': {
          if (Array.isArray(message.data.components)) {
            components = (message.data.components as Component[]).map(
              updateComponentLinks,
            )
            updateContextComponents()
            // Since changes to other components might affect the current component
            // (if context was changed or a component node should be re-rendered)
            update({ forceRerender: true })
          }

          break
        }
        case 'global_formulas': {
          window.toddle.clearLegacyFormulas?.()
          registerFormulas(message.data.formulas ?? {})
          break
        }
        case 'global_actions': {
          window.toddle.clearLegacyActions?.()
          registerActions(message.data.actions ?? {})
          break
        }
        case 'packages': {
          if (message.data.packages) {
            packageComponents = Object.values(message.data.packages ?? {})
              .flatMap((p) =>
                Object.values(p.components).map((c) => ({
                  ...c,
                  name: `${p.manifest.name}/${c.name}`,
                })),
              )
              .map(updateComponentLinks)

            updateContextComponents()
            update()
          }

          Object.values(message.data.packages ?? {}).forEach((pkg) => {
            registerActions(pkg.actions, pkg.manifest.name)
            registerFormulas(pkg.formulas, pkg.manifest.name)
          })

          break
        }
        case 'theme': {
          insertTheme(document.head, message.data.theme)
          break
        }
        case 'mode': {
          snapTargets.stop()
          if (clearPreviewStyleTimeout) {
            clearTimeout(clearPreviewStyleTimeout)
            clearPreviewStyleTimeout = undefined
          }
          document.head.querySelector(SELECTOR_SELECTED_NODE_STYLES)?.remove()
          mode = message.data.mode
          document.body.setAttribute(DATA_ATTR_MODE, message.data.mode)
          updateConditionalElements({
            selectedNodeIds,
            component,
            mode,
            showSignal,
          })
          markHighlightedTextNode({
            highlightedNodeId,
            selectedNodeIds,
            mode,
          })
          window.dispatchEvent(new CustomEvent('selected-node-changed'))
          requestResizeCanvas(resizeCanvasOptions, requestSyncOverlayRects)
          break
        }
        case 'selection': {
          const nextSelectedNodeIds = normalizeSelectedNodeIds(message.data)
          if (!areSelectedNodeIdsEqual(selectedNodeIds, nextSelectedNodeIds)) {
            snapTargets.stop()
            if (clearPreviewStyleTimeout) {
              clearTimeout(clearPreviewStyleTimeout)
              clearPreviewStyleTimeout = undefined
            }
            pendingPreviewStyle = null
            document.head.querySelector(SELECTOR_SELECTED_NODE_STYLES)?.remove()
            selectedNodeIds = nextSelectedNodeIds
            window.dispatchEvent(new CustomEvent('selected-node-changed'))
            clearSelectedStyleVariant(styleVariantSelection)
            styleVariantSelection = null

            updateConditionalElements({
              selectedNodeIds,
              component,
              mode,
              showSignal,
            })

            markSelectedElements(getSelectedDOMNodes())
            markHighlightedTextNode({
              highlightedNodeId,
              selectedNodeIds,
              mode,
            })
            const singleSelectedNodeId =
              getSingleSelectedNodeId(selectedNodeIds)
            const singleNode = getDOMNodeFromNodeId(singleSelectedNodeId)
            if (
              singleNode &&
              singleNode instanceof HTMLElement &&
              singleNode.getAttribute(DATA_ATTR_NODE_TYPE) ===
                DATA_NODE_TYPE_TEXT
            ) {
              requestAnimationFrame(() => {
                handleTextNodeSelection(singleNode, {
                  onInput: () => {
                    requestSyncOverlayRects()
                  },
                })
              })
            }
          }
          requestSyncOverlayRects()
          return
        }
        case 'highlight': {
          highlightedNodeId = stripNodeIdRepeatIndices(
            message.data.highlightedNodeId,
          )
          exactHighlightedNodeId = message.data.highlightedNodeId
          markHighlightedTextNode({
            highlightedNodeId: message.data.highlightedNodeId,
            selectedNodeIds,
            mode,
          })
          requestSyncOverlayRects()
          return
        }
        case 'mousedown': {
          const { x, y } = message.data
          lastMouseDownPoint = { x, y }
          const node = getDOMNodeFromNodeId(
            getSingleSelectedNodeId(selectedNodeIds),
          )

          if (
            node &&
            node.getAttribute(DATA_ATTR_NODE_TYPE) === DATA_NODE_TYPE_TEXT &&
            node instanceof HTMLElement
          ) {
            handleTextMouseDown({
              node,
              x,
              y,
              pointerState,
              selectionState,
            })
          }
          break
        }

        case 'mousemove': {
          if (
            typeof message.data.metaKey === 'boolean' &&
            message.data.metaKey !== metaKey
          ) {
            metaKey = message.data.metaKey
            for (const state of [dragState, insertState]) {
              if (state && !state.destroying) {
                state.metaKey = metaKey
                state.insertAreas = undefined
                if (metaKey) {
                  cancelHoverInsert(state)
                }
              }
            }
          }
          if (['insert-div', 'insert-text'].includes(message.data.canvasTool)) {
            if (insertState && !insertState.destroying) {
              handleInsertMouseMove(message.data, insertState)
              requestSyncOverlayRects()
              return
            } else if (!insertState?.destroying) {
              insertState = handleInsertStarted(
                message.data,
                highlightedNodeId,
                getElementTypeFromCanvasTool(message.data.canvasTool),
              )
            }
          }

          if (dragState && !dragState.destroying) {
            handleDragMouseMove(message.data, dragState, metaKey)
            const hovered = dragState
            if (!hovered.multiDragElements) {
              trackHoverTarget(
                hovered,
                (next) => {
                  if (dragState === hovered && next) {
                    dragState = next
                  }
                },
                { metaKey },
              )
            }
            requestSyncOverlayRects()
            return
          }

          const node = getDOMNodeFromNodeId(
            getSingleSelectedNodeId(selectedNodeIds),
          )
          if (
            node &&
            node instanceof HTMLElement &&
            node.getAttribute(DATA_ATTR_NODE_TYPE) === DATA_NODE_TYPE_TEXT
          ) {
            const { x, y, buttons } = message.data
            const handled = handleTextMouseMove({
              node,
              x,
              y,
              buttons,
              pointerState,
              selectionState,
            })

            if (handled) {
              return
            }
          }
        }
        case 'click':
        case 'dblclick':
          handleCanvasPointerEvent({
            event: message.data,
            mode,
            component,
            selectedNodeIds,
            highlightedNodeId,
            exactHighlightedNodeId,
            metaKey,
            shiftKey,
            onHighlight: (newHighlightedNodeId) => {
              highlightedNodeId = stripNodeIdRepeatIndices(newHighlightedNodeId)
              exactHighlightedNodeId = newHighlightedNodeId
              markHighlightedTextNode({
                highlightedNodeId: newHighlightedNodeId,
                selectedNodeIds,
                mode,
              })
              requestSyncOverlayRects()
            },
          })
          break
        case 'style_variant_changed':
          if (clearPreviewStyleTimeout) {
            clearTimeout(clearPreviewStyleTimeout)
            clearPreviewStyleTimeout = undefined
          }
          document.head.querySelector(SELECTOR_SELECTED_NODE_STYLES)?.remove()
          const { variantIndex } = message.data
          handleUpdateSelectedStyleVariant(variantIndex)
          resizeCanvas(resizeCanvasOptions)
          requestSyncOverlayRects()
          break
        case 'report_document_scroll_size':
          requestResizeCanvas({
            force: true,
          })
          break
        case 'viewport_size': {
          if (message.data.enabled) {
            resizeCanvasOptions.enabled = true
            resizeCanvasOptions.viewport = { height: message.data.height }
            const heightStr = String(
              Math.round(Number(resizeCanvasOptions.viewport.height)),
            )
            document.body.setAttribute(DATA_ATTR_VIEWPORT_HEIGHT, heightStr)
            domNode.style.setProperty(CSS_VAR_VIEWPORT_HEIGHT, heightStr)
            requestResizeCanvas(
              { ...resizeCanvasOptions, force: true },
              requestSyncOverlayRects,
            )
          } else {
            resizeCanvasOptions.enabled = false
            domNode.style.removeProperty(CSS_VAR_VIEWPORT_HEIGHT)
            document.body.removeAttribute(DATA_ATTR_VIEWPORT_HEIGHT)
            requestResizeCanvas(resizeCanvasOptions, requestSyncOverlayRects)
          }
          break
        }
        case 'reload':
          window.location.reload()
          break
        case 'fetch_api': {
          const { apiKey } = message.data
          dataSignal.update((data) => ({
            ...data,
            Apis: {
              ...data.Apis,
              [apiKey]: {
                isLoading: true,
                data: null,
                error: null,
              },
            },
          }))
          void ctx?.apis[apiKey]?.fetch({} as any)
          break
        }
        case 'introspect_qraphql_api': {
          const { apiKey } = message.data
          const api = component?.apis?.[apiKey]
          if (api && !isLegacyApi(api) && component) {
            const formulaContext: FormulaContext = {
              component,
              root: document,
              package: ctx?.package,
              toddle: window.toddle,
              env,
              jsonPath: [],
            }
            const introspectionResult = await introspectApiRequest({
              api,
              componentName: component.name,
              formulaContext,
              data: dataSignal.get(),
            })
            postMessageToEditor({
              type: 'introspectionResult',
              data: introspectionResult,
              apiKey,
            })
          }
          break
        }
        case 'drag-started': {
          if (selectedNodeIds.length === 0) {
            break
          }
          // A new drag supersedes any pending hover-to-insert restart.
          cancelHoverInsert(dragState)
          dragState = handleDragStarted(message.data, selectedNodeIds, altKey)
          break
        }
        case 'drag-ended':
          snapTargets.stop()
          if (dragState) {
            const data = message.data
            const state = dragState
            void runWithOverlaySync(
              () => handleDragEnded(data, state, component),
              (newState) => {
                dragState = newState
              },
            )
          }
          break
        case 'insert-started':
          // A new insert supersedes any pending hover-to-insert restart.
          cancelHoverInsert(insertState)
          insertState = handleInsertStarted(
            message.data,
            highlightedNodeId,
            getElementTypeFromCanvasTool(message.data.canvasTool),
          )
          break
        case 'insert-ended':
          snapTargets.stop()
          if (insertState) {
            const data = message.data
            const state = insertState
            void runWithOverlaySync(
              () => handleInsertEnded(data, state),
              (newState) => {
                insertState = newState
              },
            )
          }
          break
        case 'keydown':
        case 'keyup':
          // If the `altKey` is pressed/released and the user is currently dragging, then restart the drag with/without a copy.
          if (
            dragState &&
            !dragState.destroying &&
            message.data.altKey !== altKey
          ) {
            void handleDragAltToggle(message.data.altKey, dragState).then(
              (newState) => {
                dragState = newState
              },
            )
          }
          altKey = message.data.altKey
          if (typeof message.data.shiftKey === 'boolean') {
            shiftKey = message.data.shiftKey
          }
          if (message.data.metaKey !== metaKey) {
            metaKey = message.data.metaKey
            // CMD toggles home-container eligibility: invalidate cached areas
            // so the highlight refreshes even before the next mousemove.
            for (const state of [dragState, insertState]) {
              if (state && !state.destroying) {
                state.insertAreas = undefined
                if (state.mode === 'insert') {
                  const exclude = isMultiDrag(state)
                    ? state.multiDragElements
                    : state.action === 'insert' ||
                        metaKey ||
                        state.isSoleChildDrag ||
                        Boolean(state.copy)
                      ? [state.element]
                      : [state.element, state.initialContainer]
                  dragInsertMove(state.action, state, exclude)
                }
              }
            }
          }
          if (dragState) {
            dragState.metaKey = metaKey
            if (metaKey) {
              cancelHoverInsert(dragState)
            }
          }
          if (insertState) {
            insertState.metaKey = metaKey
            if (metaKey) {
              cancelHoverInsert(insertState)
            }
          }
          break

        case 'get_computed_style': {
          const singleSelectedNodeId = getSingleSelectedNodeId(selectedNodeIds)
          if (singleSelectedNodeId) {
            handleGetComputedStyle(
              singleSelectedNodeId,
              message.data.styles,
              animationState,
            )
          }
          break
        }

        case 'set_timeline_keyframes':
          handleSetTimelineKeyframes(
            message.data.keyframes,
            requestSyncOverlayRects,
          )
          break

        case 'set_timeline_time': {
          const singleSelectedNodeId = getSingleSelectedNodeId(selectedNodeIds)
          animationState = handleSetTimelineTime({
            data: message.data,
            selectedNodeId: singleSelectedNodeId,
            currentAnimationState: animationState,
            update,
            syncOverlayRects: requestSyncOverlayRects,
          })
          break
        }
        case 'preview_style': {
          const previewData = message.data
          const {
            styles: previewStyleStyles,
            perNodeStyles,
            theme,
          } = previewData
          const hasPerNode =
            Boolean(perNodeStyles) &&
            Object.keys(perNodeStyles ?? {}).length > 0
          const isEmpty =
            !hasPerNode &&
            (!previewStyleStyles ||
              (!theme && Object.keys(previewStyleStyles).length === 0))

          if (isEmpty) {
            pendingPreviewStyle = null
            isLiveGapPreview = false
            if (clearPreviewStyleTimeout) {
              clearTimeout(clearPreviewStyleTimeout)
            }
            // Delay clearing preview styles so that when a component update arrives
            // (e.g. on committing a style change in the editor), the UI does not flicker
            // between the preview style clearing and the component updating.
            clearPreviewStyleTimeout = setTimeout(() => {
              clearPreviewStyleTimeout = undefined
              applyPreviewStyle({
                data: previewData,
                selectedNodeIds,
                component,
                styleVariantSelection,
                syncOverlayRects: requestSyncOverlayRects,
              })
            }, 100)
            break
          }

          if (clearPreviewStyleTimeout) {
            clearTimeout(clearPreviewStyleTimeout)
            clearPreviewStyleTimeout = undefined
          }
          const hasGapKey = (styles?: Record<string, string> | null) =>
            Boolean(
              styles &&
              ('gap' in styles ||
                'row-gap' in styles ||
                'column-gap' in styles),
            )
          isLiveGapPreview =
            hasGapKey(previewStyleStyles) ||
            Boolean(
              perNodeStyles &&
              Object.values(perNodeStyles).some((s) => hasGapKey(s)),
            )
          // Coalesce same-tick bursts via microtask so the element and its
          // selectionRect update in the EXACT same animation frame (0-frame lag).
          // The parent editor already throttles preview_style to 1/frame via rAF.
          pendingPreviewStyle = previewData
          if (!pendingPreviewMicrotask) {
            pendingPreviewMicrotask = true
            queueMicrotask(() => {
              pendingPreviewMicrotask = false
              if (pendingPreviewStyle) {
                const nextPreview = pendingPreviewStyle
                pendingPreviewStyle = null
                applyPreviewStyle({
                  data: nextPreview,
                  selectedNodeIds,
                  component,
                  styleVariantSelection,
                  syncOverlayRects,
                })
                postMessageToEditor({ type: 'previewAck' })
              }
            })
          }
          break
        }
        case 'preview_resources': {
          applyPreviewResources(message.data.resources, {
            resizeCanvasOptions,
            syncOverlayRects: requestSyncOverlayRects,
          })
          break
        }
        case 'preview_theme': {
          const { theme } = message.data
          themeSignal.set(theme)
          const shouldDelete = theme === null || theme === ''
          await cookieStore.set({
            name: THEME_COOKIE_NAME,
            value: theme ?? '',
            path: '/',
            expires: shouldDelete ? 0 : Date.now() + 1000 * 60 * 60 * 24, // 1 day
            sameSite: 'none',
          })
          requestResizeCanvas(resizeCanvasOptions)
          break
        }
        case 'preview_state': {
          handleApplyPreviewState(message.data.state)
          break
        }
        case 'capture_screenshot': {
          await captureScreenshot(message.data, {
            applyPreviewState: (overrides) => {
              const restore = applyTemporaryPreviewState({
                overrides,
                getOverrides: () => previewStateOverrides,
                setOverrides: (previous) => {
                  previewStateOverrides = previous
                },
                apply: handleApplyPreviewState,
                dataSignal,
              })
              return () => {
                restore()
                requestResizeCanvas(
                  resizeCanvasOptions,
                  requestSyncOverlayRects,
                )
              }
            },
          })
          break
        }
        case 'marquee_select': {
          if (mode === 'test' || !component) {
            break
          }
          const matchedNodeIds = getNodesInMarqueeRect({
            rect: message.data.rect,
            component,
            fallbackPoint: message.data.final
              ? (message.data.origin ??
                lastMouseDownPoint ?? {
                  x: message.data.rect.left,
                  y: message.data.rect.top,
                })
              : undefined,
            intersect: Boolean(message.data.intersect || metaKey),
          })
          postMessageToEditor({
            type: 'marqueeSelection',
            selectedNodeIds: matchedNodeIds,
            final: message.data.final,
          })
          break
        }
        case 'canvas_style': {
          let el = document.getElementById(
            'canvas-style',
          ) as HTMLStyleElement | null
          if (!el) {
            el = document.createElement('style')
            el.id = 'canvas-style'
            document.head.appendChild(el)
          }
          const { css, bodyCss } = message.data
          el.textContent = [
            bodyCss ? `body { ${bodyCss} }` : '',
            css ? `#App { ${css} }` : '',
          ]
            .filter(Boolean)
            .join('\n')

          requestResizeCanvas(resizeCanvasOptions, requestSyncOverlayRects)
          break
        }

        case 'getSnapTargets': {
          snapTargets.start({
            nodeId: message.data.nodeId,
            maxTargets: message.data.maxTargets,
          })
          break
        }
      }
    },
  )

  const hasLivePreviewStyle = () =>
    Boolean(document.head.querySelector(SELECTOR_SELECTED_NODE_STYLES))

  const resizeObserver = new ResizeObserver(() => {
    if (hasLivePreviewStyle()) {
      requestSyncOverlayRects()
      return
    }
    requestResizeCanvas(resizeCanvasOptions, requestSyncOverlayRects)
  })
  resizeObserver.observe(domNode)
  requestResizeCanvas(resizeCanvasOptions)

  // Track modifier keys directly on the iframe window so Shift/Meta/Alt state
  // stays accurate even when focus is inside the preview iframe (not just when
  // forwarded from the parent editor), and reset them if focus or visibility is
  // lost so modifiers never get stuck.
  window.addEventListener('keydown', (e) => {
    altKey = e.altKey
    metaKey = e.metaKey || e.ctrlKey
    shiftKey = e.shiftKey
  })

  window.addEventListener('keyup', (e) => {
    altKey = e.altKey
    metaKey = e.metaKey || e.ctrlKey
    shiftKey = e.shiftKey
  })

  window.addEventListener('blur', () => {
    metaKey = false
    altKey = false
    shiftKey = false
  })

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      metaKey = false
      altKey = false
      shiftKey = false
    }
  })

  window.addEventListener('beforeunload', () => {
    snapTargets.stop()
    if (clearPreviewStyleTimeout) {
      clearTimeout(clearPreviewStyleTimeout)
      clearPreviewStyleTimeout = undefined
    }
    if (pendingOverlayRaf !== null) {
      cancelAnimationFrame(pendingOverlayRaf)
      pendingOverlayRaf = null
    }
    storeScrollState(component?.name)
    resizeObserver.disconnect()
  })

  const updateStyle = (comp: Component | null) => {
    if (comp) {
      insertStyles(document.head, comp, getAllComponents())
    }
  }

  const update = ({ forceRerender }: { forceRerender?: boolean } = {}) => {
    const _component = getCurrentComponent(component, selectedNodeIds, mode)
    if (!_component || !components || !packageComponents) {
      return
    }

    const scrollStateRestorer = storeScrollState()
    let { Attributes, Variables, Contexts } = dataSignal.get()
    if (
      fastDeepEqual(ctx?.component.attributes, _component.attributes) === false
    ) {
      Attributes = {
        ...getAttributeTestValues(_component.attributes),
        ...(previewStateOverrides?.attributes ?? {}),
      }
    }
    if (
      _component.route &&
      fastDeepEqual(ctx?.component.route, _component.route) === false
    ) {
      // Subscribe to the route signal so we can preview URL parameter changes in the editor
      routeSignal?.destroy()
      if (_component.route) {
        const routeParams = {
          ...getRouteParams(_component.route),
          ...((previewStateOverrides?.path as Record<string, string>) ?? {}),
        }
        const routeQuery = {
          ...getRouteQuery(_component.route),
          ...((previewStateOverrides?.query as Record<string, string>) ?? {}),
        }
        // Populate initial URL parameters with test data
        window.toddle.locationSignal.update((location) => {
          if (!_component.route) return location

          return {
            ...location,
            route: _component.route,
            params: routeParams,
            query: routeQuery,
          }
        })

        routeSignal = window.toddle.locationSignal.map(({ query, params }) => {
          return { ...query, ...params }
        })

        routeSignal.subscribe((route) =>
          dataSignal.update(
            (data) => ({
              ...data,
              'URL parameters': route,
              Attributes: route,
            }),
            { force: true },
          ),
        )
      }

      Attributes = {
        ...getAttributeTestValues(_component.attributes),
        ...(previewStateOverrides?.attributes ?? {}),
      }
    }
    if (
      fastDeepEqual(
        ctx?.component.route?.info?.meta,
        _component.route?.info?.meta,
      ) === false ||
      !ctx
    ) {
      insertHeadTags(
        _component.route?.info?.meta ?? {},
        {
          component: _component,
          root: document,
          package: ctx?.package,
          toddle: window.toddle,
          env,
          jsonPath: ['route', 'info', 'meta'],
          reportFormulaEvaluation,
        },
        { Attributes },
      )
    }
    if (
      fastDeepEqual(_component.contexts, ctx?.component.contexts) === false ||
      previewStateOverrides?.contexts
    ) {
      Contexts = createStaticContextFromComponent(
        _component,
        getAllComponents(),
        {
          root: ctx?.root,
          package: ctx?.package,
          env,
          contextOverrides: previewStateOverrides?.contexts,
        },
      )
    }
    if (
      fastDeepEqual(_component.variables, ctx?.component.variables) === false
    ) {
      Variables = {
        ...getVariableInitialValues(
          _component.variables,
          {
            component: _component,
            root: document,
            package: ctx?.package,
            toddle: window.toddle,
            env,
            jsonPath: ctx?.jsonPath,
            reportFormulaEvaluation,
          },
          { Attributes, Contexts },
        ),
        ...(previewStateOverrides?.variables ?? {}),
      }
    }

    dataSignal.update((data) => {
      return {
        ...data,
        'URL parameters':
          component && isPageComponent(component)
            ? ({
                ...window.toddle.locationSignal.get().query,
                ...window.toddle.locationSignal.get().params,
              } as Record<string, string>)
            : {},
        Attributes,
        Variables,
        Contexts,
      }
    })
    const defaultCtx =
      forceRerender || !ctx
        ? // If we are forcing a rerender, we need to create a new context with the new component and all components
          // Otherwise, we might be using outdated context provider data signals etc.
          createContext(_component, getAllComponents())
        : ctx
    const newCtx: ComponentContext = {
      ...defaultCtx,
      component: _component,
    }

    if (
      fastDeepEqual(
        newCtx.component.route?.info?.theme,
        ctx?.component.route?.info?.theme,
      ) === false
    ) {
      setupThemeSubscription(newCtx.component, dataSignal, env).subscribe(
        (theme) => {
          newCtx.stores.theme.set(theme)
        },
      )
    }

    syncComponentApis(newCtx, ctx, dataSignal)

    if (
      forceRerender ||
      fastDeepEqual(newCtx.component.nodes, ctx?.component?.nodes) === false ||
      fastDeepEqual(newCtx.component.formulas, ctx?.component?.formulas) ===
        false
    ) {
      updateStyle(newCtx.component)

      // Remove preview styles automatically when the component changes
      document.head.querySelector(SELECTOR_SELECTED_NODE_STYLES)?.remove()

      Array.from(domNode.children).forEach((child) => {
        if (child.tagName !== 'SCRIPT') {
          child.remove()
        }
      })

      // Clear old root signal and create a new one to not keep old signals with previous root around
      ctxDataSignal?.destroy()
      ctxDataSignal = dataSignal.fork()
      ctxDataSignal.subscribe(() => {
        requestResizeCanvas(resizeCanvasOptions, requestSyncOverlayRects)
      })
      try {
        const rootElem = createNode({
          id: 'root',
          path: '0',
          dataSignal: ctxDataSignal,
          ctx: { ...newCtx, jsonPath: ['nodes', 'root'] },
          parentElement: domNode,
          instance: { [newCtx.component.name]: 'root' },
        })
        newCtx.component.onLoad?.actions?.forEach((action) => {
          // eslint-disable-next-line @typescript-eslint/no-floating-promises
          handleAction(action, dataSignal.get(), newCtx)
        })
        rootElem.forEach((elem) => domNode.appendChild(elem))
      } catch (error: unknown) {
        handleRenderError(error, newCtx.component, domNode)
      }
      postMessageToEditor({
        type: 'style',
        time: getFormattedTime(),
      })
    }

    ctx = newCtx
    scrollStateRestorer((nodeId) =>
      document.querySelector(`[data-id="${nodeId}"]`),
    )
    markSelectedElements(getSelectedDOMNodes())
    markHighlightedTextNode({
      highlightedNodeId,
      selectedNodeIds,
      mode,
    })
    if (!hasLoadedContent) {
      hasLoadedContent = true
      requestResizeCanvas(
        { ...resizeCanvasOptions, force: true },
        requestSyncOverlayRects,
      )
      requestAnimationFrame(() => {
        requestResizeCanvas(
          { ...resizeCanvasOptions, force: true },
          requestSyncOverlayRects,
        )
      })
      void document.fonts?.ready?.then(() => {
        requestResizeCanvas(
          { ...resizeCanvasOptions, force: true },
          requestSyncOverlayRects,
        )
      })
    } else {
      requestResizeCanvas(resizeCanvasOptions, requestSyncOverlayRects)
    }
  }

  const createContext = (
    component: Component,
    components: Component[],
  ): ComponentContext => {
    const ctx: ComponentContext = {
      component,
      components,
      triggerEvent: (event, data) => {
        postMessageToEditor({
          type: 'component event',
          event,
          time: getFormattedTime(),
          data,
        })
      },
      dataSignal,
      root: document,
      isRootComponent: true,
      apis: {},
      children: {},
      abortSignal: new AbortController().signal,
      formulaCache: createFormulaCache(component),
      providers: {},
      stores: {
        theme: themeSignal,
      },
      package: undefined,
      toddle: window.toddle,
      env,
      jsonPath: [], // TODO: decide if the component path is needed here
      reportFormulaEvaluation,
    }

    setupThemeSubscription(ctx.component, ctx.dataSignal, env).subscribe(
      (theme) => {
        ctx.stores.theme.set(theme)
      },
    )

    if (isContextProvider(component)) {
      // Subscribe to exposed formulas and update the component's data signal
      const formulaDataSignals = Object.fromEntries(
        Object.entries(component.formulas ?? {})
          .filter(([, formula]) => formula?.exposeInContext)
          .map(([name, formula]) => [
            name,
            dataSignal.map((data) =>
              applyFormula((formula as ComponentFormula).formula, ctx, data, [
                'formulas',
                name,
              ]),
            ),
          ]),
      )

      ctx.providers = {
        ...ctx.providers,
        [component.name]: {
          component,
          formulaDataSignals,
          ctx,
        },
      }
    }

    return ctx
  }

  initKeyListeners()

  initWheelListeners(() => mode)

  let prevSelectionRect: ReturnType<typeof getRectData>
  let prevSelectionRects: ReturnType<typeof getSelectionRectsData> = []
  let prevHighlightRect: ReturnType<typeof getRectData>

  /**
   * Sync the overlay positions with the editor.
   * This is called on each frame to account for animations and other changes.
   */
  const syncOverlayRects = () => {
    const isLivePreview = hasLivePreviewStyle()
    const selectionRects = getSelectionRectsData(
      selectedNodeIds.map((nodeId) => ({
        nodeId,
        element: getDOMNodeFromNodeId(nodeId),
      })),
      { skipRelated: isLivePreview && !isLiveGapPreview },
    )
    const selectionRect =
      selectionRects[selectionRects.length - 1]?.rect ?? null
    const highlightRect = isLivePreview
      ? prevHighlightRect
      : getRectData(getDOMNodeFromNodeId(highlightedNodeId))

    const selectionChanged =
      !fastDeepEqual(prevSelectionRect, selectionRect) ||
      !fastDeepEqual(prevSelectionRects, selectionRects)
    const highlightChanged = !fastDeepEqual(prevHighlightRect, highlightRect)

    if (selectionChanged || highlightChanged) {
      prevSelectionRect = selectionRect
      prevSelectionRects = selectionRects
      prevHighlightRect = highlightRect
      if (selectionChanged) {
        postMessageToEditor({
          type: 'selectionRect',
          rect: selectionRect,
          rects: selectionRects,
        })
      }
      if (highlightChanged) {
        postMessageToEditor({
          type: 'highlightRect',
          rect: highlightRect,
        })
      }
    }
  }

  const requestSyncOverlayRects = () => {
    if (typeof requestAnimationFrame === 'undefined') {
      syncOverlayRects()
      return
    }
    if (pendingOverlayRaf !== null) {
      return
    }
    pendingOverlayRaf = requestAnimationFrame(() => {
      pendingOverlayRaf = null
      syncOverlayRects()
    })
  }
}

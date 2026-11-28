import type {
  Component,
  ComponentData,
  CustomPropertyDefinition,
  FormulaEvaluationReporter,
  StyleVariant,
  Theme,
} from '@nordcraft/core'
import {
  appendUnit,
  applyFormula,
  isDefined,
  type FormulaContext,
  type ToddleEnv,
} from '@nordcraft/core'
import type { Signal } from '../signal/signal'
import type { ComponentContext } from '../types'
import {
  DATA_ATTR_HASH,
  DATA_ATTR_ID,
  DATA_ATTR_MODE,
  DATA_ID_SELECTED_NODE_STYLES,
  SELECTOR_SELECTED_NODE_STYLES,
} from './const'
import { lookupNodeAndAncestors } from './dom'
import {
  convertViewportUnitsToEmulatedViewportUnits,
  styleToCss,
} from './style'
import { getThemeCssBlocks } from './theme'

export const clearSelectedStyleVariant = (
  styleVariantSelection: { nodeId: string; styleVariantIndex: number } | null,
) => {
  if (styleVariantSelection) {
    const styleElem = document.head.querySelector(
      `[${DATA_ATTR_HASH}="${styleVariantSelection.nodeId}"]`,
    )
    if (styleElem) {
      document.head.removeChild(styleElem)
    }
  }
}

export const applyPreviewStyle = (options: {
  data: {
    styles: Record<string, string> | null
    perNodeStyles?: Record<string, Record<string, string>> | null
    theme?: {
      key: string
      value: Theme
    }
  }
  selectedNodeId?: string | null
  selectedNodeIds?: readonly string[]
  component: Component | null
  styleVariantSelection: { nodeId: string; styleVariantIndex: number } | null
  syncOverlayRects: () => void
}) => {
  const { styles: previewStyleStyles, perNodeStyles, theme } = options.data
  // Update or create a new style tag and set the given styles with important priority
  let styleElement = document.head.querySelector(SELECTOR_SELECTED_NODE_STYLES)

  const hasPerNodeStyles =
    Boolean(perNodeStyles) && Object.keys(perNodeStyles ?? {}).length > 0

  // Cleanup when null or empty styles are sent
  if (
    !hasPerNodeStyles &&
    (!previewStyleStyles ||
      (!theme && Object.keys(previewStyleStyles).length === 0))
  ) {
    styleElement?.remove()
    options.syncOverlayRects()
    return
  }

  if (!styleElement) {
    styleElement = document.createElement('style')
    styleElement.setAttribute(DATA_ATTR_ID, DATA_ID_SELECTED_NODE_STYLES)
    document.head.appendChild(styleElement)
  }

  // If style variant targets a pseudo-element, apply styles to it instead
  let pseudoElement = ''
  if (options.component && options.styleVariantSelection) {
    const nodeLookup = lookupNodeAndAncestors(
      options.component,
      options.styleVariantSelection.nodeId,
    )
    if (
      (nodeLookup?.node.type === 'element' ||
        nodeLookup?.node.type === 'component') &&
      nodeLookup.node.variants?.[
        options.styleVariantSelection.styleVariantIndex
      ]?.pseudoElement
    ) {
      pseudoElement = `::${nodeLookup.node.variants[options.styleVariantSelection.styleVariantIndex].pseudoElement}`
    }
  }

  // If theme property preview, then override happens at root level and with reasonable specificity.
  // Otherwise, force (!important) the style directly on the element.
  if (theme && previewStyleStyles) {
    theme.value.propertyDefinitions = Object.fromEntries(
      Object.entries(theme.value.propertyDefinitions ?? {})
        .filter(([key, val]) => isDefined(val) && previewStyleStyles[key])
        .map(([key, val]) => [
          key,
          {
            ...val,
            values: {
              ...(val?.values ?? {}),
              [theme.key]: previewStyleStyles[key],
            },
          },
        ]),
    ) as Record<string, CustomPropertyDefinition>
    const newCss = getThemeCssBlocks(theme)
    if (styleElement.textContent !== newCss) {
      styleElement.textContent = newCss
    }
  } else if (hasPerNodeStyles && perNodeStyles) {
    const newCss = Object.entries(perNodeStyles)
      .map(([nodeId, nodeStyles]) => {
        const decls = Object.entries(nodeStyles)
          .map(
            ([key, value]) =>
              `${key}: ${convertViewportUnitsToEmulatedViewportUnits(value)} !important;`,
          )
          .join('\n')
        return `[${DATA_ATTR_ID}="${nodeId}"]${pseudoElement}, [${DATA_ATTR_ID}="${nodeId}"] ~ [${DATA_ATTR_ID}^="${nodeId}("]${pseudoElement} {\n    ${decls}\n    transition: none !important;\n  }`
      })
      .join('\n')
    if (styleElement.textContent !== newCss) {
      styleElement.textContent = newCss
    }
  } else if (previewStyleStyles) {
    const targetIds =
      options.selectedNodeIds && options.selectedNodeIds.length > 0
        ? options.selectedNodeIds
        : options.selectedNodeId
          ? [options.selectedNodeId]
          : []
    if (targetIds.length === 0) {
      styleElement.remove()
      options.syncOverlayRects()
      return
    }
    const selectors = targetIds
      .map(
        (nodeId) =>
          `[${DATA_ATTR_ID}="${nodeId}"]${pseudoElement}, [${DATA_ATTR_ID}="${nodeId}"] ~ [${DATA_ATTR_ID}^="${nodeId}("]${pseudoElement}`,
      )
      .join(', ')
    const previewStyles = Object.entries(previewStyleStyles)
      .map(
        ([key, value]) =>
          `${key}: ${convertViewportUnitsToEmulatedViewportUnits(value)} !important;`,
      )
      .join('\n')
    const newCss = `${selectors} {
    ${previewStyles}
    transition: none !important;
  }`
    if (styleElement.textContent !== newCss) {
      styleElement.textContent = newCss
    }
  }
  options.syncOverlayRects()
}

export const updateSelectedStyleVariant = (options: {
  variantIndex: number | null
  selectedNodeId: string | null
  component: Component | null
  dataSignal: Signal<ComponentData>
  ctx: ComponentContext | null
  env: ToddleEnv
  getCurrentComponent: () => Component | null
  reportFormulaEvaluation?: FormulaEvaluationReporter
  currentSelection: { nodeId: string; styleVariantIndex: number } | null
}): { nodeId: string; styleVariantIndex: number } | null => {
  clearSelectedStyleVariant(options.currentSelection)
  if (
    options.selectedNodeId !== null &&
    typeof options.variantIndex === 'number'
  ) {
    const styleVariantSelection = {
      nodeId: options.selectedNodeId,
      styleVariantIndex: options.variantIndex,
    }
    const nodeLookup = lookupNodeAndAncestors(
      options.component,
      options.selectedNodeId,
    )
    if (
      nodeLookup &&
      styleVariantSelection.nodeId === options.selectedNodeId &&
      (nodeLookup.node.type === 'element' ||
        nodeLookup.node.type === 'component')
    ) {
      const selectedStyleVariant =
        nodeLookup.node.variants?.[styleVariantSelection.styleVariantIndex] ??
        ({ style: {} } as StyleVariant)
      // Add a style element specific to the selected element which
      // is only applied when the preview is in design mode
      const styleVariantCustomProperties = Object.fromEntries(
        Object.entries(
          (selectedStyleVariant as StyleVariant).customProperties ?? {},
        )
          .map(([customPropertyName, customProperty]) => [
            customPropertyName,
            appendUnit(
              applyFormula(
                customProperty.formula,
                {
                  component: options.getCurrentComponent(),
                  root: options.ctx?.root,
                  formulaCache: {},
                  package: options.ctx?.package,
                  toddle: window.toddle,
                  env: options.env,
                  // TODO: Ensure we have the node id here
                  jsonPath: [
                    'nodes',
                    '<random id>',
                    'variants',
                    styleVariantSelection.styleVariantIndex,
                    customPropertyName,
                  ],
                  reportFormulaEvaluation: options.reportFormulaEvaluation,
                } as FormulaContext,
                options.dataSignal.get(),
                [],
              ),
              customProperty.unit,
            ),
          ])
          .filter(([, value]) => isDefined(value)),
      )

      const styleElem = document.createElement('style')
      const pseudoElement = selectedStyleVariant.pseudoElement
        ? `::${selectedStyleVariant.pseudoElement}`
        : ''
      styleElem.setAttribute(DATA_ATTR_HASH, options.selectedNodeId)
      styleElem.appendChild(
        document.createTextNode(`
                        body[${DATA_ATTR_MODE}="design"] [${DATA_ATTR_ID}="${options.selectedNodeId}"]${pseudoElement} {
                          ${styleToCss({
                            ...(!pseudoElement && nodeLookup.node.style),
                            ...selectedStyleVariant.style,
                            ...styleVariantCustomProperties,
                          })}
                        }
                      `),
      )
      const existingStyleElement = document.head.querySelector(
        `[${DATA_ATTR_HASH}="${options.selectedNodeId}"]`,
      )
      if (existingStyleElement) {
        document.head.removeChild(existingStyleElement)
      }
      document.head.appendChild(styleElem)
      return styleVariantSelection
    }
  }
  return null
}

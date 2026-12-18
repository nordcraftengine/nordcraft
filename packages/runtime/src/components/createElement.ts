import type {
  ComponentData,
  ElementNodeModel,
  EventModel,
  SupportedNamespaces,
  TextNodeModel,
} from '@nordcraft/core'
import {
  applyFormula,
  DATA_ATTR_COMPONENT,
  DATA_ATTR_ID,
  DATA_ATTR_NODE_ID,
  getClassName,
  getNodeSelector,
  getPathClassName,
  isDefined,
  ROOT_NODE_ID,
  toBoolean,
  toValidClassName,
} from '@nordcraft/core'
import '@nordcraft/core/compileTime'
import { DATA_ATTR_IS_ROOT_COMPONENT } from '../editor/const'
import { handlePreviewAutofocus } from '../editor/previewAutofocus'
import { handleAction } from '../events/handleAction'
import type { Signal } from '../signal/signal'
import type { ComponentContext } from '../types'
import { getDragData } from '../utils/getDragData'
import { getElementTagName } from '../utils/getElementTagName'
import { isStaticFormula } from '../utils/isStaticFormula'
import { setAttribute } from '../utils/setAttribute'
import { bindCustomProperties } from '../utils/subscribeCustomProperty'
import type { NodeRenderer } from './createNode'
import { createNode } from './createNode'
import { claimHydratedChild, reconcileHydratedChildren } from './hydration'

// Cache class names by node definition object. Repeat items share the same
// node reference, so this avoids re-hashing identical style/variant
// objects hundreds of times per list render. WeakMap entries are collected
// when cloned page components are discarded.
const classNameByNode = new WeakMap<object, string>()

function parseClassList(val: unknown): string[] | undefined {
  const classes = toBoolean(val) ? String(val).trim() : ''
  return classes ? classes.split(/\s+/) : undefined
}

export function createElement({
  node,
  dataSignal,
  id,
  path,
  ctx,
  namespace,
  parentElement,
  instance,
  slotRepeatIndex,
  slotSuffix,
  hydration,
}: NodeRenderer<ElementNodeModel>): Element {
  const tag = getElementTagName(node, ctx, id)
  switch (tag) {
    case 'svg': {
      namespace = 'http://www.w3.org/2000/svg'
      break
    }
    case 'math': {
      namespace = 'http://www.w3.org/1998/Math/MathML'
      break
    }
  }

  // Explicitly setting a namespace has precedence over inferring it from the tag
  if (node.attrs?.['xmlns']?.type === 'value') {
    namespace = String(node.attrs['xmlns'].value) as SupportedNamespaces
  }

  const claimed =
    IS_PAGE && hydration && !hydration.sealed
      ? (claimHydratedChild(parentElement, path, hydration, tag) as
          HTMLElement | SVGElement | MathMLElement | null)
      : null
  const elem =
    claimed ??
    (namespace
      ? (document.createElementNS(namespace, tag) as SVGElement | MathMLElement)
      : document.createElement(tag))
  if (IS_PAGE && hydration && !hydration.sealed && !claimed) {
    hydration.adopted.add(elem)
  }
  const nodeTag = node.tag.toLowerCase()
  if (
    IS_PAGE &&
    claimed &&
    ((namespace && namespace !== 'http://www.w3.org/1999/xhtml') ||
      nodeTag === 'option')
  ) {
    // Raw text inside svg/math or parser-stripped <option> text has no stable
    // anchors, so remove any SSR text nodes while keeping child elements intact.
    for (let i = elem.childNodes.length - 1; i >= 0; i--) {
      const childNode = elem.childNodes[i]!
      if (childNode.nodeType === Node.TEXT_NODE) {
        childNode.remove()
      }
    }
  }

  const formulaCtx =
    IS_PREVIEW && (ctx.reportFormulaEvaluation || ctx.jsonPath)
      ? {
          component: ctx.component,
          formulaCache: ctx.formulaCache,
          root: ctx.root,
          package: ctx.package,
          toddle: ctx.toddle,
          env: ctx.env,
          reportFormulaEvaluation: ctx.reportFormulaEvaluation,
        }
      : ctx

  if (
    IS_PREVIEW &&
    ctx.env?.runtime === 'preview' &&
    isDefined(ctx.component?.nodes)
  ) {
    let slotName: string | undefined | null
    let hasSlotElements = false

    for (const node of Object.values(ctx.component.nodes)) {
      if (node?.type !== 'slot') continue

      hasSlotElements = true

      if (node.children?.includes(id)) {
        slotName = node?.name ?? 'default'
      }

      if (slotName) break
    }

    if (isDefined(slotName)) {
      elem.setAttribute('data-node-slot-name', slotName)
    }

    if (hasSlotElements && id === ROOT_NODE_ID) {
      elem.setAttribute('data-has-slots-elements', 'true')
      const slotNodes = Object.values(ctx.component.nodes).filter(
        (node) => node?.type === 'slot',
      )
      if (slotNodes.length === 1) {
        const onlySlot = slotNodes[0]
        elem.setAttribute(
          'data-single-slot-name',
          (onlySlot as { name?: string | null })?.name ?? 'default',
        )
      } else if (slotNodes.length > 1) {
        // Drop target when no slot shows placeholder content: the default
        // slot, or the first slot when there is no default slot.
        const names = slotNodes.map(
          (node) => (node as { name?: string | null })?.name ?? 'default',
        )
        elem.setAttribute(
          'data-fallback-slot-name',
          names.includes('default') ? 'default' : names[0],
        )
      }
    }
  }
  if (!claimed) {
    if (IS_PREVIEW && ctx.isRootComponent) {
      elem.setAttribute(DATA_ATTR_IS_ROOT_COMPONENT, 'true')
    }
    elem.setAttribute(DATA_ATTR_NODE_ID, id)
    if (path) {
      elem.setAttribute(DATA_ATTR_ID, path)
    }
    if (IS_PREVIEW && ctx.isRootComponent === false && id !== ROOT_NODE_ID) {
      elem.setAttribute(DATA_ATTR_COMPONENT, ctx.component.name)
    }
  }

  // class names are baked during preprocessing, except for in editor-preview where we generate them on the fly
  // Check the per-node cache first to avoid the `variants.some(...)` closure
  // and re-hashing styles/variants on every repeat instance (200x per list).
  let initialClasses = ''
  if (!claimed) {
    let cachedClass = classNameByNode.get(node)
    if (cachedClass === undefined) {
      cachedClass =
        node.style || node.variants?.some((v) => v.style)
          ? getClassName([node.style, node.variants])
          : ''
      classNameByNode.set(node, cachedClass)
    }
    initialClasses = cachedClass
  }

  let hasDynamicCustomProperties = false
  if (instance && id === ROOT_NODE_ID) {
    for (const key in instance) {
      if (!claimed) {
        const cls = toValidClassName(`${key}:${instance[key]}`)
        initialClasses = initialClasses ? `${initialClasses} ${cls}` : cls
      }
      // TODO: We should forward info on whether the instance has dynamic custom properties, but for now we assume that if the instance has any custom properties, they are dynamic.
      hasDynamicCustomProperties = true
    }
  }

  if (node.customProperties) {
    const hasDynamicNodeCustomProperties = bindCustomProperties(
      node.customProperties,
      () => {
        const baseSelector = getNodeSelector(path)
        return IS_CUSTOM_ELEMENT && ctx.isRootComponent && path === '0'
          ? `${baseSelector}, :host`
          : baseSelector
      },
      {
        dataSignal,
        formulaCtx,
        ctx,
        reportPrefix:
          IS_PREVIEW && ctx.reportFormulaEvaluation
            ? ['nodes', id, 'customProperties']
            : undefined,
      },
    )
    if (hasDynamicNodeCustomProperties) {
      hasDynamicCustomProperties = true
    }
  }

  const variants = node.variants
  if (variants) {
    for (let variantIndex = 0; variantIndex < variants.length; variantIndex++) {
      const variant = variants[variantIndex]!
      if (variant.customProperties) {
        const hasDynamicVariantCustomProperties = bindCustomProperties(
          variant.customProperties,
          () => getNodeSelector(path, { variant }),
          {
            variant,
            dataSignal,
            formulaCtx,
            ctx,
            reportPrefix:
              IS_PREVIEW && ctx.reportFormulaEvaluation
                ? ['nodes', id, 'variants', variantIndex, 'customProperties']
                : undefined,
          },
        )
        if (hasDynamicVariantCustomProperties) {
          hasDynamicCustomProperties = true
        }
      }
    }
  }

  if (!claimed && path && hasDynamicCustomProperties) {
    const cls = getPathClassName(path)
    initialClasses = initialClasses ? `${initialClasses} ${cls}` : cls
  }
  if (!claimed && initialClasses) {
    elem.setAttribute('class', initialClasses)
  }
  if (node.classes) {
    for (const className in node.classes) {
      const formula = node.classes[className].formula
      if (formula) {
        if (isStaticFormula(formula)) {
          if (toBoolean(formula.value)) {
            elem.classList.add(className)
          }
        } else {
          const classPath =
            IS_PREVIEW && ctx.reportFormulaEvaluation
              ? ['nodes', id, 'classes', className, 'formula']
              : undefined
          dataSignal.subscribeMap(
            (data) =>
              toBoolean(applyFormula(formula, formulaCtx, data, classPath)),
            (classEnabled) =>
              classEnabled
                ? elem.classList.add(className)
                : elem.classList.remove(className),
          )
        }
      } else {
        elem.classList.add(className)
      }
    }
  }

  const attrs = node.attrs
  if (attrs) {
    for (const attr in attrs) {
      const value = attrs[attr]
      if (!isDefined(value)) {
        continue
      }
      if (
        attr === DATA_ATTR_ID ||
        attr === DATA_ATTR_NODE_ID ||
        attr === DATA_ATTR_COMPONENT
      ) {
        continue
      }
      if (IS_PREVIEW && attr === 'autofocus' && ctx.toddle._preview) {
        handlePreviewAutofocus({
          elem,
          attr,
          value,
          dataSignal,
          id,
          ctx,
        })
        continue
      }
      if (value.type === 'value') {
        if (!claimed || attr === 'value') {
          if (attr === 'class') {
            const classes = parseClassList(value.value)
            if (classes) {
              elem.classList.add(...classes)
            }
          } else {
            setAttribute(elem, attr, value.value)
          }
        }
      } else {
        const attrPath =
          IS_PREVIEW && ctx.reportFormulaEvaluation
            ? ['nodes', id, 'attrs', attr]
            : undefined
        // For `attrs.class`, track and update only its classes via classList
        // so built-in classes (style hashes, node.classes, instance classes,
        // and custom property path classes) are preserved.
        let prevClasses: string[] | undefined
        dataSignal.subscribeMap(
          (data) => {
            const val = applyFormula(value, formulaCtx, data, attrPath)
            if (IS_PREVIEW && attrPath) {
              ctx.reportFormulaEvaluation?.(attrPath, val, ctx)
            }
            return val
          },
          attr === 'class'
            ? (val) => {
                if (prevClasses) {
                  elem.classList.remove(...prevClasses)
                }
                prevClasses = parseClassList(val)
                if (prevClasses) {
                  elem.classList.add(...prevClasses)
                }
              }
            : (val) => {
                setAttribute(elem, attr, val)
              },
        )
      }
    }
  }

  const styleVariables = node['style-variables']
  if (styleVariables) {
    for (let i = 0; i < styleVariables.length; i++) {
      const styleVariable = styleVariables[i]!
      const { name, formula, unit } = styleVariable
      if (isStaticFormula(formula)) {
        const staticValue: any = formula.value
        elem.style.setProperty(
          `--${name}`,
          unit ? staticValue + unit : staticValue,
        )
        continue
      }
      const styleVarPath =
        IS_PREVIEW && ctx.reportFormulaEvaluation
          ? ['nodes', id, 'style-variables', i, 'formula']
          : undefined
      dataSignal.subscribeMap(
        (data) => {
          const value = applyFormula(formula, formulaCtx, data, styleVarPath)
          if (IS_PREVIEW && styleVarPath) {
            ctx.reportFormulaEvaluation?.(styleVarPath, value, ctx)
          }
          return unit ? value + unit : value
        },
        (value) => elem.style.setProperty(`--${name}`, value),
      )
    }
  }

  for (const key in node.events) {
    const event = node.events[key]
    if (!event) {
      continue
    }

    elem.addEventListener(
      event.trigger,
      getEventHandler({ event, dataSignal, ctx }),
      { signal: ctx.abortSignal },
    )
  }

  // for script, style & SVG<text> tags we only render text child.
  // this can be removed once we fix the editor to handle raw text nodes without wrapping <span>
  if (nodeTag === 'script' || nodeTag === 'style') {
    const textNodes: TextNodeModel[] = []
    let hasDynamicText = false
    for (const childId of node.children ?? []) {
      const childNode = ctx.component.nodes?.[childId]
      if (childNode?.type === 'text') {
        textNodes.push(childNode)
        hasDynamicText ||= !isStaticFormula(childNode.value)
      }
    }
    const getText = (data: ComponentData) => {
      let text = ''
      for (let i = 0; i < textNodes.length; i++) {
        const val = textNodes[i]!.value
        text += isStaticFormula(val)
          ? String(val.value)
          : String(applyFormula(val, formulaCtx, data))
      }
      return text
    }
    if (hasDynamicText) {
      dataSignal.subscribeMap(getText, (text) => {
        elem.textContent = text
      })
    } else {
      elem.textContent = getText(dataSignal.get())
    }
  } else if (node.children?.length) {
    const children = node.children
    const childNodes =
      IS_PAGE && claimed && elem.childNodes.length > 0
        ? ([] as (Element | Text)[])
        : undefined
    for (let i = 0; i < children.length; i++) {
      const child = children[i]!
      const nodes = createNode({
        parentElement: elem,
        id: child,
        path: path + '.' + i,
        dataSignal,
        ctx:
          IS_PREVIEW && ctx.reportFormulaEvaluation
            ? { ...ctx, jsonPath: ['nodes', child] }
            : ctx,
        namespace,
        instance,
        slotRepeatIndex,
        slotSuffix,
        hydration,
      })
      for (let j = 0; j < nodes.length; j++) {
        if (IS_PAGE && childNodes) {
          childNodes.push(nodes[j]!)
        } else {
          elem.appendChild(nodes[j]!)
        }
      }
    }
    if (IS_PAGE && childNodes) {
      if (elem.childNodes.length === 0) {
        for (let i = 0; i < childNodes.length; i++) {
          elem.appendChild(childNodes[i]!)
        }
      } else {
        reconcileHydratedChildren(elem, childNodes, hydration!)
      }
    }
  }
  return elem
}

const getEventHandler =
  ({
    event,
    dataSignal,
    ctx,
  }: {
    event: EventModel
    dataSignal: Signal<ComponentData>
    ctx: ComponentContext
  }) =>
  (e: Event) => {
    // Hoisted out of the per-action loop: event payload extraction is
    // idempotent and event-scoped, so running it once per event instead of
    // once per action is behavior-identical and cheaper.
    if (e instanceof DragEvent) {
      ;(e as any).data = getDragData(e)
    }
    if (e instanceof ClipboardEvent) {
      try {
        ;(e as any).data = Array.from(e.clipboardData?.items ?? []).reduce<
          Record<string, any>
        >((dragData, item) => {
          try {
            dragData[item.type] = JSON.parse(
              e.clipboardData?.getData(item.type) as any,
            )
          } catch {
            dragData[item.type] = e.clipboardData?.getData(item.type)
          }
          return dragData
        }, {})
      } catch (e) {
        // eslint-disable-next-line no-console
        console.error('Could not get paste data', e)
      }
    }
    const actions = event?.actions
    if (actions) {
      for (let i = 0; i < actions.length; i++) {
        void handleAction(
          actions[i]!,
          { ...dataSignal.get(), Event: e },
          ctx,
          e,
        )
      }
    }
    return false
  }

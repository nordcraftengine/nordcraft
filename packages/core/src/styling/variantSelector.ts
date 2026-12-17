import type {
  CustomProperty,
  CustomPropertyName,
  MediaQuery,
  NodeStyleModel,
} from '../component/component.types'
import type { Nullable } from '../types'

export type Shadow = {
  x: number
  y: number
  blur: number
  spread: number
  color: string
  inset: boolean
}

export type Filter =
  | {
      name: 'Blur'
      radius: number
    }
  | {
      name: 'Opacity'
      percent: number
    }

export interface StyleVariant {
  'even-child'?: Nullable<boolean>
  'first-child'?: Nullable<boolean>
  'first-of-type'?: Nullable<boolean>
  'focus-visible'?: Nullable<boolean>
  'focus-within'?: Nullable<boolean>
  'last-child'?: Nullable<boolean>
  'last-of-type'?: Nullable<boolean>
  'nth-child(even)'?: Nullable<boolean>
  'popover-open'?: Nullable<boolean>
  active?: Nullable<boolean>
  autofill?: Nullable<boolean>
  breakpoint?: Nullable<'small' | 'medium' | 'large'>
  checked?: Nullable<boolean>
  class?: Nullable<string>
  className?: Nullable<string>
  customProperties?: Nullable<Record<CustomPropertyName, CustomProperty>>
  disabled?: Nullable<boolean>
  empty?: Nullable<boolean>
  evenChild?: Nullable<boolean>
  firstChild?: Nullable<boolean>
  focus?: Nullable<boolean>
  focusWithin?: Nullable<boolean>
  hover?: Nullable<boolean>
  id?: Nullable<string>
  invalid?: Nullable<boolean>
  lastChild?: Nullable<boolean>
  link?: Nullable<boolean>
  mediaQuery?: Nullable<MediaQuery>
  pseudoElement?: Nullable<string>
  startingStyle?: Nullable<boolean>
  style: Nullable<NodeStyleModel>
  visited?: Nullable<boolean>
}

export const variantSelector = (variant: StyleVariant) => {
  let selector = ''
  const className = variant.className ?? variant['class']
  if (className) {
    selector += `.${className}`
  }
  if (
    variant.evenChild ??
    variant['even-child'] ??
    variant['nth-child(even)']
  ) {
    selector += ':nth-child(even)'
  }
  if (variant.firstChild ?? variant['first-child']) {
    selector += ':first-child'
  }
  if (variant.focusWithin ?? variant['focus-within']) {
    selector += ':focus-within'
  }
  if (variant.lastChild ?? variant['last-child']) {
    selector += ':last-child'
  }
  if (variant.active) {
    selector += ':active'
  }
  if (variant.autofill) {
    selector += ':is(:-webkit-autofill, :autofill)'
  }
  if (variant.checked) {
    selector += ':checked'
  }
  if (variant.disabled) {
    selector += ':disabled'
  }
  if (variant.empty) {
    selector += ':empty'
  }
  if (variant.focus) {
    selector += ':focus'
  }
  if (variant.hover) {
    selector += ':hover'
  }
  if (variant.invalid) {
    selector += ':invalid'
  }
  if (variant.link) {
    selector += ':link'
  }
  if (variant.visited) {
    selector += ':visited'
  }
  if (variant['first-of-type']) {
    selector += ':first-of-type'
  }
  if (variant['focus-visible']) {
    selector += ':focus-visible'
  }
  if (variant['last-of-type']) {
    selector += ':last-of-type'
  }
  if (variant['popover-open']) {
    selector += ':popover-open'
  }
  if (variant.pseudoElement) {
    selector += `::${variant.pseudoElement}`
  }
  return selector
}

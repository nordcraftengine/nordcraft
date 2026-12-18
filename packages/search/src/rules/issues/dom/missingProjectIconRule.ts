import {
  HeadTagTypes,
  isFormula,
  isPageComponent,
  type Formula,
  type MetaEntry,
  type Nullable,
  type PageComponent,
} from '@nordcraft/core'
import type { IssueRule, ProjectConfigNode } from '../../../types'

const ICON_REL_TOKENS = new Set([
  'icon',
  'apple-touch-icon',
  'apple-touch-icon-precomposed',
  'mask-icon',
])

const hasNonEmptyFormula = (formula: Nullable<Formula>) =>
  isFormula(formula) &&
  (formula.type !== 'value' ||
    (typeof formula.value === 'string' && formula.value.trim().length > 0))

const isIconMetaEntry = (entry: MetaEntry) => {
  if (entry.tag !== HeadTagTypes.Link) {
    return false
  }
  if (
    isFormula(entry.enabled) &&
    entry.enabled.type === 'value' &&
    !entry.enabled.value
  ) {
    return false
  }
  let hasIconRel = false
  let hasHref = false
  for (const [key, formula] of Object.entries(entry.attrs ?? {})) {
    const lowerKey = key.toLowerCase()
    if (
      lowerKey === 'rel' &&
      isFormula(formula) &&
      formula.type === 'value' &&
      typeof formula.value === 'string' &&
      formula.value
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .some((token) => ICON_REL_TOKENS.has(token))
    ) {
      hasIconRel = true
    } else if (lowerKey === 'href' && hasNonEmptyFormula(formula)) {
      hasHref = true
    }
    if (hasIconRel && hasHref) {
      return true
    }
  }
  return false
}

const pageHasIconMetaTag = (page: PageComponent) =>
  Object.values(page.route.info?.meta ?? {}).some(isIconMetaEntry)

export const missingProjectIconRule: IssueRule<unknown, ProjectConfigNode> = {
  code: 'missing project icon',
  level: 'warning',
  category: 'SEO',
  nodeTypes: 'project-config',
  visit: (report, { path, files }) => {
    const pages: PageComponent[] = []
    for (const component of Object.values(files.components)) {
      if (component && isPageComponent(component)) {
        pages.push(component)
      }
    }
    if (pages.length === 0) {
      return
    }

    if (hasNonEmptyFormula(files.config?.meta?.icon?.formula)) {
      return
    }

    if (pages.every(pageHasIconMetaTag)) {
      return
    }

    report({
      path: [...path, 'meta', 'icon'],
      info: {
        title: 'Missing project icon',
        description:
          'This project has no icon configured. Add a project icon in project settings or declare an icon `<link>` tag in the head of every page.',
      },
    })
  },
}

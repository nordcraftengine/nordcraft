import type { ComponentAPI, Nullable } from '@nordcraft/core'
import { isDefined, sortApiEntries as sortApiEntryList } from '@nordcraft/core'

export const sortApis = (apis: Array<[string, ComponentAPI]>) =>
  sortApiEntryList(apis)

export const sortApiEntries = (
  apis: Nullable<Record<string, Nullable<ComponentAPI>>>,
) => {
  const entries: Array<[string, ComponentAPI]> = []
  for (const name in apis) {
    const api = apis[name]
    if (isDefined(api)) {
      entries.push([name, api])
    }
  }
  return sortApiEntryList(entries)
}

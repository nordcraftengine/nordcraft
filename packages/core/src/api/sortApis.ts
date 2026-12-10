import type { Nullable } from '../types'
import { isDefined } from '../utils/util'
import type { ComponentAPI } from './apiTypes'

/**
 * Topologically sorts API entries by their `dependsOn` references using post-order DFS.
 * - Independent entries preserve their original relative order.
 * - Dependencies not present in the input (or self-references) are ignored.
 * - Cyclic entries are preserved without infinite recursion.
 * - Null/undefined entries are placed at the end in original order.
 */
export const sortApiEntries = <T extends Nullable<ComponentAPI>>(
  apis: ReadonlyArray<[string, T]>,
) => {
  if (apis.length <= 1) {
    return [...apis]
  }
  const byId = new Map<string, number>()
  const nullish: Array<[string, T]> = []
  for (let i = 0; i < apis.length; i++) {
    const entry = apis[i]!
    const api: Nullable<ComponentAPI> = entry[1]
    if (isDefined(api)) {
      byId.set(entry[0], i)
      if (!byId.has(api.name)) {
        byId.set(api.name, i)
      }
    } else {
      nullish.push(entry)
    }
  }
  // 0 = unvisited, 1 = visiting, 2 = visited
  const state = new Uint8Array(apis.length)
  const sorted: Array<[string, T]> = []
  const visit = (i: number) => {
    if (state[i] !== 0) {
      return
    }
    const api: Nullable<ComponentAPI> = apis[i]![1]
    if (!isDefined(api)) {
      return
    }
    state[i] = 1
    if (api.dependsOn) {
      for (let j = 0; j < api.dependsOn.length; j++) {
        const depIdx = byId.get(api.dependsOn[j]!)
        if (depIdx !== undefined) {
          visit(depIdx)
        }
      }
    }
    state[i] = 2
    sorted.push(apis[i]!)
  }
  for (let i = 0; i < apis.length; i++) {
    visit(i)
  }
  return nullish.length > 0 ? sorted.concat(nullish) : sorted
}

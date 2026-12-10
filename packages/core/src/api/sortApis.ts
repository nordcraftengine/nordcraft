import type { Nullable } from '../types'
import { isDefined } from '../utils/util'
import type { ComponentAPI } from './apiTypes'

/**
 * Topologically sorts API entries by their `dependsOn` references using Kahn's algorithm.
 * - Independent entries preserve their original relative order.
 * - Dependencies not present in the input (or self-references) are ignored.
 * - Cyclic entries are appended in original order after all acyclic entries.
 * - Null/undefined entries are placed at the end in original order.
 */
export const sortApiEntries = <T extends Nullable<ComponentAPI>>(
  apis: ReadonlyArray<[string, T]>,
) => {
  if (apis.length <= 1) {
    return [...apis]
  }

  const definedEntries: Array<[string, T]> = []
  const definedApis: ComponentAPI[] = []
  const nullishEntries: Array<[string, T]> = []
  let hasDependencies = false

  for (let i = 0; i < apis.length; i++) {
    const entry = apis[i]!
    const api: Nullable<ComponentAPI> = entry[1]
    if (isDefined(api)) {
      definedEntries.push(entry)
      definedApis.push(api)
      if ((api.dependsOn?.length ?? 0) > 0) {
        hasDependencies = true
      }
    } else {
      nullishEntries.push(entry)
    }
  }

  if (!hasDependencies || definedEntries.length <= 1) {
    return nullishEntries.length === 0
      ? definedEntries
      : [...definedEntries, ...nullishEntries]
  }

  const count = definedEntries.length
  const indexById = new Map<string, number>()
  for (let i = 0; i < count; i++) {
    indexById.set(definedEntries[i]![0], i)
  }
  for (let i = 0; i < count; i++) {
    const name = definedApis[i]!.name
    if (!indexById.has(name)) {
      indexById.set(name, i)
    }
  }

  const inDegree = new Array<number>(count).fill(0)
  const dependents = new Array<number[] | undefined>(count)

  for (let i = 0; i < count; i++) {
    const deps = definedApis[i]!.dependsOn
    if (!deps || deps.length === 0) {
      continue
    }
    const seen = deps.length > 1 ? new Set<number>() : undefined
    for (let j = 0; j < deps.length; j++) {
      const depIndex = indexById.get(deps[j]!)
      if (depIndex === undefined || depIndex === i) {
        continue
      }
      if (seen) {
        if (seen.has(depIndex)) {
          continue
        }
        seen.add(depIndex)
      }
      inDegree[i] = inDegree[i]! + 1
      const list = dependents[depIndex]
      if (list) {
        list.push(i)
      } else {
        dependents[depIndex] = [i]
      }
    }
  }

  const queue: number[] = []
  for (let i = 0; i < count; i++) {
    if (inDegree[i] === 0) {
      queue.push(i)
    }
  }

  const sorted: Array<[string, T]> = []
  for (let head = 0; head < queue.length; head++) {
    const idx = queue[head]!
    sorted.push(definedEntries[idx]!)
    const nextList = dependents[idx]
    if (nextList) {
      for (let j = 0; j < nextList.length; j++) {
        const dependentIdx = nextList[j]!
        const nextDegree = inDegree[dependentIdx]! - 1
        inDegree[dependentIdx] = nextDegree
        if (nextDegree === 0) {
          queue.push(dependentIdx)
        }
      }
    }
  }

  // Append any entries remaining in cycles in their original order
  if (sorted.length < count) {
    for (let i = 0; i < count; i++) {
      if (inDegree[i]! > 0) {
        sorted.push(definedEntries[i]!)
      }
    }
  }

  for (let i = 0; i < nullishEntries.length; i++) {
    sorted.push(nullishEntries[i]!)
  }

  return sorted
}

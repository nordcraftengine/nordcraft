import { describe, expect, test } from 'bun:test'
import {
  areSelectedNodeIdsEqual,
  getSingleSelectedNodeId,
  normalizeSelectedNodeIds,
} from './selection'

describe('normalizeSelectedNodeIds', () => {
  test('prefers selectedNodeIds array when provided and deduplicates preserving order', () => {
    expect(
      normalizeSelectedNodeIds({
        selectedNodeId: '0.0',
        selectedNodeIds: ['0.1', '0.2', '0.1', ''],
      }),
    ).toEqual(['0.1', '0.2'])
  })

  test('returns empty array when selectedNodeIds is explicitly empty even if selectedNodeId is set', () => {
    expect(
      normalizeSelectedNodeIds({
        selectedNodeId: '0.0',
        selectedNodeIds: [],
      }),
    ).toEqual([])
  })

  test('falls back to selectedNodeId when selectedNodeIds is undefined', () => {
    expect(
      normalizeSelectedNodeIds({
        selectedNodeId: '0.1',
      }),
    ).toEqual(['0.1'])
  })

  test('returns empty array when both are null or undefined', () => {
    expect(
      normalizeSelectedNodeIds({
        selectedNodeId: null,
      }),
    ).toEqual([])
  })
})

describe('getSingleSelectedNodeId', () => {
  test('returns the single ID when exactly one node is selected', () => {
    expect(getSingleSelectedNodeId(['0.1'])).toBe('0.1')
  })

  test('returns null when zero or multiple nodes are selected', () => {
    expect(getSingleSelectedNodeId([])).toBeNull()
    expect(getSingleSelectedNodeId(['0.1', '0.2'])).toBeNull()
  })
})

describe('areSelectedNodeIdsEqual', () => {
  test('returns true for identical arrays in the same order', () => {
    expect(areSelectedNodeIdsEqual(['0.1', '0.2'], ['0.1', '0.2'])).toBe(true)
    expect(areSelectedNodeIdsEqual([], [])).toBe(true)
  })

  test('returns false when length, order, or items differ', () => {
    expect(areSelectedNodeIdsEqual(['0.1'], ['0.1', '0.2'])).toBe(false)
    expect(areSelectedNodeIdsEqual(['0.1', '0.2'], ['0.2', '0.1'])).toBe(false)
    expect(areSelectedNodeIdsEqual(['0.1'], ['0.2'])).toBe(false)
  })
})

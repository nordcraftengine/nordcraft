import { describe, expect, test } from 'bun:test'
import { createPathIndex, matchPath } from './helpers'

type Path = (string | number)[]

const matchAll = (pathsToVisit: Path[], paths: Path[]) => {
  const index = createPathIndex(pathsToVisit)
  return paths.map((path) => matchPath(index, path))
}

describe('matchPath', () => {
  test('should match paths equal to, above or below a listed path', () => {
    expect(
      matchAll(
        [
          ['components', 'Button'],
          ['components', 'Input'],
        ],
        [
          ['components', 'Button', 'attrs', 'attr1', 'testValue'],
          ['components', 'Input'],
          ['components', 'Button', 'formulas'],
          ['components'],
          [],
        ],
      ),
    ).toEqual(['tree', 'exact', 'tree', 'tree', 'tree'])
  })

  test('should match ancestors of a deep path', () => {
    expect(
      matchAll(
        [
          [
            'components',
            'project-sidebar-item',
            'formulas',
            'p_Z1PzOcDop79KGafQ7Lm',
            'formula',
          ],
        ],
        [
          ['components', 'project-sidebar-item'],
          ['components', 'project-sidebar-item', 'formulas', 'other'],
        ],
      ),
    ).toEqual(['tree', 'none'])
  })

  test('should not match paths unrelated to every listed path', () => {
    expect(
      matchAll(
        [
          ['components', 'Button'],
          ['components', 'Input'],
        ],
        [
          ['components', 'Card'],
          ['components', 'project-sidebar-item'],
          ['formulas', 'Button'],
        ],
      ),
    ).toEqual(['none', 'none', 'none'])
  })

  test('should match every path, but none exactly, when no paths are listed', () => {
    expect(matchAll([], [[], ['components', 'Button']])).toEqual([
      'tree',
      'tree',
    ])
  })

  test('should match every path when an empty path is listed', () => {
    expect(
      matchAll(
        [[], ['components', 'Button']],
        [[], ['components', 'Button'], ['components', 'Card']],
      ),
    ).toEqual(['exact', 'exact', 'tree'])
  })

  test('should match both a listed path and its listed descendant exactly', () => {
    const parent = ['components', 'Button']
    const descendant = ['components', 'Button', 'nodes', 'root']
    const paths = [
      parent,
      ['components', 'Button', 'nodes'],
      descendant,
      ['components', 'Button', 'nodes', 'other'],
    ]
    expect({
      parentFirst: matchAll([parent, descendant], paths),
      descendantFirst: matchAll([descendant, parent], paths),
    }).toEqual({
      parentFirst: ['exact', 'tree', 'exact', 'tree'],
      descendantFirst: ['exact', 'tree', 'exact', 'tree'],
    })
  })

  test('should support duplicate paths', () => {
    expect(
      matchAll(
        [
          ['components', 'Button'],
          ['components', 'Button'],
        ],
        [
          ['components', 'Button'],
          ['components', 'Card'],
        ],
      ),
    ).toEqual(['exact', 'none'])
  })

  test('should distinguish numeric segments from string segments', () => {
    expect(
      matchAll(
        [
          ['events', 0],
          ['variants', '0'],
        ],
        [
          ['events', 0],
          ['events', '0'],
          ['variants', 0],
          ['variants', '0'],
        ],
      ),
    ).toEqual(['exact', 'none', 'none', 'exact'])
  })

  test('should not confuse names containing separators or prototype keys', () => {
    expect(
      matchAll(
        [['components', 'a/b']],
        [
          ['components', 'a/b'],
          ['components', 'a', 'b'],
          ['components', '__proto__'],
          ['constructor'],
        ],
      ),
    ).toEqual(['exact', 'none', 'none', 'none'])
  })
})

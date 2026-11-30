import type { ProjectFiles } from '@nordcraft/ssr'
import { describe, expect, test } from 'bun:test'
import { findSearch } from './findSearch'
import type { SearchResponse } from './types'

const files: ProjectFiles = {
  components: {},
  formulas: {},
  instructions: {
    'brand-voice': {
      description: 'Tone and wording rules for user-facing copy',
      mode: 'onDemand',
      agents: ['build'],
      content: 'Write in a friendly tone.',
    },
    old: {
      description: 'Outdated notes',
      mode: 'never',
      content: 'Ignore this.',
    },
  },
}

const search = async (query: string) => {
  const responses: SearchResponse[] = []
  await findSearch(
    { id: 'test', query, files, options: { batchSize: 'all' } },
    (response) => responses.push(response),
  )
  return responses
}

describe('findSearch', () => {
  describe('project instructions', () => {
    test('plain text search does not match the agents field', async () => {
      expect(await search('build')).toEqual([
        { id: 'test', results: [], complete: true },
      ])
    })

    test('plain text search does not match the mode field', async () => {
      expect(await search('never')).toEqual([
        { id: 'test', results: [], complete: true },
      ])
    })

    test('programmatic search still matches the mode field', async () => {
      expect(await search('<project-instruction>mode:"never"')).toEqual([
        {
          id: 'test',
          results: [
            {
              path: ['instructions', 'old'],
              details: {
                context: { before: '', matched: 'never', after: '' },
                field: 'mode',
                nodeType: 'project-instruction',
              },
            },
          ],
          complete: true,
        },
      ])
    })
  })
})

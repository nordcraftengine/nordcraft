import { describe, expect, test } from 'bun:test'

import type { Component } from '../packages/core/dist/component/component.types'
import type { ProjectFiles } from '../packages/ssr/dist/ssr.types'
import {
  formatSignedBytes,
  formatSizeChange,
  isCompressionClean,
  measureProjectFiles,
  renderCompressionMarkdown,
  summarizeCompressionBenchmark,
  type CompressionFixtureResult,
  type CompressionFixtureSummary,
} from './compression'
import { COMPRESSION_BENCHMARK_FIXTURES } from './compressionCases'

const stripTestValue = (component: Component): Component =>
  JSON.parse(
    JSON.stringify(component, (key, value) =>
      key === 'testValue' || key === 'dummyEvent' ? undefined : value,
    ),
  ) as Component

const createFiles = (): ProjectFiles => ({
  components: {
    HomePage: {
      name: 'HomePage',
      nodes: {
        root: {
          type: 'text',
          value: { type: 'value', value: 'Hello' },
        },
      },
      attributes: {
        title: {
          name: 'title',
          testValue: 'a very long default attribute test value for compression',
        },
      },
    },
  },
  packages: {
    shared: {
      manifest: { name: 'shared', commit: 'abc123' },
      components: {
        Card: {
          name: 'shared/Card',
          nodes: {},
          events: [
            {
              name: 'click',
              dummyEvent: { payload: 'editor-only dummy event payload' },
            },
          ],
        },
      },
    },
  },
})

const createResult = (
  overrides: Partial<CompressionFixtureResult> = {},
): CompressionFixtureResult => ({
  id: 'fixture',
  name: 'Fixture',
  componentCount: 1,
  originalBytes: 1000,
  strippedBytes: 500,
  savedBytes: 500,
  reductionPercent: 50,
  originalGzipBytes: 400,
  strippedGzipBytes: 200,
  gzipSavedBytes: 200,
  gzipReductionPercent: 50,
  ...overrides,
})

describe('measureProjectFiles', () => {
  test('measures raw and gzip size reduction across project and package components', () => {
    const files = createFiles()
    const metrics = measureProjectFiles(files, stripTestValue)

    expect(metrics.componentCount).toBe(2)
    expect(metrics.savedBytes).toBe(
      metrics.originalBytes - metrics.strippedBytes,
    )
    expect(metrics.savedBytes).toBeGreaterThan(0)
    expect(metrics.reductionPercent).toBeCloseTo(
      (metrics.savedBytes / metrics.originalBytes) * 100,
    )
    expect(metrics.gzipSavedBytes).toBe(
      metrics.originalGzipBytes - metrics.strippedGzipBytes,
    )
    expect(metrics.gzipSavedBytes).toBeGreaterThan(0)
    expect(metrics.gzipReductionPercent).toBeCloseTo(
      (metrics.gzipSavedBytes / metrics.originalGzipBytes) * 100,
    )
  })

  test('reports zero reduction when the stripper is a no-op', () => {
    const files = createFiles()
    const metrics = measureProjectFiles(
      files,
      (component: Component) => component,
    )

    expect(metrics).toEqual({
      componentCount: 2,
      originalBytes: metrics.originalBytes,
      strippedBytes: metrics.originalBytes,
      savedBytes: 0,
      reductionPercent: 0,
      originalGzipBytes: metrics.originalGzipBytes,
      strippedGzipBytes: metrics.originalGzipBytes,
      gzipSavedBytes: 0,
      gzipReductionPercent: 0,
    })
  })
})

describe('summarizeCompressionBenchmark', () => {
  const summarize = ({
    baseResults,
    headResults,
    noiseThresholdPercent = 0.05,
    maxRegressionPercent = 0.5,
  }: {
    baseResults: CompressionFixtureResult[] | undefined
    headResults: CompressionFixtureResult[]
    noiseThresholdPercent?: number
    maxRegressionPercent?: number
  }) =>
    summarizeCompressionBenchmark({
      baseResults,
      headResults,
      noiseThresholdPercent,
      maxRegressionPercent,
    })

  test('marks head-only runs as a baseline', () => {
    const results = summarize({
      baseResults: undefined,
      headResults: [createResult()],
    })

    expect(results).toEqual([
      {
        ...createResult(),
        mode: 'head-only',
        deltaStrippedBytes: Number.NaN,
        deltaStrippedPercent: Number.NaN,
        deltaReductionPercent: Number.NaN,
        deltaStrippedGzipBytes: Number.NaN,
        deltaGzipReductionPercent: Number.NaN,
        status: '1:1',
        verdict: '📊 Baseline (head-only)',
      },
    ] satisfies CompressionFixtureSummary[])
  })

  test('treats identical output as 1:1', () => {
    const results = summarize({
      baseResults: [createResult()],
      headResults: [createResult()],
    })

    expect(results).toEqual([
      {
        ...createResult(),
        mode: 'comparison',
        deltaStrippedBytes: 0,
        deltaStrippedPercent: 0,
        deltaReductionPercent: 0,
        deltaStrippedGzipBytes: 0,
        deltaGzipReductionPercent: 0,
        status: '1:1',
        verdict: '🟢 1:1 (Identical output)',
      },
    ] satisfies CompressionFixtureSummary[])
  })

  test('flags a larger stripped project as a regression', () => {
    const head = createResult({
      strippedBytes: 600,
      savedBytes: 400,
      reductionPercent: 40,
    })
    const results = summarize({
      baseResults: [createResult()],
      headResults: [head],
    })

    expect(results).toEqual([
      {
        ...head,
        mode: 'comparison',
        deltaStrippedBytes: 100,
        deltaStrippedPercent: 20,
        deltaReductionPercent: -10,
        deltaStrippedGzipBytes: 0,
        deltaGzipReductionPercent: 0,
        status: 'regression',
        verdict: '⚠️ +100 B (+20.00% size)',
      },
    ] satisfies CompressionFixtureSummary[])
  })

  test('flags a smaller stripped project as an improvement', () => {
    const head = createResult({
      strippedBytes: 400,
      savedBytes: 600,
      reductionPercent: 60,
    })
    const results = summarize({
      baseResults: [createResult()],
      headResults: [head],
    })

    expect(results).toEqual([
      {
        ...head,
        mode: 'comparison',
        deltaStrippedBytes: -100,
        deltaStrippedPercent: -20,
        deltaReductionPercent: 10,
        deltaStrippedGzipBytes: 0,
        deltaGzipReductionPercent: 0,
        status: 'improvement',
        verdict: '🚀 -100 B (-20.00% size)',
      },
    ] satisfies CompressionFixtureSummary[])
  })

  test('ignores changes within the noise threshold', () => {
    const head = createResult({
      strippedBytes: 500.1,
      savedBytes: 499.9,
      reductionPercent: 49.99,
    })
    const results = summarize({
      baseResults: [createResult()],
      headResults: [head],
    })

    expect(results[0]?.status).toBe('1:1')
    expect(results[0]?.verdict).toBe('🟢 1:1')
  })
})

describe('isCompressionClean', () => {
  test('accepts 1:1 and stable only', () => {
    expect(isCompressionClean([{ status: '1:1' }, { status: 'stable' }])).toBe(
      true,
    )
    expect(isCompressionClean([])).toBe(false)
    expect(isCompressionClean([{ status: 'improvement' }])).toBe(false)
    expect(isCompressionClean([{ status: 'regression' }])).toBe(false)
  })
})

describe('formatSignedBytes', () => {
  test('formats positive and negative byte, KB, and MB deltas cleanly', () => {
    expect([
      formatSignedBytes(0),
      formatSignedBytes(512),
      formatSignedBytes(-512),
      formatSignedBytes(2048),
      formatSignedBytes(-424_960),
      formatSignedBytes(2 * 1024 * 1024),
      formatSignedBytes(-2 * 1024 * 1024),
    ]).toEqual([
      '0 B',
      '+512 B',
      '-512 B',
      '+2.0 KB',
      '-415.0 KB',
      '+2.00 MB',
      '-2.00 MB',
    ])
  })
})

describe('formatSizeChange', () => {
  test('formats a positive reduction as negative size (lower is better)', () => {
    expect([
      formatSizeChange(15.31),
      formatSizeChange(50),
      formatSizeChange(7.06),
    ]).toEqual(['-15.31% size', '-50.00% size', '-7.06% size'])
  })

  test('formats zero reduction as 0.00% size without negative zero', () => {
    expect([
      formatSizeChange(0),
      formatSizeChange(-0),
      formatSizeChange(0.001),
    ]).toEqual(['0.00% size', '0.00% size', '0.00% size'])
  })

  test('formats a negative reduction (size increase) as positive size', () => {
    expect(formatSizeChange(-15)).toBe('+15.00% size')
  })

  test('handles non-finite values safely', () => {
    expect([
      formatSizeChange(Number.NaN),
      formatSizeChange(Number.POSITIVE_INFINITY),
    ]).toEqual(['n/a', 'n/a'])
  })
})

describe('renderCompressionMarkdown', () => {
  const config = {
    baseRef: 'abc',
    noiseThresholdPercent: 0.05,
    maxRegressionPercent: 0.5,
  }

  test('renders the complete markdown table with signed size changes when 1:1 with base', () => {
    const results = summarizeCompressionBenchmark({
      baseResults: [createResult()],
      headResults: [createResult()],
      noiseThresholdPercent: 0.05,
      maxRegressionPercent: 0.5,
    })

    expect(renderCompressionMarkdown({ config, results })).toBe(
      [
        '## 🗜️ Nordcraft Test Data Compression Benchmark',
        '',
        'Measures how much smaller projects get after `removeTestData` strips editor-only test data before shipping (raw and gzipped JSON).',
        '',
        '- **Base ref**: abc',
        '- **Noise Threshold**: ±0.05%',
        '- **Allowed Regression Threshold**: 0.50%',
        '- **Mode**: base/head comparison',
        '',
        '> ✅ **No regressions detected**. Test data removal is 1:1, stable, or strips more than the base branch.',
        '',
        '| Fixture | Components | Original | After removal | Saved | Size change | Gzip after | Gzip change | Verdict |',
        '| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :---: |',
        '| **fixture** | 1 | 1000 B | 500 B | 500 B | -50.00% size | 200 B | -50.00% size | 🟢 1:1 (Identical output) |',
        '',
      ].join('\n'),
    )
  })

  test('renders regression warning when a fixture grows', () => {
    const results = summarizeCompressionBenchmark({
      baseResults: [createResult()],
      headResults: [
        createResult({
          strippedBytes: 900,
          savedBytes: 100,
          reductionPercent: 10,
        }),
      ],
      noiseThresholdPercent: 0.05,
      maxRegressionPercent: 0.5,
    })

    expect(renderCompressionMarkdown({ config, results })).toBe(
      [
        '## 🗜️ Nordcraft Test Data Compression Benchmark',
        '',
        'Measures how much smaller projects get after `removeTestData` strips editor-only test data before shipping (raw and gzipped JSON).',
        '',
        '- **Base ref**: abc',
        '- **Noise Threshold**: ±0.05%',
        '- **Allowed Regression Threshold**: 0.50%',
        '- **Mode**: base/head comparison',
        '',
        '> ⚠️ **Warning**: Test data removal ships larger projects than the base branch in one or more fixtures.',
        '',
        '| Fixture | Components | Original | After removal | Saved | Size change | Gzip after | Gzip change | Verdict |',
        '| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :---: |',
        '| **fixture** | 1 | 1000 B | 900 B | 100 B | -10.00% size | 200 B | -50.00% size | ⚠️ +400 B (+80.00% size) |',
        '',
      ].join('\n'),
    )
  })

  test('renders head-only baseline note when no base ref is provided', () => {
    const results = summarizeCompressionBenchmark({
      baseResults: undefined,
      headResults: [createResult()],
      noiseThresholdPercent: 0.05,
      maxRegressionPercent: 0.5,
    })

    expect(
      renderCompressionMarkdown({
        config: { ...config, baseRef: undefined },
        results,
      }),
    ).toBe(
      [
        '## 🗜️ Nordcraft Test Data Compression Benchmark',
        '',
        'Measures how much smaller projects get after `removeTestData` strips editor-only test data before shipping (raw and gzipped JSON).',
        '',
        '- **Base ref**: head-only',
        '- **Noise Threshold**: ±0.05%',
        '- **Allowed Regression Threshold**: 0.50%',
        '- **Mode**: head-only baseline (no independent base)',
        '',
        '> ℹ️ No base ref provided — numbers are a head-only baseline.',
        '',
        '| Fixture | Components | Original | After removal | Saved | Size change | Gzip after | Gzip change | Verdict |',
        '| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :---: |',
        '| **fixture** | 1 | 1000 B | 500 B | 500 B | -50.00% size | 200 B | -50.00% size | 📊 Baseline (head-only) |',
        '',
      ].join('\n'),
    )
  })
})

describe('compression benchmark fixtures', () => {
  test('exposes unique fixture ids backed by json files', () => {
    expect(COMPRESSION_BENCHMARK_FIXTURES).toEqual([
      {
        id: 'benchmark-project',
        name: 'Synthetic benchmark project',
        file: 'benchmark-project.json',
      },
      {
        id: 'nordcraft-com',
        name: 'nordcraft.com (production export)',
        file: 'nordcraft.com.json',
      },
    ])
  })
})

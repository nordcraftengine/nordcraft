import { describe, expect, test } from 'bun:test'

import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  COMPRESSION_BENCHMARK_ASSETS,
  parseConfig,
  parseMeasurementOutput,
  type Config,
} from '../bin/runCompressionBenchmark'
import { repositoryRoot } from './worktree'

describe('compression benchmark runner configuration', () => {
  test('defaults to origin/main with deterministic thresholds', () => {
    expect(parseConfig([])).toEqual({
      baseRef: 'origin/main',
      noiseThresholdPercent: 0.05,
      maxRegressionPercent: 0.5,
      failOnRegression: true,
      skipBuild: false,
      outputDir: undefined,
      keepWorktree: false,
      exportJson: undefined,
      exportMarkdown: undefined,
    } satisfies Config)
  })

  test('supports an explicit head-only run', () => {
    expect(parseConfig(['--base-ref=', '--skip-build=true'])).toEqual({
      baseRef: undefined,
      noiseThresholdPercent: 0.05,
      maxRegressionPercent: 0.5,
      failOnRegression: true,
      skipBuild: true,
      outputDir: undefined,
      keepWorktree: false,
      exportJson: undefined,
      exportMarkdown: undefined,
    } satisfies Config)
  })

  test('rejects negative thresholds and incompatible build options', () => {
    expect(() => parseConfig(['--noise-threshold-percent=-1'])).toThrow(
      '--noise-threshold-percent must not be negative',
    )
    expect(() => parseConfig(['--max-regression-percent=-1'])).toThrow(
      '--max-regression-percent must not be negative',
    )
    expect(() =>
      parseConfig(['--base-ref=HEAD~1', '--skip-build=true']),
    ).toThrow('--skip-build=true is not supported')
  })
})

describe('parseMeasurementOutput', () => {
  const validResult = {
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
  }

  test('accepts valid measurement payloads', () => {
    expect(
      parseMeasurementOutput(JSON.stringify({ results: [validResult] })),
    ).toEqual([validResult])
  })

  test('rejects malformed payloads', () => {
    expect(() => parseMeasurementOutput('not json')).toThrow(
      'Invalid compression benchmark output',
    )
    expect(() => parseMeasurementOutput('{}')).toThrow(
      'Invalid compression benchmark output',
    )
    expect(() =>
      parseMeasurementOutput(
        JSON.stringify({ results: [{ ...validResult, strippedBytes: '500' }] }),
      ),
    ).toThrow('Invalid compression benchmark fixture result')
  })
})

describe('compression benchmark assets', () => {
  test('every asset that is copied into the base worktree exists', () => {
    const missing = COMPRESSION_BENCHMARK_ASSETS.filter(
      (asset) => !existsSync(resolve(repositoryRoot, asset)),
    )
    expect(missing).toEqual([])
  })
})

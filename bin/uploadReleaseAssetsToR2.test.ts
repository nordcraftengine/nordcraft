import { describe, expect, test } from 'bun:test'
import fs from 'fs'
import os from 'os'
import path from 'path'
import {
  buildRuntimeReleaseManifest,
  getContentType,
  getR2UploadTargets,
  IMMUTABLE_CACHE_CONTROL,
  isValidReleaseVersion,
  JSON_CONTENT_TYPE,
  LATEST_CACHE_CONTROL,
  RELEASE_ASSETS,
  RUNTIME_COMPATIBILITY_DATE,
  RUNTIME_MANIFEST_FILENAME,
  RUNTIME_RELEASE_ASSETS,
  RUNTIME_STATIC_ASSETS,
  uploadFileToR2,
  uploadReleaseAssetsToR2,
} from './uploadReleaseAssetsToR2'

describe('uploadReleaseAssetsToR2', () => {
  describe('isValidReleaseVersion', () => {
    test('validates version formats', () => {
      expect({
        latest: isValidReleaseVersion('latest'),
        semver: isValidReleaseVersion('1.0.0'),
        vSemver: isValidReleaseVersion('v1.0.0'),
        patch: isValidReleaseVersion('2.0.21'),
        vPatch: isValidReleaseVersion('v2.0.21'),
        fourPart: isValidReleaseVersion('1.2.3.4'),
        shortSha: isValidReleaseVersion('543c325'),
        fullSha: isValidReleaseVersion(
          '543c325441ef328c7f8f4ffb2e20d5cc9a0edf66',
        ),
        empty: isValidReleaseVersion(''),
        whitespace: isValidReleaseVersion('   '),
        invalidWord: isValidReleaseVersion('invalid'),
        alpha: isValidReleaseVersion('1.2.3.alpha'),
        shortNumber: isValidReleaseVersion('123'),
        tooShortSha: isValidReleaseVersion('123456'),
      }).toEqual({
        latest: true,
        semver: true,
        vSemver: true,
        patch: true,
        vPatch: true,
        fourPart: true,
        shortSha: true,
        fullSha: true,
        empty: false,
        whitespace: false,
        invalidWord: false,
        alpha: false,
        shortNumber: false,
        tooShortSha: false,
      })
    })
  })

  describe('getContentType', () => {
    test('returns expected MIME types for release assets', () => {
      expect({
        json: getContentType('manifest.json'),
        js: getContentType('page.main.esm.js'),
        mjs: getContentType('worker.mjs'),
        css: getContentType('reset.css'),
        jsMap: getContentType('page.main.esm.js.map'),
        cssMap: getContentType('reset.css.map'),
        unknown: getContentType('archive.bin'),
      }).toEqual({
        json: 'application/json',
        js: 'application/javascript',
        mjs: 'application/javascript',
        css: 'text/css',
        jsMap: 'application/json',
        cssMap: 'application/json',
        unknown: 'application/octet-stream',
      })
    })
  })

  describe('buildRuntimeReleaseManifest', () => {
    test('builds the R2 runtime manifest for a release version', () => {
      expect(buildRuntimeReleaseManifest('3.1.0')).toEqual({
        schemaVersion: 1,
        runtimeVersion: '3.1.0',
        compatibilityDate: RUNTIME_COMPATIBILITY_DATE,
        compatibilityFlags: [],
        production: {
          backend: 'backend.esm.js',
          staticAssets: [...RUNTIME_STATIC_ASSETS],
          projectArtifacts: [
            'project',
            'routes',
            'components',
            'styles',
            'customCode',
            'pageComponentsJson',
          ],
        },
        preview: {
          backend: 'preview.backend.esm.js',
          staticAssets: [...RUNTIME_STATIC_ASSETS],
        },
      })
    })
  })

  describe('getR2UploadTargets', () => {
    test('generates version and latest targets for editor assets, runtime assets, and R2-only manifest', () => {
      const targets = getR2UploadTargets('1.2.3', {
        distDir: '/fake/dist',
        manifestFilePath: '/tmp/manifest.json',
      })

      expect(targets).toEqual([
        {
          filePath: '/fake/dist/elements.json',
          destination: 'public/editor/1.2.3/elements.json',
          contentType: JSON_CONTENT_TYPE,
          cacheControl: IMMUTABLE_CACHE_CONTROL,
        },
        {
          filePath: '/fake/dist/elements.json',
          destination: 'public/editor/latest/elements.json',
          contentType: JSON_CONTENT_TYPE,
          cacheControl: LATEST_CACHE_CONTROL,
        },
        {
          filePath: '/fake/dist/interfaces.json',
          destination: 'public/editor/1.2.3/interfaces.json',
          contentType: JSON_CONTENT_TYPE,
          cacheControl: IMMUTABLE_CACHE_CONTROL,
        },
        {
          filePath: '/fake/dist/interfaces.json',
          destination: 'public/editor/latest/interfaces.json',
          contentType: JSON_CONTENT_TYPE,
          cacheControl: LATEST_CACHE_CONTROL,
        },
        {
          filePath: '/fake/dist/css-property-keywords.json',
          destination: 'public/editor/1.2.3/css-property-keywords.json',
          contentType: JSON_CONTENT_TYPE,
          cacheControl: IMMUTABLE_CACHE_CONTROL,
        },
        {
          filePath: '/fake/dist/css-property-keywords.json',
          destination: 'public/editor/latest/css-property-keywords.json',
          contentType: JSON_CONTENT_TYPE,
          cacheControl: LATEST_CACHE_CONTROL,
        },
        {
          filePath: '/fake/dist/backend.esm.js',
          destination: 'public/runtime/1.2.3/backend.esm.js',
          contentType: 'application/javascript',
          cacheControl: IMMUTABLE_CACHE_CONTROL,
        },
        {
          filePath: '/fake/dist/backend.esm.js',
          destination: 'public/runtime/latest/backend.esm.js',
          contentType: 'application/javascript',
          cacheControl: LATEST_CACHE_CONTROL,
        },
        {
          filePath: '/fake/dist/backend.esm.js.map',
          destination: 'public/runtime/1.2.3/backend.esm.js.map',
          contentType: JSON_CONTENT_TYPE,
          cacheControl: IMMUTABLE_CACHE_CONTROL,
        },
        {
          filePath: '/fake/dist/backend.esm.js.map',
          destination: 'public/runtime/latest/backend.esm.js.map',
          contentType: JSON_CONTENT_TYPE,
          cacheControl: LATEST_CACHE_CONTROL,
        },
        {
          filePath: '/fake/dist/preview.backend.esm.js',
          destination: 'public/runtime/1.2.3/preview.backend.esm.js',
          contentType: 'application/javascript',
          cacheControl: IMMUTABLE_CACHE_CONTROL,
        },
        {
          filePath: '/fake/dist/preview.backend.esm.js',
          destination: 'public/runtime/latest/preview.backend.esm.js',
          contentType: 'application/javascript',
          cacheControl: LATEST_CACHE_CONTROL,
        },
        {
          filePath: '/fake/dist/preview.backend.esm.js.map',
          destination: 'public/runtime/1.2.3/preview.backend.esm.js.map',
          contentType: JSON_CONTENT_TYPE,
          cacheControl: IMMUTABLE_CACHE_CONTROL,
        },
        {
          filePath: '/fake/dist/preview.backend.esm.js.map',
          destination: 'public/runtime/latest/preview.backend.esm.js.map',
          contentType: JSON_CONTENT_TYPE,
          cacheControl: LATEST_CACHE_CONTROL,
        },
        {
          filePath: '/fake/dist/reset.css',
          destination: 'public/runtime/1.2.3/reset.css',
          contentType: 'text/css',
          cacheControl: IMMUTABLE_CACHE_CONTROL,
        },
        {
          filePath: '/fake/dist/reset.css',
          destination: 'public/runtime/latest/reset.css',
          contentType: 'text/css',
          cacheControl: LATEST_CACHE_CONTROL,
        },
        {
          filePath: '/fake/dist/reset.css.map',
          destination: 'public/runtime/1.2.3/reset.css.map',
          contentType: JSON_CONTENT_TYPE,
          cacheControl: IMMUTABLE_CACHE_CONTROL,
        },
        {
          filePath: '/fake/dist/reset.css.map',
          destination: 'public/runtime/latest/reset.css.map',
          contentType: JSON_CONTENT_TYPE,
          cacheControl: LATEST_CACHE_CONTROL,
        },
        {
          filePath: '/fake/dist/page.main.esm.js',
          destination: 'public/runtime/1.2.3/page.main.esm.js',
          contentType: 'application/javascript',
          cacheControl: IMMUTABLE_CACHE_CONTROL,
        },
        {
          filePath: '/fake/dist/page.main.esm.js',
          destination: 'public/runtime/latest/page.main.esm.js',
          contentType: 'application/javascript',
          cacheControl: LATEST_CACHE_CONTROL,
        },
        {
          filePath: '/fake/dist/page.main.esm.js.map',
          destination: 'public/runtime/1.2.3/page.main.esm.js.map',
          contentType: JSON_CONTENT_TYPE,
          cacheControl: IMMUTABLE_CACHE_CONTROL,
        },
        {
          filePath: '/fake/dist/page.main.esm.js.map',
          destination: 'public/runtime/latest/page.main.esm.js.map',
          contentType: JSON_CONTENT_TYPE,
          cacheControl: LATEST_CACHE_CONTROL,
        },
        {
          filePath: '/fake/dist/custom-element.main.esm.js',
          destination: 'public/runtime/1.2.3/custom-element.main.esm.js',
          contentType: 'application/javascript',
          cacheControl: IMMUTABLE_CACHE_CONTROL,
        },
        {
          filePath: '/fake/dist/custom-element.main.esm.js',
          destination: 'public/runtime/latest/custom-element.main.esm.js',
          contentType: 'application/javascript',
          cacheControl: LATEST_CACHE_CONTROL,
        },
        {
          filePath: '/fake/dist/custom-element.main.esm.js.map',
          destination: 'public/runtime/1.2.3/custom-element.main.esm.js.map',
          contentType: JSON_CONTENT_TYPE,
          cacheControl: IMMUTABLE_CACHE_CONTROL,
        },
        {
          filePath: '/fake/dist/custom-element.main.esm.js.map',
          destination: 'public/runtime/latest/custom-element.main.esm.js.map',
          contentType: JSON_CONTENT_TYPE,
          cacheControl: LATEST_CACHE_CONTROL,
        },
        {
          filePath: '/tmp/manifest.json',
          destination: `public/runtime/1.2.3/${RUNTIME_MANIFEST_FILENAME}`,
          contentType: JSON_CONTENT_TYPE,
          cacheControl: IMMUTABLE_CACHE_CONTROL,
        },
        {
          filePath: '/tmp/manifest.json',
          destination: `public/runtime/latest/${RUNTIME_MANIFEST_FILENAME}`,
          contentType: JSON_CONTENT_TYPE,
          cacheControl: LATEST_CACHE_CONTROL,
        },
      ])
    })

    test('supports custom bucket, editor prefix, and runtime prefix', () => {
      const targets = getR2UploadTargets('2.0.0', {
        bucket: 'my-assets',
        prefix: 'custom-editor',
        runtimePrefix: 'custom-runtime',
        distDir: '/custom/dist',
        manifestFilePath: '/tmp/manifest.json',
      })

      expect({
        firstEditor: targets[0],
        firstRuntime: targets[RELEASE_ASSETS.length * 2],
        lastManifest: targets[targets.length - 1],
      }).toEqual({
        firstEditor: {
          filePath: '/custom/dist/elements.json',
          destination: 'my-assets/custom-editor/2.0.0/elements.json',
          contentType: JSON_CONTENT_TYPE,
          cacheControl: IMMUTABLE_CACHE_CONTROL,
        },
        firstRuntime: {
          filePath: '/custom/dist/backend.esm.js',
          destination: 'my-assets/custom-runtime/2.0.0/backend.esm.js',
          contentType: 'application/javascript',
          cacheControl: IMMUTABLE_CACHE_CONTROL,
        },
        lastManifest: {
          filePath: '/tmp/manifest.json',
          destination: 'my-assets/custom-runtime/latest/manifest.json',
          contentType: JSON_CONTENT_TYPE,
          cacheControl: LATEST_CACHE_CONTROL,
        },
      })
    })
  })

  describe('uploadFileToR2', () => {
    test('invokes wrangler with expected arguments including content-type and cache-control', () => {
      const executedCommands: Array<{
        command: string
        args: string[]
        options: { stdio: 'inherit' }
      }> = []

      const mockExec = (
        command: string,
        args: string[],
        options: { stdio: 'inherit' },
      ) => {
        executedCommands.push({ command, args, options })
        return { status: 0 }
      }

      uploadFileToR2(
        'public/editor/latest/elements.json',
        '/path/to/elements.json',
        {
          contentType: 'application/json',
          cacheControl: 'public, max-age=21600',
          exec: mockExec,
        },
      )

      expect(executedCommands).toEqual([
        {
          command: 'bunx',
          args: [
            'wrangler',
            'r2',
            'object',
            'put',
            'public/editor/latest/elements.json',
            '--file=/path/to/elements.json',
            '--remote',
            '--content-type=application/json',
            '--cache-control=public, max-age=21600',
          ],
          options: { stdio: 'inherit' },
        },
      ])
    })

    test('throws an error when wrangler execution fails', () => {
      const failingExec = () => ({ status: 1 })

      expect(() =>
        uploadFileToR2(
          'public/editor/latest/elements.json',
          '/path/to/elements.json',
          { exec: failingExec },
        ),
      ).toThrow(
        'Failed to upload /path/to/elements.json to public/editor/latest/elements.json',
      )
    })
  })

  describe('uploadReleaseAssetsToR2 workflow', () => {
    test('throws if release version is invalid', () => {
      expect(() => uploadReleaseAssetsToR2('')).toThrow(
        'A valid release version is required',
      )
      expect(() => uploadReleaseAssetsToR2('   ')).toThrow(
        'A valid release version is required',
      )
    })

    test('throws if an editor or runtime asset file is missing in dist directory', () => {
      const tmpDir = fs.mkdtempSync(
        path.join(os.tmpdir(), 'r2-upload-test-missing-'),
      )
      try {
        for (const file of RELEASE_ASSETS) {
          fs.writeFileSync(path.join(tmpDir, file), '{}')
        }
        expect(() =>
          uploadReleaseAssetsToR2('3.1.0', { distDir: tmpDir }),
        ).toThrow(
          `Asset file not found: ${path.join(tmpDir, 'backend.esm.js')}`,
        )
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true })
      }
    })

    test('uploads editor assets, runtime assets, and R2-only manifest.json last without writing manifest into distDir', () => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'r2-upload-test-'))
      try {
        for (const file of [...RELEASE_ASSETS, ...RUNTIME_RELEASE_ASSETS]) {
          fs.writeFileSync(path.join(tmpDir, file), `content:${file}`)
        }

        const uploaded: Array<{
          destination: string
          contentType?: string
          cacheControl?: string
        }> = []
        let uploadedManifestContent = ''
        let tempManifestPath = ''

        const mockUploader = (
          destination: string,
          filePath: string,
          metadata?: { contentType?: string; cacheControl?: string },
        ) => {
          uploaded.push({
            destination,
            contentType: metadata?.contentType,
            cacheControl: metadata?.cacheControl,
          })
          if (destination.endsWith('/manifest.json')) {
            tempManifestPath = filePath
            uploadedManifestContent = fs.readFileSync(filePath, 'utf8')
          }
        }

        uploadReleaseAssetsToR2('3.1.0', {
          distDir: tmpDir,
          uploader: mockUploader,
        })

        expect({
          totalUploads: uploaded.length,
          firstTwo: uploaded.slice(0, 2),
          lastTwo: uploaded.slice(-2),
          parsedManifest: JSON.parse(uploadedManifestContent),
          manifestExistsInDist: fs.existsSync(
            path.join(tmpDir, RUNTIME_MANIFEST_FILENAME),
          ),
          tempManifestCleanedUp: fs.existsSync(tempManifestPath),
        }).toEqual({
          totalUploads:
            (RELEASE_ASSETS.length + RUNTIME_RELEASE_ASSETS.length + 1) * 2,
          firstTwo: [
            {
              destination: 'public/editor/3.1.0/elements.json',
              contentType: 'application/json',
              cacheControl: IMMUTABLE_CACHE_CONTROL,
            },
            {
              destination: 'public/editor/latest/elements.json',
              contentType: 'application/json',
              cacheControl: LATEST_CACHE_CONTROL,
            },
          ],
          lastTwo: [
            {
              destination: 'public/runtime/3.1.0/manifest.json',
              contentType: 'application/json',
              cacheControl: IMMUTABLE_CACHE_CONTROL,
            },
            {
              destination: 'public/runtime/latest/manifest.json',
              contentType: 'application/json',
              cacheControl: LATEST_CACHE_CONTROL,
            },
          ],
          parsedManifest: buildRuntimeReleaseManifest('3.1.0'),
          manifestExistsInDist: false,
          tempManifestCleanedUp: false,
        })
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true })
      }
    })
  })
})

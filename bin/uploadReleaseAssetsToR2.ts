/* eslint-disable no-console */
import { spawnSync } from 'child_process'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

export const RELEASE_ASSETS = [
  'elements.json',
  'interfaces.json',
  'css-property-keywords.json',
] as const

export const RUNTIME_MANIFEST_SCHEMA_VERSION = 1 as const
export const RUNTIME_COMPATIBILITY_DATE = '2026-06-17'
export const RUNTIME_MANIFEST_FILENAME = 'manifest.json'

export const RUNTIME_STATIC_ASSETS = [
  'reset.css',
  'reset.css.map',
  'page.main.esm.js',
  'page.main.esm.js.map',
  'custom-element.main.esm.js',
  'custom-element.main.esm.js.map',
] as const

export const RUNTIME_BACKEND_ASSETS = [
  'backend.esm.js',
  'backend.esm.js.map',
  'preview.backend.esm.js',
  'preview.backend.esm.js.map',
] as const

export const RUNTIME_RELEASE_ASSETS = [
  ...RUNTIME_BACKEND_ASSETS,
  ...RUNTIME_STATIC_ASSETS,
] as const

export const IMMUTABLE_CACHE_CONTROL = 'public, max-age=31536000, immutable'
export const LATEST_CACHE_CONTROL = 'public, max-age=21600'
export const JSON_CONTENT_TYPE = 'application/json'

export const getContentType = (filename: string) => {
  if (filename.endsWith('.json') || filename.endsWith('.map')) {
    return JSON_CONTENT_TYPE
  }
  if (filename.endsWith('.js') || filename.endsWith('.mjs')) {
    return 'application/javascript'
  }
  if (filename.endsWith('.css')) {
    return 'text/css'
  }
  return 'application/octet-stream'
}

export const buildRuntimeReleaseManifest = (version: string) => ({
  schemaVersion: RUNTIME_MANIFEST_SCHEMA_VERSION,
  runtimeVersion: version,
  compatibilityDate: RUNTIME_COMPATIBILITY_DATE,
  compatibilityFlags: [] as string[],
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
    ] as const,
  },
  preview: {
    backend: 'preview.backend.esm.js',
    staticAssets: [...RUNTIME_STATIC_ASSETS],
  },
})

export const isValidReleaseVersion = (version: string) => {
  const trimmed = version.trim()
  const withoutV = trimmed.startsWith('v') ? trimmed.slice(1) : trimmed

  return (
    trimmed === 'latest' ||
    (withoutV.length > 0 &&
      withoutV.includes('.') &&
      withoutV.split('.').every((p) => /^\d+$/.test(p))) ||
    /^[0-9a-f]{7,40}$/i.test(trimmed)
  )
}

export const getR2UploadTargets = (
  version: string,
  options?: {
    bucket?: string
    prefix?: string
    runtimePrefix?: string
    distDir?: string
    manifestFilePath?: string
    versionCacheControl?: string
    latestCacheControl?: string
  },
) => {
  const bucket = options?.bucket ?? process.env.R2_BUCKET_NAME ?? 'public'
  const editorPrefix = options?.prefix ?? 'editor'
  const runtimePrefix = options?.runtimePrefix ?? 'runtime'
  const dist = options?.distDir ?? path.resolve(__dirname, '../dist')
  const versionCacheControl =
    options?.versionCacheControl ?? IMMUTABLE_CACHE_CONTROL
  const latestCacheControl = options?.latestCacheControl ?? LATEST_CACHE_CONTROL

  const createVersionAndLatestTargets = ({
    filePath,
    filename,
    prefix,
  }: {
    filePath: string
    filename: string
    prefix: string
  }) => {
    const contentType = getContentType(filename)
    return [
      {
        filePath,
        destination: `${bucket}/${prefix}/${version}/${filename}`,
        contentType,
        cacheControl: versionCacheControl,
      },
      {
        filePath,
        destination: `${bucket}/${prefix}/latest/${filename}`,
        contentType,
        cacheControl: latestCacheControl,
      },
    ]
  }

  const editorTargets = RELEASE_ASSETS.flatMap((filename) =>
    createVersionAndLatestTargets({
      filePath: path.resolve(dist, filename),
      filename,
      prefix: editorPrefix,
    }),
  )

  const runtimeTargets = RUNTIME_RELEASE_ASSETS.flatMap((filename) =>
    createVersionAndLatestTargets({
      filePath: path.resolve(dist, filename),
      filename,
      prefix: runtimePrefix,
    }),
  )

  const manifestTargets = options?.manifestFilePath
    ? createVersionAndLatestTargets({
        filePath: options.manifestFilePath,
        filename: RUNTIME_MANIFEST_FILENAME,
        prefix: runtimePrefix,
      })
    : []

  return [...editorTargets, ...runtimeTargets, ...manifestTargets]
}

export const uploadFileToR2 = (
  destination: string,
  filePath: string,
  options?: {
    contentType?: string
    cacheControl?: string
    exec?: (
      command: string,
      args: string[],
      options: { stdio: 'inherit' },
    ) => { status: number | null }
  },
) => {
  const exec = options?.exec ?? spawnSync
  const args = [
    'wrangler',
    'r2',
    'object',
    'put',
    destination,
    `--file=${filePath}`,
    '--remote',
  ]

  if (options?.contentType) {
    args.push(`--content-type=${options.contentType}`)
  }

  if (options?.cacheControl) {
    args.push(`--cache-control=${options.cacheControl}`)
  }

  const result = exec('bunx', args, { stdio: 'inherit' })

  if (result.status !== 0) {
    throw new Error(`Failed to upload ${filePath} to ${destination}`)
  }
}

export const uploadReleaseAssetsToR2 = (
  version: string,
  options?: {
    bucket?: string
    prefix?: string
    runtimePrefix?: string
    distDir?: string
    versionCacheControl?: string
    latestCacheControl?: string
    uploader?: (
      destination: string,
      filePath: string,
      metadata?: { contentType?: string; cacheControl?: string },
    ) => void
  },
) => {
  if (
    !version ||
    typeof version !== 'string' ||
    !isValidReleaseVersion(version)
  ) {
    throw new Error('A valid release version is required')
  }

  const normalizedVersion = version.trim()
  const uploader = options?.uploader ?? uploadFileToR2
  const assetTargets = getR2UploadTargets(normalizedVersion, options)

  for (const { filePath } of assetTargets) {
    if (!fs.existsSync(filePath)) {
      throw new Error(`Asset file not found: ${filePath}`)
    }
  }

  // Generate manifest.json in a temp directory so it is uploaded to R2 only
  // and never written into ./dist (which is uploaded to GitHub Releases).
  const tempDir = fs.mkdtempSync(
    path.join(os.tmpdir(), 'nordcraft-r2-manifest-'),
  )
  try {
    const manifestFilePath = path.join(tempDir, RUNTIME_MANIFEST_FILENAME)
    const manifest = buildRuntimeReleaseManifest(normalizedVersion)
    fs.writeFileSync(manifestFilePath, `${JSON.stringify(manifest, null, 2)}\n`)

    const allTargets = getR2UploadTargets(normalizedVersion, {
      ...options,
      manifestFilePath,
    })

    for (const {
      filePath,
      destination,
      contentType,
      cacheControl,
    } of allTargets) {
      console.log(
        `Uploading ${filePath} -> ${destination} (Content-Type: ${contentType}, Cache-Control: ${cacheControl})`,
      )
      uploader(destination, filePath, { contentType, cacheControl })
    }
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true })
  }
}

if (import.meta.main) {
  const args = process.argv.slice(2)
  if (args.length !== 1 || !args[0]?.trim()) {
    console.error('Usage: bun bin/uploadReleaseAssetsToR2.ts <version>')
    process.exit(1)
  }

  const version = args[0].trim()
  if (!isValidReleaseVersion(version)) {
    console.error(
      `Invalid release version "${version}". Expected a semver (e.g. 1.2.3), commit hash, or "latest".`,
    )
    process.exit(1)
  }

  try {
    uploadReleaseAssetsToR2(version)
    console.log(`Successfully uploaded release assets for ${version} to R2!`)
  } catch (error) {
    console.error(error)
    process.exit(1)
  }
}

import type { TestScenario } from '@nordcraft/core'
import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test'

type DomToCanvasOptions = { width: number; height: number; timeout: number }
type WaitUntilLoadOptions = { timeout: number }

let calls: Array<
  | {
      fn: 'waitUntilLoad'
      node: Node
      options: WaitUntilLoadOptions
      loading: string[]
    }
  | { fn: 'domToCanvas'; options: DomToCanvasOptions; loading: string[] }
> = []

let domToCanvasImpl: (
  node: Node,
  options: DomToCanvasOptions,
) => Promise<HTMLCanvasElement>

const defaultDomToCanvas = (
  _node: Node,
  options: DomToCanvasOptions,
): Promise<HTMLCanvasElement> => {
  calls.push({ fn: 'domToCanvas', options, loading: imageLoadingStates() })
  const canvas = document.createElement('canvas')
  canvas.toDataURL = () => 'data:image/png;base64,'
  return Promise.resolve(canvas)
}

const imageLoadingStates = () =>
  Array.from(document.querySelectorAll('img')).map((img) => img.loading)

const setDocumentSize = (width: number, height: number) => {
  Object.defineProperty(document.documentElement, 'scrollWidth', {
    configurable: true,
    value: width,
  })
  Object.defineProperty(document.documentElement, 'scrollHeight', {
    configurable: true,
    value: height,
  })
}

void mock.module('modern-screenshot', () => ({
  waitUntilLoad: (node: Node, options: WaitUntilLoadOptions) => {
    calls.push({
      fn: 'waitUntilLoad',
      node,
      options,
      loading: imageLoadingStates(),
    })
    // Simulate lazy images without intrinsic dimensions growing the page
    // once they load.
    setDocumentSize(1200, 3000)
    return Promise.resolve()
  },
  domToCanvas: (node: Node, options: DomToCanvasOptions) =>
    domToCanvasImpl(node, options),
}))

const { captureScreenshot } = await import('./screenshot')

describe('captureScreenshot', () => {
  let postedMessages: unknown[] = []
  let originalPostMessage: typeof window.parent.postMessage

  beforeEach(() => {
    calls = []
    postedMessages = []
    domToCanvasImpl = defaultDomToCanvas
    originalPostMessage = window.parent.postMessage
    window.parent.postMessage = ((message: unknown) => {
      postedMessages.push(message)
    }) as typeof window.parent.postMessage
    setDocumentSize(1200, 800)
    document.body.innerHTML = `
      <img src="a.png" loading="lazy">
      <img src="b.png" loading="eager">
      <img src="c.png">
      <img src="d.png" loading="lazy">
    `
  })

  afterEach(() => {
    window.parent.postMessage = originalPostMessage
    document.body.innerHTML = ''
    document.head.innerHTML = ''
  })

  test('loads lazy images eagerly and measures the document after they load', async () => {
    await captureScreenshot({ id: 'test' })

    expect(calls).toEqual([
      {
        fn: 'waitUntilLoad',
        node: document.documentElement,
        options: { timeout: 5000 },
        loading: ['eager', 'eager', 'auto', 'eager'],
      },
      {
        fn: 'domToCanvas',
        options: { width: 1200, height: 3000, timeout: 5000 },
        loading: ['eager', 'eager', 'auto', 'eager'],
      },
    ])
  })

  test('restores lazy loading after capturing', async () => {
    await captureScreenshot({ id: 'test' })

    expect(
      Array.from(document.querySelectorAll('img')).map((img) =>
        img.getAttribute('loading'),
      ),
    ).toEqual(['lazy', 'eager', null, 'lazy'])
  })

  test('queues concurrent screenshot requests in order and preserves each request id', async () => {
    const timeline: string[] = []
    let releaseFirst: (() => void) | undefined
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve
    })
    let captureIndex = 0

    domToCanvasImpl = async (_node, options) => {
      const current = ++captureIndex
      timeline.push(`capture:start:${current}`)
      if (current === 1) {
        await firstGate
      }
      timeline.push(`capture:end:${current}`)
      return defaultDomToCanvas(_node, options)
    }

    const applyPreviewState = (state: TestScenario | null | undefined) => {
      const label = String(state?.attributes?.label ?? 'none')
      timeline.push(`apply:${label}`)
      return () => {
        timeline.push(`restore:${label}`)
      }
    }

    const first = captureScreenshot(
      { id: 'shot-1', previewState: { attributes: { label: 'Loading' } } },
      { applyPreviewState },
    )
    const second = captureScreenshot(
      { id: 'shot-2', previewState: { attributes: { label: 'Error' } } },
      { applyPreviewState },
    )

    // Let first capture reach the gate before releasing it
    await new Promise((resolve) => setTimeout(resolve, 20))
    releaseFirst?.()

    await Promise.all([first, second])

    expect({
      timeline,
      postedIds: postedMessages.map((msg) =>
        typeof msg === 'object' && msg !== null && 'id' in msg ? msg.id : null,
      ),
    }).toEqual({
      timeline: [
        'apply:Loading',
        'capture:start:1',
        'capture:end:1',
        'restore:Loading',
        'apply:Error',
        'capture:start:2',
        'capture:end:2',
        'restore:Error',
      ],
      postedIds: ['shot-1', 'shot-2'],
    })
  })

  test('deduplicates queued screenshot requests with the same id', async () => {
    let releaseFirst: (() => void) | undefined
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve
    })
    let captureCount = 0

    domToCanvasImpl = async (node, options) => {
      captureCount += 1
      if (captureCount === 1) {
        await firstGate
      }
      return defaultDomToCanvas(node, options)
    }

    const first = captureScreenshot({ id: 'shot-1' })
    const second = captureScreenshot({ id: 'shot-2' })
    const duplicateSecond = captureScreenshot({ id: 'shot-2' })

    await new Promise((resolve) => setTimeout(resolve, 20))
    releaseFirst?.()

    await Promise.all([first, second, duplicateSecond])

    expect({
      captureCount,
      postedIds: postedMessages.map((msg) =>
        typeof msg === 'object' && msg !== null && 'id' in msg ? msg.id : null,
      ),
    }).toEqual({
      captureCount: 2,
      postedIds: ['shot-1', 'shot-2'],
    })
  })

  test('continues processing queued screenshots and restores previewState when an earlier capture fails', async () => {
    const timeline: string[] = []
    let attempt = 0

    domToCanvasImpl = async (node, options) => {
      attempt += 1
      if (attempt === 1) {
        throw new Error('Canvas capture failed')
      }
      return defaultDomToCanvas(node, options)
    }

    const applyPreviewState = (state: TestScenario | null | undefined) => {
      const label = String(state?.attributes?.label ?? 'none')
      timeline.push(`apply:${label}`)
      return () => {
        timeline.push(`restore:${label}`)
      }
    }

    const first = captureScreenshot(
      { id: 'shot-fail', previewState: { attributes: { label: 'Broken' } } },
      { applyPreviewState },
    )
    const second = captureScreenshot(
      { id: 'shot-ok', previewState: { attributes: { label: 'Healthy' } } },
      { applyPreviewState },
    )

    await Promise.all([first, second])

    expect({
      timeline,
      postedMessages,
    }).toEqual({
      timeline: [
        'apply:Broken',
        'restore:Broken',
        'apply:Healthy',
        'restore:Healthy',
      ],
      postedMessages: [
        {
          type: 'screenshot',
          id: 'shot-fail',
          file: null,
          error: 'Canvas capture failed',
        },
        {
          type: 'screenshot',
          id: 'shot-ok',
          file: {
            type: 'image/png',
            size: 'data:image/png;base64,'.length,
            dimensions: { width: 300, height: 150 },
            url: 'data:image/png;base64,',
          },
        },
      ],
    })
  })

  test('applies previewState before loading lazy images, disables transitions during capture, and restores state afterward', async () => {
    document.body.innerHTML = ''
    let hadDisableTransitionsStyle = false
    let restored = false

    domToCanvasImpl = async (node, options) => {
      hadDisableTransitionsStyle = Array.from(
        document.head.querySelectorAll('style'),
      ).some((el) => el.textContent?.includes('transition: none !important'))
      return defaultDomToCanvas(node, options)
    }

    const applyPreviewState = () => {
      const img = document.createElement('img')
      img.src = 'scenario.png'
      img.setAttribute('loading', 'lazy')
      document.body.appendChild(img)
      return () => {
        restored = true
        img.remove()
      }
    }

    await captureScreenshot(
      { id: 'shot-scenario', previewState: { variables: { showImage: true } } },
      { applyPreviewState },
    )

    expect({
      waitUntilLoadLoading: calls[0]?.loading,
      hadDisableTransitionsStyle,
      stylesLeftInHead: document.head.querySelectorAll('style').length,
      restored,
      imagesLeftInBody: document.body.querySelectorAll('img').length,
    }).toEqual({
      waitUntilLoadLoading: ['eager'],
      hadDisableTransitionsStyle: true,
      stylesLeftInHead: 0,
      restored: true,
      imagesLeftInBody: 0,
    })
  })

  test('does not call applyPreviewState when previewState is omitted', async () => {
    let applyCalled = false

    await captureScreenshot(
      { id: 'plain' },
      {
        applyPreviewState: () => {
          applyCalled = true
          return () => {}
        },
      },
    )

    expect({
      applyCalled,
      postedIds: postedMessages.map((msg) =>
        typeof msg === 'object' && msg !== null && 'id' in msg ? msg.id : null,
      ),
    }).toEqual({
      applyCalled: false,
      postedIds: ['plain'],
    })
  })
})

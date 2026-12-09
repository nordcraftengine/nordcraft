import { afterEach, describe, expect, test } from 'bun:test'
import '../../happydom'
import type { EditorPostMessageType } from '../types'
import {
  handleDragAltToggle,
  handleDragEnded,
  handleDragMouseMove,
  handleDragStarted,
} from './dragHandlers'

const rect = (r: {
  left: number
  top: number
  width: number
  height: number
}) => ({
  ...r,
  right: r.left + r.width,
  bottom: r.top + r.height,
  x: r.left,
  y: r.top,
  toJSON() {},
})

const stub = (sel: string, r: ReturnType<typeof rect>) => {
  const el = document.querySelector(sel)
  if (el) {
    el.getBoundingClientRect = () => r as DOMRect
  }
}

describe('multi-node drag and drop (insert-only)', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  test('starts in insert mode, stays in insert mode inside initial container, and emits nodeMoved with nodeIds', async () => {
    document.body.innerHTML = `
      <div id="App">
        <div data-id="0" data-node-id="root" data-node-type="element" data-is-root-component="true" style="display:flex;flex-direction:column;">
          <div data-id="0.0" data-node-id="a" data-node-type="element">A</div>
          <div data-id="0.1" data-node-id="b" data-node-type="element">B</div>
          <div data-id="0.2" data-node-id="target" data-node-type="element" style="display:flex;flex-direction:column;">
            <div data-id="0.2.0" data-node-id="c" data-node-type="element">C</div>
          </div>
        </div>
      </div>
    `
    stub('#App', rect({ left: 0, top: 0, width: 400, height: 400 }))
    stub('[data-id="0"]', rect({ left: 0, top: 0, width: 400, height: 400 }))
    stub('[data-id="0.0"]', rect({ left: 10, top: 10, width: 100, height: 40 }))
    stub('[data-id="0.1"]', rect({ left: 10, top: 60, width: 100, height: 40 }))
    stub(
      '[data-id="0.2"]',
      rect({ left: 10, top: 120, width: 200, height: 120 }),
    )
    stub(
      '[data-id="0.2.0"]',
      rect({ left: 20, top: 140, width: 100, height: 40 }),
    )

    const posted: EditorPostMessageType[] = []
    const prevParent = window.parent
    const prevPostMessage = window.postMessage
    Object.defineProperty(window, 'parent', {
      value: window,
      configurable: true,
    })
    window.postMessage = ((msg: EditorPostMessageType) => {
      posted.push(msg)
    }) as typeof window.postMessage

    try {
      const dragState = handleDragStarted(
        { x: 50, y: 80 },
        ['0.0', '0.1'],
        false,
      )
      expect(dragState?.mode).toBe('insert')
      expect(dragState?.multiDragNodeIds).toEqual(['0.0', '0.1'])

      // Move inside initial container (0) over target (0.2) -> must remain in insert mode (never reorder)
      handleDragMouseMove({ x: 60, y: 190 }, dragState!, false)
      expect(dragState!.mode).toBe('insert')
      // Non-primary dragged elements should be hidden with display: none during drag
      expect(
        (document.querySelector('[data-id="0.0"]') as HTMLElement).style
          .display,
      ).toBe('none')

      // Drop on target container
      const nextState = await handleDragEnded({}, dragState!, null)
      expect(nextState).toBeNull()
      // Display should be restored on drag end
      expect(
        (document.querySelector('[data-id="0.0"]') as HTMLElement).style
          .display,
      ).toBe('')
      // All dragged elements should be optimistically moved into the target container in order
      expect(
        Array.from(document.querySelector('[data-id="0"]')!.children).map(
          (el) => el.getAttribute('data-id'),
        ),
      ).toEqual(['0.2'])
      expect(
        Array.from(document.querySelector('[data-id="0.2"]')!.children).map(
          (el) => el.getAttribute('data-id'),
        ),
      ).toEqual(['0.2.0', '0.0', '0.1'])

      const movedMsg = posted.find((m) => m.type === 'nodeMoved')
      expect(movedMsg).toEqual({
        type: 'nodeMoved',
        copy: false,
        nodeIds: ['0.0', '0.1'],
        parent: '0.2',
        index: 1,
        slot: undefined,
        'flex-direction': 'column',
      })
    } finally {
      Object.defineProperty(window, 'parent', {
        value: prevParent,
        configurable: true,
      })
      window.postMessage = prevPostMessage
    }
  })

  test('restores hidden dragged elements and emits no nodeMoved when canceled with Escape', async () => {
    document.body.innerHTML = `
      <div id="App">
        <div data-id="0" data-node-id="root" data-node-type="element" data-is-root-component="true" style="display:flex;flex-direction:column;">
          <div data-id="0.0" data-node-id="a" data-node-type="element">A</div>
          <div data-id="0.1" data-node-id="b" data-node-type="element">B</div>
        </div>
      </div>
    `
    stub('#App', rect({ left: 0, top: 0, width: 400, height: 400 }))
    stub('[data-id="0"]', rect({ left: 0, top: 0, width: 400, height: 400 }))
    stub('[data-id="0.0"]', rect({ left: 10, top: 10, width: 100, height: 40 }))
    stub('[data-id="0.1"]', rect({ left: 10, top: 60, width: 100, height: 40 }))

    const posted: EditorPostMessageType[] = []
    const prevParent = window.parent
    const prevPostMessage = window.postMessage
    Object.defineProperty(window, 'parent', {
      value: window,
      configurable: true,
    })
    window.postMessage = ((msg: EditorPostMessageType) => {
      posted.push(msg)
    }) as typeof window.postMessage

    try {
      const dragState = handleDragStarted(
        { x: 50, y: 80 },
        ['0.0', '0.1'],
        false,
      )
      expect(
        (document.querySelector('[data-id="0.0"]') as HTMLElement).style
          .display,
      ).toBe('none')

      const nextState = await handleDragEnded(
        { canceled: true },
        dragState!,
        null,
      )
      expect(nextState).toBeNull()
      expect(
        (document.querySelector('[data-id="0.0"]') as HTMLElement).style
          .display,
      ).toBe('')
      expect(posted.filter((m) => m.type === 'nodeMoved')).toEqual([])
    } finally {
      Object.defineProperty(window, 'parent', {
        value: prevParent,
        configurable: true,
      })
      window.postMessage = prevPostMessage
    }
  })

  test('toggling Alt during multi-drag shows all other dragged elements at 0.5 opacity as copy ghosts and hides them again on release', async () => {
    document.body.innerHTML = `
      <div id="App">
        <div data-id="0" data-node-id="root" data-node-type="element" data-is-root-component="true" style="display:flex;flex-direction:column;">
          <div data-id="0.0" data-node-id="a" data-node-type="element">A</div>
          <div data-id="0.1" data-node-id="b" data-node-type="element">B</div>
        </div>
      </div>
    `
    stub('#App', rect({ left: 0, top: 0, width: 400, height: 400 }))
    stub('[data-id="0"]', rect({ left: 0, top: 0, width: 400, height: 400 }))
    stub('[data-id="0.0"]', rect({ left: 10, top: 10, width: 100, height: 40 }))
    stub('[data-id="0.1"]', rect({ left: 10, top: 60, width: 100, height: 40 }))

    const dragState = handleDragStarted(
      { x: 50, y: 80 },
      ['0.0', '0.1'],
      false,
    )!
    const other = document.querySelector('[data-id="0.0"]') as HTMLElement
    expect(other.style.display).toBe('none')

    // Press Alt -> copy mode shows all other dragged elements at 0.5 opacity
    const copyState = (await handleDragAltToggle(true, dragState))!
    expect(other.style.display).toBe('')
    expect(other.style.opacity).toBe('0.5')

    // Release Alt -> move mode hides them again
    const moveState = (await handleDragAltToggle(false, copyState))!
    expect(other.style.display).toBe('none')
    expect(other.style.opacity).toBe('')

    await handleDragEnded({ canceled: true }, moveState, null)
    expect(other.style.display).toBe('')
    expect(other.style.opacity).toBe('')
  })

  test('optimistically clones all dragged elements into target container on Alt+drop (copy mode)', async () => {
    document.body.innerHTML = `
      <div id="App">
        <div data-id="0" data-node-id="root" data-node-type="element" data-is-root-component="true" style="display:flex;flex-direction:column;">
          <div data-id="0.0" data-node-id="a" data-node-type="element">A</div>
          <div data-id="0.1" data-node-id="b" data-node-type="element">B</div>
          <div data-id="0.2" data-node-id="target" data-node-type="element" style="display:flex;flex-direction:column;">
            <div data-id="0.2.0" data-node-id="c" data-node-type="element">C</div>
          </div>
        </div>
      </div>
    `
    stub('#App', rect({ left: 0, top: 0, width: 400, height: 400 }))
    stub('[data-id="0"]', rect({ left: 0, top: 0, width: 400, height: 400 }))
    stub('[data-id="0.0"]', rect({ left: 10, top: 10, width: 100, height: 40 }))
    stub('[data-id="0.1"]', rect({ left: 10, top: 60, width: 100, height: 40 }))
    stub(
      '[data-id="0.2"]',
      rect({ left: 10, top: 120, width: 200, height: 120 }),
    )
    stub(
      '[data-id="0.2.0"]',
      rect({ left: 20, top: 140, width: 100, height: 40 }),
    )

    const posted: EditorPostMessageType[] = []
    const prevParent = window.parent
    const prevPostMessage = window.postMessage
    Object.defineProperty(window, 'parent', {
      value: window,
      configurable: true,
    })
    window.postMessage = ((msg: EditorPostMessageType) => {
      posted.push(msg)
    }) as typeof window.postMessage

    try {
      const dragState = handleDragStarted(
        { x: 50, y: 80 },
        ['0.0', '0.1'],
        true,
      )!
      handleDragMouseMove({ x: 60, y: 190 }, dragState, false)

      const nextState = await handleDragEnded({}, dragState, null)
      expect(nextState).toBeNull()

      const originalOther = document.querySelector(
        '[data-id="0"] > [data-id="0.0"]',
      ) as HTMLElement
      expect(originalOther.style.opacity).toBe('')
      expect(
        Array.from(document.querySelector('[data-id="0"]')!.children).map(
          (el) => el.getAttribute('data-id'),
        ),
      ).toEqual(['0.0', '0.1', '0.2'])
      expect(
        Array.from(document.querySelector('[data-id="0.2"]')!.children).map(
          (el) => el.getAttribute('data-id'),
        ),
      ).toEqual(['0.2.0', '0.0', '0.1'])
    } finally {
      Object.defineProperty(window, 'parent', {
        value: prevParent,
        configurable: true,
      })
      window.postMessage = prevPostMessage
    }
  })
})

import { describe, expect, test } from 'bun:test'
import { toCloudflareImageDeliveryUrl, transformRelativePaths } from './media'

describe('transformRelativePaths()', () => {
  const transformer = transformRelativePaths('https://toddle.dev')

  test('it transforms relative src attributes to be absolute', () => {
    expect(
      transformer({
        nodes: {
          '1': {
            type: 'element',
            attrs: {
              src: {
                type: 'value',
                value: '/foo/img.png',
              },
            },
          },
          '2': {
            type: 'element',
            attrs: {
              src: {
                type: 'value',
                value: 'picture.webp',
              },
            },
          },
          '3': {
            type: 'element',
            attrs: {
              src: {
                type: 'value',
                value: './img.png',
              },
            },
          },
        },
      } as any),
    ).toEqual({
      nodes: {
        '1': {
          type: 'element',
          attrs: {
            src: {
              type: 'value',
              value: 'https://toddle.dev/foo/img.png',
            },
          },
        },
        '2': {
          type: 'element',
          attrs: {
            src: {
              type: 'value',
              value: 'https://toddle.dev/picture.webp',
            },
          },
        },
        '3': {
          type: 'element',
          attrs: {
            src: {
              type: 'value',
              value: 'https://toddle.dev/img.png',
            },
          },
        },
      },
    } as any)
  })
  test('it keeps absolute urls', () => {
    expect(
      transformer({
        nodes: {
          '1': {
            type: 'element',
            attrs: {
              src: {
                type: 'value',
                value: 'https://picsum.photos/200/300',
              },
            },
          },
        },
      } as any),
    ).toEqual({
      nodes: {
        '1': {
          type: 'element',
          attrs: {
            src: {
              type: 'value',
              value: 'https://picsum.photos/200/300',
            },
          },
        },
      },
    } as any)
  })
  test('it does not transform non-src attributes', () => {
    expect(
      transformer({
        nodes: {
          '1': {
            type: 'element',
            attrs: {
              href: {
                type: 'value',
                value: '/foo',
              },
            },
          },
        },
      } as any),
    ).toEqual({
      nodes: {
        '1': {
          type: 'element',
          attrs: {
            href: {
              type: 'value',
              value: '/foo',
            },
          },
        },
      },
    } as any)
  })
})

describe('toCloudflareImageDeliveryUrl()', () => {
  test('rewrites /cdn-cgi/imagedelivery/ URLs to imagedelivery.net and preserves other URLs', () => {
    const relativeResolved = toCloudflareImageDeliveryUrl(
      new URL(
        '/cdn-cgi/imagedelivery/ZIty0Vhmkm0nD-fBKJrTZQ/nordcraft:icon.png/16',
        'https://nordcraft.com',
      ),
    )
    const absoluteWithQuery = toCloudflareImageDeliveryUrl(
      new URL(
        'https://docs.nordcraft.com/cdn-cgi/imagedelivery/ZIty0Vhmkm0nD-fBKJrTZQ/docs:icon.webp/48?v=2',
      ),
    )
    const doubleSlashPath = toCloudflareImageDeliveryUrl(
      new URL(
        '/cdn-cgi/imagedelivery//evil.com/icon.png',
        'https://nordcraft.com',
      ),
    )
    const alreadyImageDelivery = toCloudflareImageDeliveryUrl(
      new URL(
        'https://imagedelivery.net/ZIty0Vhmkm0nD-fBKJrTZQ/nordcraft:icon.png/16',
      ),
    )
    const externalUrl = toCloudflareImageDeliveryUrl(
      new URL('https://example.com/favicon.png'),
    )
    const otherCdnCgiPath = toCloudflareImageDeliveryUrl(
      new URL('https://example.com/cdn-cgi/image/width=48/favicon.png'),
    )

    expect({
      relativeResolved: relativeResolved.href,
      absoluteWithQuery: absoluteWithQuery.href,
      doubleSlashOrigin: doubleSlashPath.origin,
      alreadyImageDelivery: alreadyImageDelivery.href,
      externalUrl: externalUrl.href,
      otherCdnCgiPath: otherCdnCgiPath.href,
    }).toEqual({
      relativeResolved:
        'https://imagedelivery.net/ZIty0Vhmkm0nD-fBKJrTZQ/nordcraft:icon.png/16',
      absoluteWithQuery:
        'https://imagedelivery.net/ZIty0Vhmkm0nD-fBKJrTZQ/docs:icon.webp/48?v=2',
      doubleSlashOrigin: 'https://imagedelivery.net',
      alreadyImageDelivery:
        'https://imagedelivery.net/ZIty0Vhmkm0nD-fBKJrTZQ/nordcraft:icon.png/16',
      externalUrl: 'https://example.com/favicon.png',
      otherCdnCgiPath: 'https://example.com/cdn-cgi/image/width=48/favicon.png',
    })
  })
})

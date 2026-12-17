import type { Component, NodeModel } from '@nordcraft/core'

const CLOUDFLARE_IMAGE_PATH_PREFIX = '/cdn-cgi/imagedelivery/'

export const isCloudflareImagePath = (path?: string | null): path is string =>
  typeof path === 'string' && path.startsWith(CLOUDFLARE_IMAGE_PATH_PREFIX)

/**
 * Rewrites `/cdn-cgi/imagedelivery/...` URLs to `https://imagedelivery.net/...`
 * so server-side `fetch()` calls (e.g. from Cloudflare Workers where same-zone
 * subrequests bypass the edge `/cdn-cgi/imagedelivery/` proxy, or from
 * self-hosted runtimes) can fetch Cloudflare-hosted images reliably.
 */
export const toCloudflareImageDeliveryUrl = (url: URL) => {
  if (!isCloudflareImagePath(url.pathname)) {
    return url
  }
  const deliveryUrl = new URL('https://imagedelivery.net')
  deliveryUrl.pathname = `/${url.pathname.slice(CLOUDFLARE_IMAGE_PATH_PREFIX.length)}`
  deliveryUrl.search = url.search
  return deliveryUrl
}

/**
 * Make all relative 'src' paths in a component absolute
 */
export const transformRelativePaths =
  (urlOrigin: string) => (component: Component) => ({
    ...component,
    nodes: Object.entries(component.nodes ?? {}).reduce((acc, [key, node]) => {
      return {
        ...acc,
        [key]: {
          ...node,
          ...(node?.type === 'element'
            ? {
                attrs: Object.entries(node.attrs ?? {}).reduce(
                  (acc, [key, formula]) => {
                    if (
                      ['src'].includes(key) &&
                      formula?.type === 'value' &&
                      typeof formula.value === 'string'
                    ) {
                      return {
                        ...acc,
                        [key]: {
                          ...formula,
                          value: new URL(formula.value, urlOrigin).href,
                        },
                      }
                    }
                    return { ...acc, [key]: formula }
                  },
                  {},
                ),
              }
            : {}),
        } as NodeModel,
      }
    }, {}),
  })

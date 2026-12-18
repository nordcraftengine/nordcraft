import { initIsEqual } from '@nordcraft/ssr'
import { Hono, type Handler, type MiddlewareHandler } from 'hono'
import type { GetConnInfo } from 'hono/conninfo'
import { cors } from 'hono/cors'
import { poweredBy } from 'hono/powered-by'
import { timing } from 'hono/timing'
import type { HonoEnv } from '../hono'
import type { PageLoader, PageLoaderUrls } from './loaders/types'
import { notFoundLoader } from './middleware/notFoundLoader'
import { proxyRequestHandler } from './routes/apiProxy'
import { setCookieHandler } from './routes/cookies'
import { customElement } from './routes/customElement'
import { favicon } from './routes/favicon'
import { fontRouter } from './routes/font'
import { manifest } from './routes/manifest'
import { pageHandler } from './routes/pageHandler'
import { robots } from './routes/robots'
import { routeHandler } from './routes/routeHandler'
import { serviceWorker } from './routes/serviceWorker'
import { sitemap } from './routes/sitemap'

export const getApp = <T extends Record<string, any>>(options: {
  getConnInfo: GetConnInfo
  staticRouter?: { path: string; handler: Handler }
  stylesheetRouter?: { path: string; handler: Handler }
  customCodeRouter?: { path: string; handler: Handler }
  componentsRouter?: { path: string; handler: Handler }
  pageLoader: {
    loader: PageLoader
    urls: PageLoaderUrls
  }
  fileLoaders: MiddlewareHandler[]
  earlyMiddleware?: MiddlewareHandler[]
  cacheBuster?: string
  noIndex?: boolean
  shouldCache?: boolean
}) => {
  // Inject isEqual on globalThis used by some builtin formulas
  initIsEqual()

  const app = new Hono<HonoEnv<T>>({ strict: false })

  app.use(async (c, next) => {
    c.set('app', app)
    await next()
  })

  app.use(
    timing({
      // Potentially only enable detailed timing in development mode
      // to avoid potential timing attacks in production
      // See https://developers.cloudflare.com/workers/reference/security-model/#step-1-disallow-timers-and-multi-threading
      enabled: true,
    }),
  )

  options.earlyMiddleware?.forEach((mw) => app.use(mw))

  app.use(poweredBy({ serverName: 'Nordcraft' })) // 🌲🌲🌲

  if (options.staticRouter) {
    app.use(options.staticRouter.path, options.staticRouter.handler)
  }

  // Nordcraft specific endpoints/services on /.toddle/ subpath 👇
  app.route('/.toddle/fonts', fontRouter)
  // Proxy endpoint for Nordcraft APIs
  app.all(
    '/.toddle/omvej/components/:componentName/apis/:apiName',
    proxyRequestHandler((requestContext) =>
      options.getConnInfo(requestContext),
    ),
  )
  app.get('/.nordcraft/cookies/set-cookie', setCookieHandler)

  app.options(
    '/.toddle/custom-element/:filename{.+.js}',
    cors({
      origin: '*',
      allowMethods: ['GET', 'OPTIONS'],
      maxAge: 86400,
    }),
  )

  // Load project info and all routes for endpoints below to use
  app.use(...options.fileLoaders)

  app.get(
    '/.toddle/custom-element/:filename{.+.js}',
    customElement(options.pageLoader.loader),
  )

  if (options.stylesheetRouter) {
    app.get(options.stylesheetRouter.path, options.stylesheetRouter.handler)
  }
  if (options.customCodeRouter) {
    app.get(options.customCodeRouter.path, options.customCodeRouter.handler)
  }
  if (options.componentsRouter) {
    app.get(options.componentsRouter.path, options.componentsRouter.handler)
  }

  // Load a route if it matches the URL
  app.all('/*', routeHandler(options.getConnInfo))

  // Load default resource endpoints
  app.get('/sitemap.xml', sitemap)
  app.get('/robots.txt', robots)
  app.get('/manifest.json', manifest)
  app.get('/favicon.ico', favicon({ shouldCache: options.shouldCache ?? true }))
  app.get('/serviceWorker.js', serviceWorker)

  // Load a page if it matches the URL
  app.get(
    '/*',
    pageHandler({
      pageLoader: options.pageLoader.loader,
      urls: options.pageLoader.urls,
      cacheBuster: options.cacheBuster,
      noIndex: options.noIndex,
    }),
  )

  app.notFound(
    notFoundLoader({
      pageLoader: options.pageLoader.loader,
      urls: options.pageLoader.urls,
      cacheBuster: options.cacheBuster,
      noIndex: options.noIndex,
    }) as any,
  )

  return app
}

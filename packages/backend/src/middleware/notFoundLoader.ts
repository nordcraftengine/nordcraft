import { isPageComponent } from '@nordcraft/core'
import type { NotFoundHandler } from 'hono'
import type { HonoEnv, HonoProject, HonoRoutes } from '../../hono'
import type { PageLoader, PageLoaderUrls } from '../loaders/types'
import { nordcraftPage } from '../routes/nordcraftPage'

export const notFoundLoader: (
  pageLoader: PageLoader,
  options: PageLoaderUrls,
  cacheBuster?: string,
) => NotFoundHandler<HonoEnv<HonoRoutes & HonoProject>> =
  (pageLoader, options, cacheBuster) => async (ctx) => {
    const pageContent = await pageLoader({ ctx, name: '404' })
    const component = pageContent?.components?.['404']
    if (!component || !isPageComponent(component)) {
      return ctx.text('Not Found', {
        status: 404,
      })
    }
    return nordcraftPage({
      hono: ctx,
      project: ctx.var.project,
      files: pageContent,
      page: component,
      status: 404,
      options,
      cacheBuster,
      bodyEndHtml: ctx.var.bodyEndHtml,
    })
  }

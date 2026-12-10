import { createApiStateComponents } from './api-state-project'
import { SSR_API_FILES_PATH } from './constants'

export const page = 'ApiStatePage'

export const components = createApiStateComponents({
  shouldFetch: true,
  ssrEnabled: true,
  apiUrl: SSR_API_FILES_PATH,
})

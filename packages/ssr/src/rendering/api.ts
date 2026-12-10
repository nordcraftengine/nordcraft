import type {
  ApiStatus,
  Component,
  ComponentData,
  FormulaContext,
  LegacyApiStatus,
} from '@nordcraft/core'
import { isDefined, mapObject, ToddleComponent } from '@nordcraft/core'
import type { ProjectFiles, SsrFormulaHandler } from '../ssr.types'

export { sortApiEntries } from '@nordcraft/core'

export type ApiCache = Record<string, ApiStatus>

export type ApiEvaluator = (args: {
  component: Component
  formulaContext: FormulaContext
  data: ComponentData
  req: Request
  apiCache: ApiCache
  updateApiCache: (key: string, value: ApiStatus) => void
}) => Promise<
  Record<
    string,
    LegacyApiStatus | (ApiStatus & { inputs?: Record<string, unknown> })
  >
>

export const processComponentApis = <T extends Component>(
  component: T,
  files: ProjectFiles<SsrFormulaHandler>,
): T => {
  const toddleComponent = new ToddleComponent<SsrFormulaHandler>({
    component,
    getComponent: (name, packageName) => {
      const nodeLookupKey = [packageName, name].filter(isDefined).join('/')
      const component = packageName
        ? files.packages?.[packageName]?.components[name]
        : files.components[name]
      if (!component) {
        // eslint-disable-next-line no-console
        console.warn(`Unable to find component ${nodeLookupKey} in files`)
        return undefined
      }

      return component
    },
    packageName: undefined,
    globalFormulas: {
      formulas: files.formulas,
      packages: files.packages,
    },
  })
  return {
    ...component,
    apis: component.apis
      ? mapObject(component.apis, ([key, api]) => [
          key,
          { ...api, dependsOn: toddleComponent.apis[key]?.dependsOn ?? [] },
        ])
      : undefined,
  }
}

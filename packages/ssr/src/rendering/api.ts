import type {
  ApiStatus,
  Component,
  ComponentAPI,
  ComponentData,
  FormulaContext,
  LegacyApiStatus,
  Nullable,
} from '@nordcraft/core'
import { isDefined, mapObject, ToddleComponent } from '@nordcraft/core'
import type { ProjectFiles, SsrFormulaHandler } from '../ssr.types'

export type ApiCache = Record<string, ApiStatus>

export type UpdateApiCache = (
  key: string,
  value: ApiStatus,
  serializedHeaders?: Nullable<string[]>,
) => void

export type ApiEvaluator = (args: {
  component: Component
  formulaContext: FormulaContext
  data: ComponentData
  req: Request
  apiCache: ApiCache
  updateApiCache: UpdateApiCache
}) => Promise<
  Record<
    string,
    LegacyApiStatus | (ApiStatus & { inputs?: Record<string, unknown> })
  >
>

const compareApiDependencies = (
  a: Nullable<ComponentAPI>,
  b: Nullable<ComponentAPI>,
) => {
  if (!isDefined(a)) {
    return 1
  }
  if (!isDefined(b)) {
    return -1
  }
  const isADependentOnB = a.dependsOn?.includes(b.name) ?? false
  const isBDependentOnA = b.dependsOn?.includes(a.name) ?? false
  if (isADependentOnB === isBDependentOnA) {
    return 0
  }
  // 1 means A goes last - hence B is evaluated before A
  return isADependentOnB ? 1 : -1
}

export const sortApiEntries = (apis: Array<[string, Nullable<ComponentAPI>]>) =>
  [...apis].sort(([_, a], [__, b]) => compareApiDependencies(a, b))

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

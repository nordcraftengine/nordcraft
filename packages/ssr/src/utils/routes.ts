import type { RouteDeclaration } from '@nordcraft/core'
import {
  applyFormula,
  createStylesheet,
  theme as defaultTheme,
  filterObject,
  isPageComponent,
  isToddleFormula,
  mapObject,
  toBoolean,
  type FormulaContext,
  type PluginFormula,
} from '@nordcraft/core'
import { takeIncludedComponents } from '../components/utils'
import {
  generateCustomCodeFile,
  hasCustomCode,
  isV2CodeFormula,
  takeReferencedFormulasAndActions,
} from '../custom-code/codeRefs'
import { getServerToddleObject } from '../rendering/formulaContext'
import { removeTestData } from '../rendering/testData'
import type { ProjectFiles, Route, ToddleProject } from '../ssr.types'

export interface Routes {
  pages: Record<string, { name: string; route: RouteDeclaration }>
  routes: Record<string, Route>
}

export type ProjectFilesWithCustomCode<FormulaHandler = string> =
  ProjectFiles<FormulaHandler> & {
    customCode: boolean
  }

export type Files = Record<string, ProjectFilesWithCustomCode>

export type ProjectWithConfig = {
  project: ToddleProject
  config: ProjectFiles['config']
  bodyEndHtml?: string
}

export const splitRoutes = ({
  branchName,
  files,
  project,
}: {
  branchName: string
  files: ProjectFiles
  project: ToddleProject
}): {
  project: ProjectWithConfig
  routes: Routes
  files: Files
  styles: Record<string, string>
  code: Record<string, string>
} => {
  const filesMap: Files = {}
  const stylesMap: Record<string, string> = {}
  const codeMap: Record<string, string> = {}

  const routes: Routes = {
    routes: { ...(files.routes ?? {}) },
    pages: {},
  }
  Object.entries(files.components).forEach(([name, component]) => {
    if (component) {
      // We try to provide a meaningful formula context here
      // but since we don't have a request at build time,
      // some data will be missing
      const formulaContext: Partial<FormulaContext> = {
        toddle: getServerToddleObject(files),
        env: {
          isServer: true,
          logErrors: false,
          branchName: branchName,
        } as any,
      }
      const usedAsWebComponent = toBoolean(
        applyFormula(
          component.customElement?.enabled,
          formulaContext as any,
          undefined,
        ),
      )
      const isPage = isPageComponent(component)
      if (!isPage && !usedAsWebComponent) {
        // Skip components that are not used as web components or that are pages
        return
      }
      if (isPage) {
        routes.pages[name] = {
          name,
          route: {
            path: component.route.path,
            query: component.route.query,
          },
        }
      }
      const components = takeIncludedComponents({
        root: component,
        projectComponents: files.components,
        packages: files.packages,
        includeRoot: true,
      })
      const themes = files.themes ?? {
        defaultTheme: files.config?.theme ?? defaultTheme,
      }

      const styles = createStylesheet(component, components, themes, {
        // The reset stylesheet is loaded separately
        includeResetStyle: false,
        // Font faces are created from a stylesheet referenced in the head
        createFontFaces: false,
      })
      stylesMap[name] = styles
      let customCode = false
      let formulas: Record<string, PluginFormula<string>> = {}
      if (hasCustomCode(component, files)) {
        customCode = true
        const code = takeReferencedFormulasAndActions({
          component,
          files,
        })
        const output = generateCustomCodeFile({
          code,
          componentName: component.name,
          projectId: project.short_id,
        })
        codeMap[name] = output
        formulas = filterObject(
          code.__PROJECT__.formulas,
          ([_, formula]) =>
            isToddleFormula(formula) || isV2CodeFormula(formula),
        )
      }

      filesMap[name] = {
        customCode,
        config: files.config,
        themes: files.themes,
        components: Object.fromEntries(
          components.map((c) => [c.name, removeTestData(c)]),
        ),
        formulas,
        ...(files.packages
          ? {
              packages: mapObject(files.packages, ([key, pkg]) => [
                key,
                pkg
                  ? {
                      ...pkg,
                      components: mapObject(
                        // Only include package components that are used by the page
                        filterObject(pkg.components, ([_, pkgComponent]) =>
                          components.some(
                            (c) =>
                              pkgComponent &&
                              c.name ===
                                `${pkg.manifest.name}/${pkgComponent.name}`,
                          ),
                        ),
                        // Remove test data from package components
                        ([cKey, c]) => [cKey, c ? removeTestData(c) : c],
                      ),
                      // Actions are not available during SSR
                      actions: {},
                      // TODO: Only include relevant formulas from packages
                      formulas: filterObject(
                        pkg.formulas ?? {},
                        ([_, pkgFormula]) =>
                          isToddleFormula(pkgFormula) ||
                          isV2CodeFormula(pkgFormula),
                      ),
                    }
                  : undefined,
              ]),
            }
          : undefined),
      }
    }
  })

  return {
    routes,
    files: filesMap,
    styles: stylesMap,
    code: codeMap,
    project: { project, config: files.config },
  }
}

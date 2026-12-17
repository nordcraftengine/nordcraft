import type {
  ApiBase,
  Component,
  CustomProperty,
  CustomPropertyName,
  Formula,
  FormulaHandlerV2,
  NodeStyleModel,
  Nullable,
  OldTheme,
  PluginAction,
  PluginFormula,
  RedirectStatusCode,
  RouteDeclaration,
  Theme,
} from '@nordcraft/core'

export type FileGetter = (args: {
  package?: string
  name: string
  type: keyof ProjectFiles
}) => Promise<
  Component | PluginAction | PluginFormula<string> | Route | Theme | ApiService
>

export interface ToddleProject {
  name: string
  description?: string | null
  short_id: string
  id: string
  type: 'app' | 'package'
  thumbnail?: { path: string } | null
}

export interface ProjectFiles<FormulaHandler = string> {
  // Partial to make sure we check for the existence of a Component
  components: Partial<Record<string, Component>>
  packages?: Partial<Record<string, InstalledPackage<FormulaHandler>>>
  actions?: Record<string, PluginAction>
  formulas?: Record<string, PluginFormula<FormulaHandler>>
  routes?: Record<string, Route>
  config?: {
    // See https://github.com/nordcraftengine/nordcraft/releases
    runtimeVersion?: string
    theme?: OldTheme
    meta?: {
      icon?: { formula: Formula }
      robots?: { formula: Formula }
      sitemap?: { formula: Formula }
      manifest?: { formula: Formula }
      serviceWorker?: { formula: Formula }
    }
    editorSettings?: {
      snapSize?: number
      canvas?: Nullable<{
        style?: Nullable<NodeStyleModel>
        customProperties?: Nullable<Record<CustomPropertyName, CustomProperty>>
      }>
    }
  }
  themes?: Record<string, Theme>
  services?: Record<string, ApiService>
  /**
   * Markdown instructions for the Nordcraft agent, keyed by name.
   * Editor and agent data only. Never used at runtime.
   */
  instructions?: Partial<Record<string, Nullable<ProjectInstruction>>>
}

export type InstructionAgentMode = 'build' | 'plan' | 'ask' | 'review'

export interface ProjectInstruction {
  /** One or two sentences on what the file covers. The agent sees it. */
  description: string
  /**
   * always: in the system prompt every turn.
   * onDemand: listed, and loaded with loadSkill.
   * never: disabled. Kept on the branch, ignored by the agent.
   */
  mode: 'always' | 'onDemand' | 'never'
  /** Agent modes that get this file. Absent means all of them. */
  agents?: InstructionAgentMode[]
  /** Markdown. */
  content: string
}

interface BaseApiService {
  name: string // Should we deprecate this?
  baseUrl?: Formula
  docsUrl?: Formula
  apiKey?: Formula
  meta?: Record<string, unknown>
}

interface SupabaseApiService extends BaseApiService {
  type: 'supabase'
  meta?: {
    projectUrl?: Formula
  }
}

interface XanoApiService extends BaseApiService {
  type: 'xano'
}

interface DatoCmsApiService extends BaseApiService {
  type: 'datocms'
}

interface UmbracoApiService extends BaseApiService {
  type: 'umbraco'
}

interface ContentfulApiService extends BaseApiService {
  type: 'contentful'
}

interface CustomApiService extends BaseApiService {
  type: 'custom'
}

export type ApiService =
  | ContentfulApiService
  | CustomApiService
  | DatoCmsApiService
  | SupabaseApiService
  | UmbracoApiService
  | XanoApiService

export type InstalledPackage<FormulaHandler = string> = Pick<
  ProjectFiles<FormulaHandler>,
  // we might want to add themes + config later
  'components' | 'actions' | 'formulas'
> & {
  manifest: {
    name: string
    // commit represents the commit hash (version) of the package
    commit: string
  }
}

export type SsrFormulaHandler = FormulaHandlerV2 | string

interface BaseRoute {
  source: RouteDeclaration
  destination: ApiBase
  enabled?: { formula: Formula }
}

export interface RewriteRoute extends BaseRoute {
  type: 'rewrite'
}

export interface RedirectRoute extends BaseRoute {
  type: 'redirect'
  status?: RedirectStatusCode
}

export type Route = RewriteRoute | RedirectRoute

export type RuntimeProjectArtifact =
  | 'project'
  | 'routes'
  | 'components'
  | 'styles'
  | 'customCode'
  | 'pageComponentsJson'

export interface RuntimeReleaseManifest {
  schemaVersion: 1
  runtimeVersion: string
  compatibilityDate: string
  compatibilityFlags: string[]
  production: {
    backend: string
    staticAssets: string[]
    projectArtifacts: RuntimeProjectArtifact[]
  }
  preview: {
    backend: string
    staticAssets: string[]
  }
}

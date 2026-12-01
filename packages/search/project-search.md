# Nordcraft Project Search Syntax

Query syntax supported by `@nordcraft/search` (`findSearch`, `createSearchRules`, `parseSearchQuery`).

Queries combine **freetext**, **references (`@`)**, **node selectors (`<...>`)**, **scopes (`in:`)**, **type filters (`is:`)**, and **negation (`-`)**. All tokens in a query are ANDed together.

---

## Segment Matching

Path segments in `@<kind>:...`, `in:...`, `<component:...>`, and `<Package/Component>` are case-insensitive and support three modes:

| Mode | Syntax | Behavior | Example |
| :--- | :--- | :--- | :--- |
| **Prefix** *(default)* | `value` | Starts with `value` | `@component:ui-` |
| **Exact** | `"value"` | Equals `value` | `@component:"Button"` |
| **Wildcard** | `*value*`, `*` | `*` matches any characters | `@component:*button*`, `@event:*` |

> Tip: For programmatic "Show references" lookups, quote each segment (e.g. `@workflow:"Broadcaster"/"Emit event"`) to avoid prefix collisions.

---

## References (`@` / `ref:`)

Find references to an entity using `@<kind>:<target>` (or `ref:<kind>:<target>`). Separate hierarchy segments with `/`. Both display names and internal keys are matched.

| Kind (and aliases) | Syntax | Matches |
| :--- | :--- | :--- |
| `component` | `@component:<Component>`<br>`@component:<Package>/<Component>` | Component instance nodes and context subscriptions |
| `formula` | `@formula:<Formula>`<br>`@formula:/<Formula>`<br>`@formula:<Package>/<Formula>`<br>`@formula:<Component>/<Formula>` | Project, package, or component formula calls and context subscriptions (`/` forces project scope) |
| `workflow` | `@workflow:<Workflow>`<br>`@workflow:<Component>/<Workflow>`<br>`@workflow:<Package>/<Component>/<Workflow>` | `TriggerWorkflow` actions and context subscriptions |
| `workflow-param` | `@workflow-param:<Workflow>/<Param>`<br>`@workflow-param:<Component>/<Workflow>/<Param>` | `Parameters.<Param>` formulas and `TriggerWorkflow` parameter bindings |
| `context` | `@context:<Component>`<br>`@context:<Component>/<Member>`<br>`@context:<Package>/<Component>/<Member>` | External context subscriptions, `Contexts.*` formulas, and context workflow calls |
| `action` | `@action:<Action>`<br>`@action:/<Action>`<br>`@action:<Package>/<Action>` | Project, package, and built-in workflow actions (`/` forces project scope) |
| `var`, `variable` | `@var:<Variable>`<br>`@var:<Component>/<Variable>` | `Variables.<Variable>` formulas and `SetVariable` actions |
| `attr`, `attribute` | `@attr:<Attribute>`<br>`@attr:<Component>/<Attribute>`<br>`@attr:<Package>/<Component>/<Attribute>` | `Attributes.<Attribute>` formulas and instance attribute bindings |
| `event` | `@event:<Event>`<br>`@event:<Component>/<Event>`<br>`@event:<Package>/<Component>/<Event>` | `TriggerEvent` actions and node event listeners |
| `api` | `@api:<Api>`<br>`@api:<Component>/<Api>` | `Apis.<Api>` formulas and `Fetch` / `AbortFetch` actions |
| `service`, `api-service` | `@service:<Service>` | Component APIs using `<Service>` |
| `url-param`, `param` | `@url-param:<Param>`<br>`@url-param:<Component>/<Param>` | URL/Route parameter formulas and `SetURLParameter(s)` actions |
| `slot` | `@slot:<Slot>`<br>`@slot:<Component>/<Slot>`<br>`@slot:<Package>/<Component>/<Slot>` | `<slot>` definitions and nodes assigned to `slot="<Slot>"` |
| `css`, `theme`, `style-var` | `@css:--name` | `var(--name)` style declarations, custom property overrides, and theme properties |
| `package` | `@package:<Package>` | Component instances, context subscriptions, formulas, and actions from `<Package>` |

---

## Node Selectors (`<...>`)

Query `component-node` items with CSS-like selectors. Tag, `#id`, and `.class` default to exact match and support `*` wildcards.

| Selector | Examples | Notes |
| :--- | :--- | :--- |
| **Element tag** | `<div>`, `<button>`, `<h*>`, `<element:svg>` | Lowercase/wildcard names also match component instances with matching names |
| **Component instance** | `<Button>`, `<ui/Card>`, `<component:ui->`, `<component:"My Modal">` | `<PascalName>` is exact; `<component:...>` and `<Pkg/Comp>` default to prefix |
| **Slot / text** | `<slot>`, `<slot[name="header"]>`, `<text>` | Matches slot or text nodes |
| **ID** | `<#hero>`, `<div#main-*>` | Matches `node.id` or static `attrs.id` |
| **Class** | `<.btn>`, `<.card.primary>`, `<button.btn-*>` | Element nodes only; matches `node.classes` or static `attrs.class` |
| **Attribute** | `<img[alt]>`, `<a[target="_blank"]>`, `<a[href*="/blog"]>`, `<img[src^="/a"][src$=".png"]>`, `<a[href=/^https:/]>` | Existence or static value comparison (`=`, `*=`, `^=`, `$=`, or `/regex/`) |
| **Style** | `<[style:display]>`, `<[style:display=flex]>`, `<[style:color*="--primary"]>` | Matches inline `node.style` and `node.variants[].style` |
| **Event** | `<[event:click]>`, `<Button[event:broadcasted]>` | Matches nodes with a handler for `<trigger>` |
| **Assigned slot** | `<[slot]>`, `<[slot="header"]>`, `<span[slot=footer]>` | Matches nodes assigned to a slot |

---

## Scope (`in:`), Type (`is:` / `type:`), and Negation (`-`)

- **Component scope**: `in:Header <button>`, `in:"Broadcaster" is:workflow`, `in:*Page <img>`
- **Collection scope**: `in:<collection>` or `in:<collection>/<item>` for `components`, `formulas`, `actions`, `services`, `routes`, `themes`, `packages`, `instructions`, and `config` (e.g. `in:formulas`, `in:packages/ui`, `in:instructions`).
- **Type filter**: `is:<type>` or `type:<type>` (e.g. `is:page`, `is:workflow`, `is:formula`, `is:instruction`, `is:test-scenario`).
  Supported aliases: `page`, `component`, `element`, `component-instance`, `slot`, `text`, `node`, `formula`, `component-formula`, `project-formula`, `workflow`, `action`, `project-action`, `variable` (`var`), `attribute` (`attr`), `event`, `api`, `service`, `route`, `theme`, `package`, `style`, `variant`, `animation`, `custom-property`, `context`, `test-scenario`, `instruction` (as well as raw internal node types like `project-instruction` or `component-test-scenario`).
- **Negation**: Prefix `-` to exclude matches. Works on `<...>`, `@...` / `ref:...`, `in:...`, `is:` / `type:`, `"exact"`, and `/regex/` (unquoted words like `-foo` are treated as literal text).
  Examples: `<img> -<[alt]>`, `@component:Button -in:TestPage`, `is:formula /user/i -/admin/i`

---

## Freetext & Regex

Anything that does not parse as a structured token is searched as freetext across node fields:

- **Substring**: `Submit order`, `Variables, isOpen` *(case-insensitive)*
- **Exact**: `"myFormula"`, `"<div>"` *(case-insensitive exact field match; also escapes structured syntax)*
- **Regex**: `/myFormula/`, `/some string/i` *(case-sensitive by default)*
- **Selector + text**: `<button.cta> "Submit order"`, `in:Header <a> Pricing` *(also checks immediate child static text nodes)*

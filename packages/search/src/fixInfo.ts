import type { FixInfo, FixType } from './types'

export const FIX_INFO: Record<FixType, FixInfo> = {
  'replace-legacy-formula': {
    message: 'Replace the legacy formula with the modern version',
    scopes: ['instance', 'component', 'project'],
  },
  'replace-legacy-action': {
    message: 'Replace the legacy action with the modern version',
    scopes: ['instance', 'component', 'project'],
  },
  'delete-component': {
    message: 'Delete the component',
    scopes: ['instance', 'project'],
  },
  'delete-project-formula': {
    message: 'Delete the project formula',
    scopes: ['instance', 'project'],
  },
  'delete-project-action': {
    message: 'Delete the action',
    scopes: ['instance', 'project'],
  },
  'delete-api': {
    message: 'Delete the API',
    scopes: ['instance', 'component', 'project'],
  },
  'delete-fetch-input': {
    message: 'Delete the input override',
    scopes: ['instance', 'component', 'project'],
  },
  'delete-api-service': {
    message: 'Delete the API Service',
    scopes: ['instance', 'project'],
  },
  'delete-api-service-reference': {
    message: 'Delete the Service reference',
    scopes: ['instance', 'component', 'project'],
  },
  'delete-attribute': {
    message: 'Delete the attribute',
    scopes: ['instance', 'component', 'project'],
  },
  'delete-event': {
    message: 'Delete the event',
    scopes: ['instance', 'component', 'project'],
  },
  'delete-component-formula': {
    message: 'Delete the formula',
    scopes: ['instance', 'component', 'project'],
  },
  'delete-style-property': {
    message: 'Delete the style property',
    scopes: ['instance', 'component', 'project'],
  },
  'delete-orphan-node': {
    message: 'Delete the orphan node',
    scopes: ['instance', 'component', 'project'],
  },
  'remove-condition': {
    message: 'Remove unnecessary show/hide',
    scopes: ['instance', 'component', 'project'],
  },
  'remove-node': {
    message: 'Remove the node',
    scopes: ['instance', 'component', 'project'],
  },
  'delete-component-attribute': {
    message: 'Delete the attribute',
    scopes: ['instance', 'component', 'project'],
  },
  'delete-following-actions': {
    message: 'Delete the following actions',
    scopes: ['instance', 'component', 'project'],
  },
  'delete-variable': {
    message: 'Delete the variable',
    scopes: ['instance', 'component', 'project'],
  },
  'delete-unknown-action-argument': {
    message: 'Delete the argument',
    scopes: ['instance', 'component', 'project'],
  },
  'delete-unknown-action-event': {
    message: 'Delete the event',
    scopes: ['instance', 'component', 'project'],
  },
  'change-data-type': {
    message: 'Correct the data type',
    scopes: ['instance'],
  },
  'replace-legacy-style-variable': {
    message: 'Replace with a CSS variable',
    scopes: ['instance', 'component', 'project'],
  },
  'uninstall-package': {
    message: 'Uninstall package',
    scopes: ['instance', 'project'],
  },
  'add-to-theme': {
    message: 'Add CSS variable to theme',
    scopes: ['instance', 'component', 'project'],
  },
  'add-to-root-node': {
    message: 'Add CSS variable to the root node',
    scopes: ['instance', 'component'],
  },
  'delete-animation': {
    message: 'Delete the animation data',
    scopes: ['instance', 'component', 'project'],
  },
  'add-context-subscription': {
    message: 'Subscribe to context',
    scopes: ['instance', 'component', 'project'],
  },
  'remove-context-formula-subscription': {
    message: 'Remove context subscription',
    scopes: ['instance', 'component', 'project'],
  },
  'remove-context-workflow-subscription': {
    message: 'Remove context subscription',
    scopes: ['instance', 'component', 'project'],
  },
  'rename-named-component-formula': {
    message: 'Remove name property',
    scopes: ['instance', 'component', 'project'],
  },
  'rename-named-component-workflow': {
    message: 'Remove name property',
    scopes: ['instance', 'component', 'project'],
  },
  'remove-context-formula-arguments': {
    message: 'Remove context formula inputs',
    scopes: ['instance', 'component', 'project'],
  },
  'delete-test-scenario-reference': {
    message: 'Delete the test scenario reference',
    scopes: ['instance', 'component', 'project'],
  },
}

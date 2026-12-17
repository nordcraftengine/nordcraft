import { createStaticSizeConstraintRule } from './createStaticSizeConstraintRule'
import { noReferenceNodeRule } from './noReferenceNodeRule'
import { noReferenceProjectPackageRule } from './noReferencePackageRule'
import { requireExtensionRule } from './requireExtensionRule'
import { unknownBuiltinRule } from './unknownBuiltinRule'
import { unknownCookieRule } from './unknownCookieRule'

export default [
  noReferenceNodeRule,
  requireExtensionRule,
  unknownBuiltinRule,
  unknownCookieRule,
  // 100 KB is a large SVG
  createStaticSizeConstraintRule('svg', 100 * 1024),
  // 50 KB is a large img element (with potential base64 encoded image)
  createStaticSizeConstraintRule('img', 50 * 1024),
  noReferenceProjectPackageRule,
]

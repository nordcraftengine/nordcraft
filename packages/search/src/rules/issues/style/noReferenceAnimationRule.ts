import type { NodeStyleModel, Nullable } from '@nordcraft/core'
import type { AnimationNode, IssueRule } from '../../../types'
import { removeFromPathFix } from '../../../util/removeUnused.fix'

export const noReferenceAnimationRule: IssueRule<unknown, AnimationNode> = {
  code: 'no-reference animation',
  level: 'warning',
  category: 'No References',
  nodeTypes: 'animation',
  visit: (report, args) => {
    const { value, node, path, memo } = args
    const nodePath = path.slice(0, -1).join('.')
    const usedAnimation = memo(`animations-${nodePath}`, () => {
      const animations = new Set<string>()
      const visitStyle = (style: Nullable<NodeStyleModel>) =>
        Object.values(style ?? {})
          .filter((value) => typeof value === 'string')
          .flatMap((value) =>
            value
              .split(',')
              .flatMap((animation) => animation.trim().split(' ')),
          )
          .forEach((animation) => {
            animations.add(animation)
          })

      visitStyle(node.style)
      Object.values(node.variants ?? {}).forEach((variant) =>
        visitStyle(variant.style),
      )
      return animations
    })

    if (usedAnimation.has(value.key)) {
      return
    }

    report({
      path: path,
      info: {
        title: `Unused animation`,
        description: `The animation "${value.key}" is defined but never used. Edit the element to clean unused animations.`,
      },
      fixes: ['delete-animation'],
    })
  },
  fixes: {
    'delete-animation': {
      fix: removeFromPathFix,
      message: 'Delete the animation data',
      scopes: ['instance', 'component', 'project'],
    },
  },
}

export type NoReferenceAnimationRuleFix = 'delete-animation'

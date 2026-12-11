import type { ComponentNodeNode, IssueRule } from '../../../types'
import { removeNodeFromPathFix } from '../../../util/removeUnused.fix'

export const noReferenceNodeRule: IssueRule<
  { node: string },
  ComponentNodeNode
> = {
  code: 'no-reference node',
  level: 'warning',
  category: 'No References',
  nodeTypes: 'component-node',
  visit: (report, args) => {
    const { path, component } = args
    const nodeId = path.at(-1)
    if (typeof nodeId !== 'string') {
      return
    }
    const referencedNodesInComponent = args.memo(
      `node-references-${component.name}`,
      () =>
        new Set(
          Object.values(component.nodes ?? {}).flatMap(
            (node) => node?.children ?? [],
          ),
        ),
    )

    if (nodeId !== 'root' && !referencedNodesInComponent.has(nodeId)) {
      report({
        path,
        info: {
          title: `Orphan node/element was found`,
          description: `A node is declared, but it is not included in any other element, including the root element. This node can safely be removed.`,
        },
        details: { node: nodeId },
        fixes: ['delete-orphan-node'],
      })
    }
  },
  fixes: {
    'delete-orphan-node': {
      fix: removeNodeFromPathFix,
      message: 'Delete the orphan node',
      scopes: ['instance', 'component', 'project'],
    },
  },
}

export type NoReferenceNodeRuleFix = 'delete-orphan-node'

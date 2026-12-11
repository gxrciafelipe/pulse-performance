/**
 * Minimal render helpers on top of react-test-renderer (already a dev
 * dependency). @testing-library/react-native v14 needs the extra
 * `test-renderer` package, which is not installed.
 */
import type React from 'react';
import { Text } from 'react-native';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';

export function renderTree(element: React.ReactElement): ReactTestRenderer {
  let tree: ReactTestRenderer | undefined;
  act(() => {
    tree = TestRenderer.create(element);
  });
  return tree as ReactTestRenderer;
}

function flatten(children: unknown): string {
  if (children === null || children === undefined || typeof children === 'boolean') return '';
  if (Array.isArray(children)) return children.map(flatten).join('');
  if (typeof children === 'string' || typeof children === 'number') return String(children);
  return '';
}

/** All rendered <Text> contents (outermost Text nodes only). */
export function allTexts(tree: ReactTestRenderer): string[] {
  return tree.root
    .findAllByType(Text)
    .map(node => flatten(node.props.children))
    .filter(t => t !== '');
}

export function hasText(tree: ReactTestRenderer, text: string): boolean {
  return allTexts(tree).includes(text);
}

export function hasA11yLabel(tree: ReactTestRenderer, label: string): boolean {
  return tree.root.findAll(n => n.props.accessibilityLabel === label).length > 0;
}

export function hasTestId(tree: ReactTestRenderer, id: string): boolean {
  return tree.root.findAll(n => n.props.testID === id).length > 0;
}

export { act };

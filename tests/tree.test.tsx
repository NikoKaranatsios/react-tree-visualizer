import { test } from 'node:test';
import assert from 'node:assert/strict';
import React, { useState } from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import TreeVisualizer from '../src/TreeVisualizer';
import { createComponentTree, formatProps } from '../src/componentTree';

test('declared elements, fragments and function components have names and depth limits', () => {
  function Hooked() { useState(0); throw new Error('Components must not be executed'); }
  const input = <section><React.Fragment><Hooked /></React.Fragment></section>;
  const tree = createComponentTree(input);
  assert.equal(tree.label, 'section');
  assert.equal(tree.children[0].label, 'Fragment');
  assert.equal(tree.children[0].children[0].label, 'Hooked');
  assert.equal(createComponentTree(input, 0).children.length, 0);
  assert.equal(createComponentTree(Hooked).label, 'Hooked');
});

test('class types retain default props without running constructors or render', () => {
  class Parent extends React.Component<{ title?: string }> {
    static defaultProps = { title: 'parent' };
    render() { throw new Error('Components must not be executed'); }
  }
  const tree = createComponentTree(Parent);
  assert.equal(tree.label, 'Parent');
  assert.deepEqual(tree.props, { title: 'parent' });
  assert.deepEqual(tree.children, []);
});

test('depth is normalized before traversing the tree', () => {
  const input = <section><div><span /></div></section>;
  for (const depth of [-1, -Infinity, NaN, 0]) {
    const tree = createComponentTree(input, depth);
    assert.equal(tree.label, 'section');
    assert.equal(tree.children.length, 0);
  }
  assert.equal(createComponentTree(input, 1.9).children[0].children.length, 0);
  assert.equal(createComponentTree(input, Infinity).children[0].children[0].label, 'span');

  let chain = <span />;
  for (let depth = 0; depth < 110; depth += 1) chain = <div>{chain}</div>;
  let inspectedDepth = 0;
  for (let node = createComponentTree(chain); node.children.length; node = node.children[0]) {
    inspectedDepth += 1;
  }
  assert.equal(inspectedDepth, 100);
});

test('selection persists across state updates and keyboard-accessible buttons are used', () => {
  const view = TestRenderer.create(<TreeVisualizer component={<section><span title="child" /></section>} />);
  let buttons = view.root.findAllByType('button');
  assert.equal(buttons[1].props.type, 'button');
  act(() => buttons[1].props.onClick());
  buttons = view.root.findAllByType('button');
  assert.equal(buttons[1].props['aria-pressed'], true);
  assert.equal(buttons[0].props['aria-pressed'], false);
  assert.equal(buttons[1].props.style.color, '#FF5722');
});

test('selection follows a keyed child when the declared children reorder', () => {
  function children(keys: string[]) {
    return <section>{keys.map((key) => <span key={key} title={key} />)}</section>;
  }
  const view = TestRenderer.create(<TreeVisualizer component={children(['a', 'b'])} />);
  act(() => view.root.findAllByType('button')[1].props.onClick());
  act(() => view.update(<TreeVisualizer component={children(['b', 'a'])} highlightColor="blue" />));
  const buttons = view.root.findAllByType('button');
  assert.equal(buttons[1].props['aria-pressed'], false);
  assert.equal(buttons[2].props['aria-pressed'], true);
  assert.equal(buttons[2].props.style.color, 'blue');
});

test('hidden props are neither formatted, rendered nor logged', (context) => {
  const log = context.mock.method(console, 'log', () => {});
  const warn = context.mock.method(console, 'warn', () => {});
  const error = context.mock.method(console, 'error', () => {});
  let accessed = false;
  const details = new Proxy({ marker: 'hidden-prop-value' }, {
    ownKeys(target) {
      accessed = true;
      return Reflect.ownKeys(target);
    },
  });
  const view = TestRenderer.create(
    <TreeVisualizer component={<span data-details={details} />} showProps={false} />
  );
  assert.deepEqual(view.root.findByType('button').children, ['span']);
  assert.equal(accessed, false);
  assert.equal(log.mock.callCount(), 0);
  assert.equal(warn.mock.callCount(), 0);
  assert.equal(error.mock.callCount(), 0);
});

test('props may include circular references, bigint and callbacks', () => {
  const circular: Record<string, unknown> = {};
  circular.self = circular;
  const text = formatProps({ circular, count: BigInt(12), onClick() {} });
  assert.match(text, /Circular/);
  assert.match(text, /12n/);
  assert.match(text, /Function onClick/);
  const view = TestRenderer.create(
    <TreeVisualizer component={<span data-details={circular} data-count={12n} />} />
  );
  assert.match(view.root.findByType('button').children.join(''), /Circular.*12n/);
});

test('prop formatting is bounded and skips accessors and toJSON methods', () => {
  let invoked = false;
  const data = {
    get field() { invoked = true; return 'getter value'; },
    toJSON() { invoked = true; return 'custom JSON'; },
  };
  const shared = { count: 1 };
  const result = JSON.parse(formatProps({ data, first: shared, second: shared }));
  assert.equal(invoked, false);
  assert.equal(result.data.field, '[Accessor]');
  assert.equal(result.data.toJSON, '[Function toJSON]');
  assert.deepEqual(result.first, result.second);
  assert.match(formatProps({ list: Array(1000).fill(1) }), /Truncated/);
  assert.match(formatProps({ one: { two: { three: { four: { five: {} } } } } }), /Max depth/);
  assert.ok(formatProps({ list: Array(1000).fill('a'.repeat(100_000)) }).length <= 4096);
  assert.match(formatProps({ count: 10n ** 1000n }), /BigInt too large/);
  assert.equal(formatProps({ date: new Date(0) }), '{"date":"1970-01-01T00:00:00.000Z"}');
});

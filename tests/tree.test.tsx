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

test('deep child arrays do not count against the JSX depth limit', () => {
  let nested: React.ReactNode = <span key="leaf"><strong /></span>;
  for (let index = 0; index < 20_000; index += 1) nested = [nested];

  const tree = createComponentTree(<section>{nested}</section>, 1);
  assert.deepEqual(tree.children.map((child) => child.label), ['span']);
  assert.deepEqual(tree.children[0].children, []);
});

test('child arrays skip cycles and stop at the traversal limit', () => {
  const shared = React.Children.toArray(<span key="shared" />);
  const cyclic: React.ReactNode[] = [shared];
  cyclic.push(cyclic, shared);
  const tree = createComponentTree(React.createElement('section', { children: cyclic }));
  assert.deepEqual(tree.children.map((child) => child.label), ['span', 'span']);
  assert.notEqual(tree.children[0].id, tree.children[1].id);

  const longArray: React.ReactNode[] = Array(100_002).fill(null);
  longArray[0] = <span />;
  longArray[longArray.length - 1] = <div />;
  const bounded = createComponentTree(React.createElement('section', { children: longArray }));
  assert.deepEqual(bounded.children.map((child) => child.label), ['span']);
});

test('a non-array iterable is a leaf without requesting its iterator', (context) => {
  const getIterator = context.mock.fn(() => [<span />].values());
  const input = React.createElement('section', { children: { [Symbol.iterator]: getIterator } });
  const tree = createComponentTree(input);

  assert.deepEqual(tree.children.map((child) => child.label), ['Iterable children (not inspected)']);
  assert.deepEqual(tree.children[0].children, []);
  assert.equal(getIterator.mock.callCount(), 0);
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

test('a generator leaf stays selected across rerenders without consuming the generator', () => {
  let starts = 0;
  function* children() {
    starts += 1;
    yield <span key="child"><strong /></span>;
  }
  function section(generator: ReturnType<typeof children>) {
    return React.createElement('section', { children: [generator, <footer key="footer" />] });
  }

  const input = section(children());
  const view = TestRenderer.create(<TreeVisualizer component={input} maxDepth={1} showProps={false} />);
  const leaf = view.root.findAllByType('button')[1];
  assert.deepEqual(leaf.children, ['Iterable children (not inspected)']);

  act(() => leaf.props.onClick());
  assert.equal(view.root.findAllByType('button')[1]?.props['aria-pressed'], true);

  act(() => view.update(<TreeVisualizer component={input} maxDepth={2} showProps={false} />));
  assert.equal(view.root.findAllByType('button')[1]?.props['aria-pressed'], true);

  act(() => view.update(<TreeVisualizer component={section(children())} maxDepth={2} showProps={false} />));
  const buttons = view.root.findAllByType('button');
  assert.deepEqual(buttons.map((button) => button.children), [
    ['section'], ['Iterable children (not inspected)'], ['footer'],
  ]);
  assert.equal(buttons[1].props['aria-pressed'], true);
  assert.equal(buttons[1].props.style.color, '#FF5722');
  assert.equal(starts, 0);
});

test('selection follows a keyed child when the declared children reorder', () => {
  function children(keys: string[]) {
    return <section>{[
      keys.map((key) => <span key={key} title={key} />),
      [<span key="a" title="different group" />],
    ]}</section>;
  }
  const view = TestRenderer.create(<TreeVisualizer component={children(['a', 'b'])} />);
  act(() => view.root.findAllByType('button')[1].props.onClick());
  act(() => view.update(<TreeVisualizer component={children(['b', 'a'])} highlightColor="blue" />));
  const buttons = view.root.findAllByType('button');
  assert.equal(buttons[1].props['aria-pressed'], false);
  assert.equal(buttons[2].props['aria-pressed'], true);
  assert.equal(buttons[2].props.style.color, 'blue');
  assert.equal(buttons[3].props['aria-pressed'], false);
});

test('selection does not transfer when a different element type reuses the key', () => {
  const view = TestRenderer.create(<TreeVisualizer component={<section><span key="a" /></section>} />);
  act(() => view.root.findAllByType('button')[1].props.onClick());
  act(() => view.update(<TreeVisualizer component={<section><div key="a" /></section>} />));
  assert.ok(view.root.findAllByType('button').every((button) => !button.props['aria-pressed']));
});

test('a descendant loses selection when its root or parent changes type', () => {
  const First = function Parent({ children }: React.PropsWithChildren) { return <>{children}</>; };
  const Second = function Parent({ children }: React.PropsWithChildren) { return <>{children}</>; };
  const view = TestRenderer.create(
    <TreeVisualizer component={<section><First key="a"><span /></First></section>} />
  );
  act(() => view.root.findAllByType('button')[2].props.onClick());
  act(() => view.update(
    <TreeVisualizer component={<section><Second key="a"><span /></Second></section>} />
  ));
  assert.ok(view.root.findAllByType('button').every((button) => !button.props['aria-pressed']));

  act(() => view.root.findAllByType('button')[2].props.onClick());
  act(() => view.update(
    <TreeVisualizer component={<article><Second key="a"><span /></Second></article>} />
  ));
  assert.ok(view.root.findAllByType('button').every((button) => !button.props['aria-pressed']));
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

test('inspecting a component type never calls its propTypes validators', (context) => {
  const error = context.mock.method(console, 'error', () => {});
  const validator = context.mock.fn((props: { title: string }) => new Error(props.title));

  class Parent extends React.Component<{ title?: string; children?: React.ReactNode }> {
    static defaultProps = { title: 'hidden-default-value', children: <span /> };
    static propTypes = { title: validator };
    render() { throw new Error('Components must not be executed'); }
  }

  const view = TestRenderer.create(<TreeVisualizer component={Parent} showProps={false} />);
  assert.deepEqual(view.root.findAllByType('button').map((button) => button.children), [['Parent'], ['span']]);
  assert.equal(validator.mock.callCount(), 0);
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

test('prop previews work without Object.hasOwn', () => {
  const descriptor = Object.getOwnPropertyDescriptor(Object, 'hasOwn');
  assert.ok(descriptor);
  const props = Object.create({ inherited: true });
  Object.defineProperties(props, {
    title: { enumerable: true, value: 'preview' },
    getter: { enumerable: true, get() { throw new Error('Unexpected property access'); } },
  });

  let preview;
  try {
    Object.defineProperty(Object, 'hasOwn', { value: undefined });
    preview = formatProps(props);
  } finally {
    Object.defineProperty(Object, 'hasOwn', descriptor);
  }
  assert.deepEqual(JSON.parse(preview), { title: 'preview', getter: '[Accessor]' });
});

import React from "react";

export interface ComponentNode {
  id: string;
  label: string;
  props: Record<string, unknown>;
  children: ComponentNode[];
}

const MAX_TREE_DEPTH = 100;
const MAX_CHILD_STEPS = 100_000;
const MAX_PROP_DEPTH = 5;
const MAX_PROP_ENTRIES = 50;
const MAX_PROP_STRING = 160;
const MAX_PROP_OUTPUT = 4096;
const BIGINT_LIMIT = 10n ** BigInt(MAX_PROP_STRING);

type ElementType = React.ReactElement["type"] | symbol;
const primitiveTypeIds = new Map<string | symbol, number>();
const referenceTypeIds = new WeakMap<object, number>();
let nextTypeId = 0;

function typeId(type: ElementType): number {
  if (typeof type === "string" || typeof type === "symbol") {
    const id = primitiveTypeIds.get(type) ?? nextTypeId++;
    primitiveTypeIds.set(type, id);
    return id;
  }
  const id = referenceTypeIds.get(type) ?? nextTypeId++;
  referenceTypeIds.set(type, id);
  return id;
}

function displayName(type: ElementType): string {
  if (typeof type === "string") return type;
  if (type === React.Fragment) return "Fragment";
  if (typeof type === "function") return (type as { displayName?: string }).displayName || type.name || "Anonymous";
  return (type as { displayName?: string }).displayName || "Component";
}

function childPath(parent: string, index: number, key: React.Key | null): string {
  if (key === null) return `${parent}/${index}`;
  const text = String(key);
  return `${parent}/k${text.length}:${text}`;
}

type ChildCollection = Iterable<React.ReactNode>;
type DeclaredProps = Record<string, unknown> & { children?: React.ReactNode };

// Reuse steps when a collection returns the same iterator on a later render.
const childSnapshots = new WeakMap<Iterator<React.ReactNode>, IteratorResult<React.ReactNode>[]>();

interface ChildFrame {
  collection: ChildCollection;
  iterator: Iterator<React.ReactNode>;
  snapshot?: IteratorResult<React.ReactNode>[];
  path: string;
  index: number;
}

function isChildCollection(value: React.ReactNode): value is ChildCollection {
  return Array.isArray(value) || (typeof value === "object" && value !== null
    && Symbol.iterator in value && typeof value[Symbol.iterator] === "function");
}

/** Inspect declared JSX without executing components, hooks or React internals. */
export function createComponentTree(
  component: React.ComponentType<any> | React.ReactElement,
  maxDepth = Infinity
): ComponentNode {
  const limit = maxDepth === Infinity
    ? MAX_TREE_DEPTH
    : Math.min(MAX_TREE_DEPTH, Number.isFinite(maxDepth) ? Math.max(0, Math.floor(maxDepth)) : 0);
  let remainingChildSteps = MAX_CHILD_STEPS;

  function* declaredChildren(value: React.ReactNode, path: string) {
    const stack: ChildFrame[] = [];
    const active = new Set<ChildCollection>();

    function openCollection(collection: React.ReactNode, collectionPath: string) {
      if (!isChildCollection(collection) || active.has(collection)) return;
      const isArray = Array.isArray(collection);
      const iterator = isArray
        ? Array.prototype.values.call(collection)
        : collection[Symbol.iterator]();
      const snapshot = isArray ? undefined : childSnapshots.get(iterator) ?? [];
      if (snapshot) childSnapshots.set(iterator, snapshot);
      stack.push({ collection, iterator, snapshot, path: collectionPath, index: 0 });
      active.add(collection);
    }

    // A singleton and the same element in a one-item collection share a key path.
    openCollection(React.isValidElement(value) ? [value] : value, path);
    while (stack.length > 0 && remainingChildSteps > 0) {
      const frame = stack[stack.length - 1];
      remainingChildSteps -= 1;
      const cached = frame.snapshot?.[frame.index];
      let step = cached ?? frame.iterator.next();
      if (!cached && frame.snapshot) {
        step = step.done ? { done: true, value: undefined } : { done: false, value: step.value };
        frame.snapshot.push(step);
      }
      if (step.done) {
        active.delete(frame.collection);
        stack.pop();
        continue;
      }
      const child = step.value;
      const index = frame.index++;
      if (React.isValidElement<DeclaredProps>(child)) {
        yield { element: child, path: childPath(frame.path, index, child.key) };
      } else {
        openCollection(child, childPath(frame.path, index, null));
      }
    }
  }

  function visit(type: ElementType, props: DeclaredProps, depth: number, path: string): ComponentNode {
    const id = `${path}/t${typeId(type)}`;
    const children: ComponentNode[] = [];
    if (depth < limit && remainingChildSteps > 0) {
      for (const child of declaredChildren(props.children, id)) {
        children.push(visit(child.element.type, child.element.props, depth + 1, child.path));
      }
    }
    const { children: _children, ...ownProps } = props;
    return { id, label: displayName(type), props: ownProps, children };
  }

  if (React.isValidElement(component)) {
    return visit(component.type, component.props as DeclaredProps, 0, childPath("root", 0, component.key));
  }
  const props: DeclaredProps = {};
  const defaults = component.defaultProps;
  for (const key in defaults) {
    if (props[key] === undefined) props[key] = defaults[key];
  }
  return visit(component, props, 0, childPath("root", 0, null));
}

export function formatProps(props: Record<string, unknown>): string {
  const ancestors = new WeakSet<object>();
  let remainingEntries = MAX_PROP_ENTRIES;

  function quote(value: string): string {
    return JSON.stringify(value.length > MAX_PROP_STRING
      ? `${value.slice(0, MAX_PROP_STRING)}…`
      : value);
  }

  function formatProperty(object: object, key: string, depth: number): string {
    const property = Object.getOwnPropertyDescriptor(object, key);
    if (!property) return "null";
    if (!Object.prototype.hasOwnProperty.call(property, "value")) return quote("[Accessor]");
    return formatValue(property.value, depth);
  }

  function formatValue(value: unknown, depth: number): string {
    if (typeof value === "string") return quote(value);
    if (typeof value === "bigint") {
      return quote(value >= BIGINT_LIMIT || value <= -BIGINT_LIMIT ? "[BigInt too large]" : `${value}n`);
    }
    if (typeof value === "function") {
      const name = Object.getOwnPropertyDescriptor(value, "name")?.value;
      return quote(`[Function ${typeof name === "string" && name ? name : "anonymous"}]`);
    }
    if (typeof value === "undefined" || typeof value === "symbol") return quote(String(value));
    if (typeof value !== "object" || value === null) return JSON.stringify(value);
    if (value instanceof Date) {
      return Number.isFinite(Date.prototype.getTime.call(value))
        ? quote(Date.prototype.toISOString.call(value))
        : "null";
    }
    if (ancestors.has(value)) return quote("[Circular]");
    if (depth >= MAX_PROP_DEPTH) return quote("[Max depth]");

    ancestors.add(value);
    const entries: string[] = [];
    if (Array.isArray(value)) {
      const length = Object.getOwnPropertyDescriptor(value, "length")?.value as number;
      for (let index = 0; index < length; index += 1) {
        if (remainingEntries === 0) {
          entries.push(quote("[Truncated]"));
          break;
        }
        remainingEntries -= 1;
        entries.push(formatProperty(value, String(index), depth + 1));
      }
      ancestors.delete(value);
      return `[${entries.join(",")}]`;
    }
    for (const key in value) {
      if (!Object.prototype.hasOwnProperty.call(value, key)) continue;
      if (remainingEntries === 0) {
        entries.push(`${quote("…")}:${quote("[Truncated]")}`);
        break;
      }
      remainingEntries -= 1;
      entries.push(`${quote(key)}:${formatProperty(value, key, depth + 1)}`);
    }
    ancestors.delete(value);
    return `{${entries.join(",")}}`;
  }

  try {
    const formatted = formatValue(props, 0);
    return formatted.length > MAX_PROP_OUTPUT ? `${formatted.slice(0, MAX_PROP_OUTPUT - 1)}…` : formatted;
  } catch {
    return "[Props unavailable]";
  }
}

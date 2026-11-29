import React from "react";

export interface ComponentNode {
  id: string;
  label: string;
  props: Record<string, unknown>;
  children: ComponentNode[];
}

const MAX_TREE_DEPTH = 100;
const MAX_PROP_DEPTH = 5;
const MAX_PROP_ENTRIES = 50;
const MAX_PROP_STRING = 160;
const MAX_PROP_OUTPUT = 4096;
const BIGINT_LIMIT = 10n ** BigInt(MAX_PROP_STRING);

function displayName(type: React.ReactElement["type"] | symbol): string {
  if (typeof type === "string") return type;
  if (type === React.Fragment) return "Fragment";
  if (typeof type === "function") return (type as { displayName?: string }).displayName || type.name || "Anonymous";
  return (type as { displayName?: string }).displayName || "Component";
}

/** Inspect declared JSX without executing components, hooks or React internals. */
export function createComponentTree(
  component: React.ComponentType<any> | React.ReactElement,
  maxDepth = Infinity
): ComponentNode {
  const limit = maxDepth === Infinity
    ? MAX_TREE_DEPTH
    : Math.min(MAX_TREE_DEPTH, Number.isFinite(maxDepth) ? Math.max(0, Math.floor(maxDepth)) : 0);
  const root = React.isValidElement(component) ? component : React.createElement(component);
  function visit(element: React.ReactElement, depth: number, id: string): ComponentNode {
    const props = element.props as Record<string, unknown> & { children?: React.ReactNode };
    const children: ComponentNode[] = [];
    if (depth < limit) {
      React.Children.toArray(props.children).forEach((child, index) => {
        if (React.isValidElement(child)) {
          const key = String(child.key ?? index);
          children.push(visit(child, depth + 1, `${id}/${key.length}:${key}`));
        }
      });
    }
    const { children: _children, ...ownProps } = props;
    return { id, label: displayName(element.type), props: ownProps, children };
  }
  return visit(root, 0, "root");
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
    if (!Object.hasOwn(property, "value")) return quote("[Accessor]");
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
      if (!Object.hasOwn(value, key)) continue;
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

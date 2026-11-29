# react-tree-visualizer

An experimental React and Vite demo for visualizing component-tree metadata. The repository contains a standalone app.

## Run the demo

Use Node.js 24 and npm.

```sh
git clone https://github.com/NikoKaranatsios/react-tree-visualizer.git
cd react-tree-visualizer
npm ci
npm run dev
```

Open the local URL printed by Vite. To self-host the demo, run `npm run build`
and serve the generated `dist/` directory with a static web server.

## Inspect declared JSX

The demo in [src/App.tsx](src/App.tsx) shows how to use [TreeVisualizer](src/TreeVisualizer.tsx).
Pass an element to inspect its declared children through HTML wrappers and
fragments. A component type is also accepted and shows its name, default props
and any children declared in its default props. `memo` and `forwardRef` wrappers
use the generic `Component` label unless the wrapper has a `displayName`.

```tsx
<TreeVisualizer
  component={<Parent><section><Child /></section></Parent>}
  maxDepth={2}
  showProps={false}
  highlightColor="#FF5722"
/>
```

The visualizer only reads declared JSX. Use React DevTools for a mounted
component tree, including children produced by component rendering.

- The root is depth zero. `maxDepth` defaults to `Infinity`, with a traversal
  cap of 100 levels below the root. Fractional values round down. Negative
  values, `NaN`, and `-Infinity` show only the root. Child arrays do not count
  as levels. The walk is capped at 100,000 child traversal steps.
- The visualizer shows each non-array iterable child, including one-shot
  iterables such as generators, as a single `Iterable children (not inspected)`
  leaf without consuming it.
- Props are shown by default, with bounded previews for large or nested values.
  Use `showProps={false}` to hide sensitive values from the display.
- Tab to a node and press Enter or Space to select it. The selected label uses
  `highlightColor`, which defaults to `#FF5722`.

## Contribute

See the [contributing guide](CONTRIBUTING.md), [code of conduct](CODE_OF_CONDUCT.md),
and [security policy](SECURITY.md).

## License

[MIT](LICENSE)

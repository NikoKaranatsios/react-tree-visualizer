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

Open the local URL printed by Vite. To build the app for production, run `npm run build`.

The demo in [src/App.tsx](src/App.tsx) renders [TreeVisualizer](src/TreeVisualizer.tsx) and shows how to pass `component`, `maxDepth`, `showProps`, and `highlightColor`.

## License

[MIT](LICENSE)

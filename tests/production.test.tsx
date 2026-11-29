import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { compileFunction } from 'node:vm';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { build } from 'vite';

test('the minified production demo renders both component labels', async () => {
  const bundle = await build({
    logLevel: 'silent',
    mode: 'production',
    build: {
      ssr: 'src/App.tsx',
      minify: 'esbuild',
      write: false,
      rollupOptions: { output: { format: 'cjs' } },
    },
  });
  assert.ok('output' in bundle);
  const entry = bundle.output.find((chunk) => chunk.type === 'chunk' && chunk.isEntry);
  assert.ok(entry?.type === 'chunk');

  const builtModule: { exports: unknown } = { exports: {} };
  const loadEntry = compileFunction(entry.code, ['require', 'module', 'exports']);
  loadEntry(createRequire(import.meta.url), builtModule, builtModule.exports);
  const App = builtModule.exports as React.ComponentType;
  const html = renderToStaticMarkup(<App />);
  assert.match(html, /<button\b[^>]*>MyComponent\(\{\}\)<\/button>/);
  assert.match(html, /<button\b[^>]*>MyChildComponent\(/);
});

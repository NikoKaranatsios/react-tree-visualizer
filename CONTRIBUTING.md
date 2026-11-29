# Contributing

Use Node.js 24 and npm. From the project root, run the same checks as CI.

```sh
npm ci --ignore-scripts --no-audit
npm run typecheck
npm run lint
npm test
npm run build
npm audit --audit-level=high
```

For public bugs or feature requests, use the issue forms. Include a minimal JSX
example, the expected behavior, and the actual behavior when relevant. For
behavior changes, include a regression test in `tests/` and update
the README if the documented behavior changes.

Follow the [code of conduct and its private reporting instructions](CODE_OF_CONDUCT.md).
Report software vulnerabilities privately using the [security policy](SECURITY.md).

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    { name: 'no-circular', severity: 'error', from: {}, to: { circular: true } },
    {
      name: 'features-through-their-index',
      comment: 'A feature may only use what another feature exports from its index.',
      severity: 'error',
      from: { path: '^src/features/([^/]+)/' },
      to: {
        path: '^src/features/([^/]+)/',
        pathNot: ['^src/features/$1/', '^src/features/[^/]+/index\\.ts$'],
      },
    },
    {
      name: 'app-uses-feature-indexes',
      severity: 'error',
      from: { path: '^src/app/' },
      to: { path: '^src/features/', pathNot: '^src/features/[^/]+/index\\.ts$' },
    },
    {
      name: 'shared-code-knows-no-features',
      severity: 'error',
      from: { path: '^src/(api|lib|components)/' },
      to: { path: '^src/(features|app)/' },
    },
    {
      name: 'gallery-shows-shared-parts-only',
      severity: 'error',
      from: { path: '^src/gallery/' },
      to: { path: '^src/(features|app|api)/' },
    },
    {
      name: 'gallery-stays-out-of-the-product',
      severity: 'error',
      from: { path: '^src/', pathNot: '^src/gallery/' },
      to: { path: '^src/gallery/' },
    },
    {
      name: 'server-through-endpoints',
      comment: 'Every request is a function in src/api/endpoints.ts.',
      severity: 'error',
      from: { path: '^src/(features|components|lib)/' },
      to: { path: '^src/api/client\\.ts$' },
    },
    {
      name: 'flow-model-is-framework-free',
      severity: 'error',
      from: {
        path: '^src/features/(flow-graph/(model|expressions)|editor/sync)/',
        pathNot: '\\.test\\.ts$',
      },
      to: { path: 'node_modules/(react|react-dom|@xyflow)/|^src/components/' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsConfig: { fileName: 'tsconfig.app.json' },
    tsPreCompilationDeps: true,
  },
};

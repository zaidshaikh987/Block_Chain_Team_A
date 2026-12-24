import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.spec.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov', 'json-summary'],
      include: ['src/modules/**/*.ts', 'src/common/**/*.ts', 'src/config/**/*.ts'],
      exclude: ['src/**/*.spec.ts', 'src/**/*.module.ts', 'src/**/dto/*.ts', 'src/main.ts', 'src/openapi.ts'],
      thresholds: {
        lines: 85,
        'src/modules/custody/custody-policy.ts': { lines: 100 },
        'src/modules/custody/custody.service.ts': { lines: 100 },
        'src/modules/ledger/ledger.service.ts': { lines: 100 },
        'src/modules/ledger/hash-chain.ts': { lines: 100 },
        'src/modules/ledger/merkle.ts': { lines: 100 },
      },
    },
  },
  plugins: [
    swc.vite({
      module: { type: 'es6' },
      jsc: {
        target: 'es2022',
        parser: { syntax: 'typescript', decorators: true },
        transform: { legacyDecorator: true, decoratorMetadata: true },
      },
    }),
  ],
});

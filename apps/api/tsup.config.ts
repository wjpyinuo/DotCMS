import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  target: 'es2022',
  clean: true,
  dts: false,
  sourcemap: true,
  splitting: true,
  minify: false,
  external: ['@aws-sdk/client-secrets-manager'],
})

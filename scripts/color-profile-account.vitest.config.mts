import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const webRequire = createRequire(new URL('../apps/web/package.json', import.meta.url));

export default defineConfig({
  root: fileURLToPath(new URL('../', import.meta.url)),
  resolve: {
    // The mobile workspace may use a different React version. Render the
    // real web component with its own matching React and React DOM pair.
    alias: {
      react: dirname(webRequire.resolve('react/package.json')),
      'react-dom': dirname(webRequire.resolve('react-dom/package.json')),
    },
    dedupe: ['react', 'react-dom'],
  },
  test: {
    include: ['scripts/color-profile-account.check.tsx'],
    environment: 'node',
  },
});

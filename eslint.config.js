import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['dist/', 'dist-*/', 'portals/', 'data/', '.wrangler/'] },
  js.configs.recommended,
  { files: ['client/**/*.js'], languageOptions: { globals: globals.browser } },
  { files: ['shared/**/*.js'], languageOptions: { globals: { crypto: 'readonly', TextEncoder: 'readonly' } } },
  { files: ['server/**/*.js', 'tools/**/*.js', 'test/**/*.js'], languageOptions: { globals: globals.node } },
  { files: ['server/cloudflare.js'], languageOptions: { globals: { WebSocketPair: 'readonly' } } },
];

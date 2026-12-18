// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'coverage/*', 'android/*', 'ios/*', '.expo/*'],
  },
  {
    files: ['scripts/**/*.mjs'],
    rules: {
      'no-console': 'off',
    },
  },
  {
    // React Native's timers stop in the background; @/platform/timers keep going (spec 007 TN9).
    files: ['src/engine/**/*.ts', 'src/audio/**/*.ts', 'src/session/**/*.ts'],
    ignores: ['src/**/*.test.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        ...['setTimeout', 'setInterval', 'requestAnimationFrame'].map((name) => ({
          name,
          message: "Use timers from '@/platform/timers': this one stops with the screen off.",
        })),
      ],
    },
  },
  {
    // OEM system fonts clip text measured with Roboto; @/components/Text sets the family.
    files: ['src/**/*.tsx'],
    ignores: ['src/components/Text.tsx', 'src/**/*.test.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'react-native',
              importNames: ['Text', 'TextInput'],
              message: "Import Text and TextInput from '@/components/Text' (OnePlus font clipping).",
            },
          ],
        },
      ],
    },
  },
]);

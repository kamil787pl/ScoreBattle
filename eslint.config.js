// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*'],
  },
  {
    // Apostrof w tekście to minuty gry (30'), nie błąd HTML.
    rules: { 'react/no-unescaped-entities': 'off' },
  },
  {
    // Animacje: useRef(new Animated.Value()).current to wzorzec z dokumentacji React Native.
    files: ['src/components/fx.tsx', 'src/components/RuleAnims.tsx'],
    rules: { 'react-hooks/refs': 'off' },
  },
]);

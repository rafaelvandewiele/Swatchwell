// Reuse the monorepo's installed ESLint and TypeScript tooling.
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
export default [{
  files:['src/**/*.{ts,tsx}'],
  languageOptions:{parser:tseslint.parser,parserOptions:{ecmaVersion:'latest',sourceType:'module',ecmaFeatures:{jsx:true}}},
  plugins:{'@typescript-eslint':tseslint.plugin,'react-hooks':reactHooks},
  rules:{
    'no-debugger':'error',
    'no-constant-binary-expression':'error',
    'react-hooks/rules-of-hooks':'error',
    'react-hooks/exhaustive-deps':'warn',
    '@typescript-eslint/no-unused-vars':['warn',{argsIgnorePattern:'^_',varsIgnorePattern:'^_'}],
    '@typescript-eslint/no-explicit-any':'warn',
  }
}];

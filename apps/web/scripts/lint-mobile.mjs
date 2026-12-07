// Resolve lint dependencies from the web workspace where they are declared.
import { ESLint } from 'eslint';
import { fileURLToPath } from 'node:url';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
const config = [{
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

const cwd=fileURLToPath(new URL('../../mobile/',import.meta.url));
const eslint=new ESLint({cwd,overrideConfigFile:true,overrideConfig:config});
const results=await eslint.lintFiles(['src']);
const formatter=await eslint.loadFormatter('stylish');
process.stdout.write(formatter.format(results));
const errors=results.reduce((count,result)=>count+result.errorCount,0);
const warnings=results.reduce((count,result)=>count+result.warningCount,0);
console.log(`Native lint: ${results.length} files, ${errors} errors, ${warnings} warnings`);
if(errors)process.exitCode=1;

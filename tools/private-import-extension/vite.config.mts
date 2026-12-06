import {defineConfig} from 'vite'
import {fileURLToPath} from 'node:url'
export default defineConfig({
  root:fileURLToPath(new URL('.',import.meta.url)),
  base:'./',
  build:{target:'es2022',minify:false,outDir:'dist',emptyOutDir:true,rolldownOptions:{input:fileURLToPath(new URL('./popup.html',import.meta.url))}}
})

import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// Explicit, separate loopback QA bundle; never part of the default Pages dist.
export default defineConfig(({mode})=>{
  const proviewQA=mode==='proview-qa';
  return {
    plugins: [svelte()],
    build: {
      outDir: proviewQA?'dist-proview-qa':'dist',
      sourcemap: true,
      ...(proviewQA?{rollupOptions:{input:{
        main:resolve(process.cwd(),'index.html'),
        proview:resolve(process.cwd(),'tests/fixtures/proview.html'),
        proviewStudio:resolve(process.cwd(),'tests/fixtures/proview-studio.html'),
      }}}:{}),
    },
    server: {
      port: 5173,
      proxy: {'/api': 'http://127.0.0.1:8787'},
    },
    preview: {host:'127.0.0.1',port:5173,strictPort:true},
  };
});

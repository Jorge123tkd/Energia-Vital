import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig,loadEnv } from 'vite';
import { resolve } from 'node:path';

// Explicit, separate loopback QA bundle; never part of the default Pages dist.
export default defineConfig(({mode})=>{
  const proviewQA=mode==='proview-qa';
  const env={...loadEnv(mode,process.cwd(),'VITE_'),...process.env};
  const proviewRelease=!proviewQA&&env.VITE_PROVIEW_PRODUCTION_ENABLED==='true';
  if(proviewRelease&&(env.VITE_STUDIO_V2_PRODUCTION_ENABLED!=='true'||env.VITE_STUDIO_UI_ENABLED!=='true'||env.VITE_QA_MODE==='true'))throw Error('ProView requiere una compilación Studio V2 productiva, sin modo QA');
  return {
    plugins: [svelte()],
    build: {
      outDir: proviewQA?'dist-proview-qa':'dist',
      sourcemap: true,
      ...(proviewQA||proviewRelease?{rollupOptions:{input:{
        main:resolve(process.cwd(),'index.html'),
        proview:resolve(process.cwd(),'proview/index.html'),
        ...(proviewQA?{proviewStudio:resolve(process.cwd(),'tests/fixtures/proview-studio.html')}:{}),
      }}}:{}),
    },
    server: {
      port: 5173,
      proxy: {'/api': 'http://127.0.0.1:8787'},
    },
    preview: {host:'127.0.0.1',port:5173,strictPort:true},
  };
});

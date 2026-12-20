import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig,loadEnv } from 'vite';
import { dirname, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

// Ship the pinned browser build locally. The editor also runs as a single offline HTML.
function vidcutMediaEngine(): Plugin {
  const requireFromWeb = createRequire(resolve(process.cwd(), 'package.json'));
  const folder = dirname(requireFromWeb.resolve('mediabunny'));
  const fileName = 'evpro/vidcut/engine.js';
  const source = '/*! Mediabunny 1.65.2 · MPL-2.0 · https://github.com/Vanilagy/mediabunny/tree/v1.65.2\n'
    + readFileSync(resolve(folder, '../../LICENSE'), 'utf8').replaceAll('*/', '* /')
    + '\n*/\n' + readFileSync(resolve(folder, 'mediabunny.min.cjs'), 'utf8');
  return {
    name: 'vidcut-local-media',
    configureServer(server) {
      server.middlewares.use('/'+fileName, (_req,res) => {
        res.setHeader('Content-Type','text/javascript; charset=utf-8');
        res.end(source);
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName, source });
    }
  };
}

// Explicit, separate loopback QA bundle; never part of the default Pages dist.
export default defineConfig(({mode})=>{
  const proviewQA=mode==='proview-qa';
  const env={...loadEnv(mode,process.cwd(),'VITE_'),...process.env};
  const proviewRelease=!proviewQA&&env.VITE_PROVIEW_PRODUCTION_ENABLED==='true';
  if(proviewRelease&&(env.VITE_STUDIO_V2_PRODUCTION_ENABLED!=='true'||env.VITE_STUDIO_UI_ENABLED!=='true'||env.VITE_QA_MODE==='true'))throw Error('ProView requiere una compilación Studio V2 productiva, sin modo QA');
  return {
    plugins: [svelte(), vidcutMediaEngine()],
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

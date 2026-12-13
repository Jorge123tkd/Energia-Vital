import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
test('Studio V1 and V2 requests stay on Pages; other APIs use configured origin',()=>{
 const source=readFileSync(new URL('../src/lib/api.ts',import.meta.url),'utf8');
 const match=source.match(/const target = ([^\n;]+);/);
 assert.ok(match);
 const route=path=>vm.runInNewContext(match[1],{path,API_BASE:'https://api.example.invalid'});
 for(const p of ['/api/studio/v1/engineering/assets/'+'a'.repeat(64),'/api/studio/v2/engineering/dossiers/c1/projects/p1?generation=g1'])assert.equal(route(p),p);
 assert.equal(route('/api/public/products'),'https://api.example.invalid/api/public/products');
});

import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
const app=fs.readFileSync('dist/app.js','utf8'),data=fs.readFileSync('dist/data.mjs','utf8'),pin=fs.readFileSync('dist/owner-auth.mjs','utf8'),sql=fs.readFileSync('supabase/migrations/20261225000000_anime_vault.sql','utf8');
test('real auth is required on both routes and a PIN never authorizes an unknown identity',()=>{
 assert.match(app,/requestOwner\('inline'\)/);assert.match(app,/requestOwner\('admin'\)/);
 assert.match(app,/if\(!\(await authApi.ownerIdentity\(\)\)\)/);
 assert.match(app,/await authApi.ownerVerified\(\)/);
 assert.match(app,/await authApi.verifyFactor\(id,f.code\)/);
 assert.doesNotMatch(app,/Owner preview enabled|Enter private owner preview|av-collection-v2/);
 assert.match(pin,/iterations:310000/);assert.match(pin,/attempts>=5/);
});
test('RLS guards every write by owner identity and aal2, guests only have SELECT',()=>{
 assert.match(sql,/alter table public.anime_entries enable row level security/);
 assert.match(sql,/grant select on public.anime_entries to anon,authenticated/);
 assert.match(sql,/grant insert,update,delete on public.anime_entries to authenticated/);
 assert.equal((sql.match(/auth\.jwt\(\)->>'aal'\) = 'aal2'/g)||[]).length,4);
 assert.match(sql,/user_id = \(select auth.uid\(\)\)/);
 assert.match(sql,/security invoker set search_path = ''/);
 assert.doesNotMatch(sql,/security definer/i);
});
test('writes use remote CRUD and optimistic revision checks, public app never persists entries locally',()=>{
 assert.match(data,/eq\('revision',old\.__revision\)/);
 assert.match(data,/\.insert\(rows\)/);assert.match(data,/\.delete\(\)/);
 assert.match(app,/await authApi.saveEntry/);assert.match(app,/await authApi.insertEntries/);
 assert.match(app,/await authApi.deleteEntry/);
 assert.doesNotMatch(app,/localStorage.setItem\([^,]+,JSON.stringify\(items\)/);
});

test('production build refreshes the pinned PDF parser and applies HTTPS hardening',()=>{
 const builder=fs.readFileSync('scripts/build.mjs','utf8'), pkg=JSON.parse(fs.readFileSync('package.json','utf8'));
 assert.match(pkg.dependencies['pdfjs-dist'],/^\d+\.\d+\.\d+$/);
 assert.match(builder,/node_modules\/pdfjs-dist\/legacy\/build/);
 assert.match(builder,/Strict-Transport-Security: max-age=31536000/);
 assert.match(app,/isEvalSupported:false,enableScripting:false/);
 assert.match(app,/pdf.numPages>500/);
 assert.match(app,/finally\{await task.destroy\(\)\}/);
 assert.match(app,/safeCardColor\(a.color\)/);
});

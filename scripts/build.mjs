import fs from 'node:fs';
import { build } from 'esbuild';
function readEnv(){
 const out={...process.env};
 if(fs.existsSync('.env'))for(const line of fs.readFileSync('.env','utf8').split(/\r?\n/)){
  const m=line.match(/^([A-Z_]+)=(.*)$/);if(m&&!out[m[1]])out[m[1]]=m[2].trim().replace(/^["']|["']$/g,'');
 }
 return out;
}
const env=readEnv(),url=env.SUPABASE_URL,key=env.SUPABASE_PUBLISHABLE_KEY;
if(!url||!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)||!key||!key.startsWith('sb_publishable_'))throw Error('Configure SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY (.env or Cloudflare environment). Never supply a secret key.');
fs.writeFileSync('dist/config.mjs','export const config='+JSON.stringify({url,key})+';\n');
await build({stdin:{contents:"export {createClient} from '@supabase/supabase-js';",resolveDir:process.cwd(),sourcefile:'supabase-client.js'},bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true,outfile:'dist/vendor/supabase.mjs',legalComments:'eof'});
// Keep the vendored parser synchronized with the exact audited npm version.
for(const file of ['pdf.min.mjs','pdf.worker.min.mjs']){
 fs.copyFileSync('node_modules/pdfjs-dist/legacy/build/'+file,'dist/vendor/'+file);
}
fs.copyFileSync('node_modules/pdfjs-dist/LICENSE','dist/vendor/LICENSE.pdfjs');
// Optional build-only proof for CI/hosting environments that do not have the
// local generated verification file. It must never appear in source history.
if(env.INDEXNOW_KEY){
 if(!/^[0-9a-f]{32}$/.test(env.INDEXNOW_KEY))throw Error('INDEXNOW_KEY must be 32 lowercase hexadecimal characters.');
 fs.writeFileSync('dist/'+env.INDEXNOW_KEY+'.txt',env.INDEXNOW_KEY);
}
console.log('Production frontend built.');
import {createHash} from 'node:crypto';
const html=fs.readFileSync('dist/index.html','utf8');
const hashes=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].filter(m=>m[1].trim()).map(m=>"'sha256-"+createHash('sha256').update(m[1],'utf8').digest('base64')+"'");
const policy=["default-src 'self'","base-uri 'none'","object-src 'none'","frame-ancestors 'none'","form-action 'self'","script-src 'self' https://www.googletagmanager.com "+hashes.join(' '),"style-src 'self' 'unsafe-inline'","img-src 'self' https: data: blob:","font-src 'self' data:","connect-src 'self' "+url+" https://api.jikan.moe https://www.google-analytics.com https://region1.google-analytics.com https://analytics.google.com","worker-src 'self' blob:","frame-src 'none'","media-src 'none'"].join('; ');
fs.writeFileSync('dist/_headers',`/*\n  Content-Security-Policy: ${policy}\n  Strict-Transport-Security: max-age=31536000
  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n  Referrer-Policy: no-referrer\n  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()\n  Cache-Control: no-cache\n/404\n  X-Robots-Tag: noindex, nofollow\n/404.html\n  X-Robots-Tag: noindex, nofollow\n/admin*\n  X-Robots-Tag: noindex, nofollow\n/api/*\n  X-Robots-Tag: noindex, nofollow\n/private/*\n  X-Robots-Tag: noindex, nofollow\n`);

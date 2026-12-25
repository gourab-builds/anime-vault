import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=name=>fs.readFileSync(name,'utf8');
const home='https://anime-vault-ina.pages.dev/';
test('public page identifies its canonical URL and offers descriptive link previews',()=>{
 const html=read('dist/index.html');
 assert.match(html,/<title>Anime Vault \| Anime Watchlist, Galleries &amp; Release Tracker<\/title>/);
 assert.ok(html.includes('<link rel="canonical" href="'+home+'">'));
 assert.ok(html.includes('<meta property="og:url" content="'+home+'">'));
 assert.ok(html.includes('<meta property="og:image" content="'+home+'hero.webp">'));
 assert.ok(html.includes('<meta name="twitter:card" content="summary_large_image">'));
 assert.match(html,/<meta name="description" content="[^"]{60,180}">/);
 assert.match(html,/<noscript><p>Anime Vault is Gourab’s personal anime watchlist/);
});
test('crawler files describe exactly one public indexable page, never the administration route',()=>{
 const robots=read('dist/robots.txt'),sitemap=read('dist/sitemap.xml'),llms=read('dist/llms.txt');
 assert.ok(robots.includes('Sitemap: '+home+'sitemap.xml'));
 assert.match(robots,/Disallow: \/api\//);
 assert.match(robots,/Disallow: \/private\//);
 assert.deepEqual([...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]),[home]);
 assert.match(sitemap,/<urlset xmlns="http:\/\/www.sitemaps.org\/schemas\/sitemap\/0.9">/);
 assert.ok(llms.startsWith('# Anime Vault'));
 assert.ok(llms.includes(home));
 assert.match(llms,/Only the verified owner can manage records/);
});
test('unknown paths have a noindex 404 page without interfering with existing hash routes',()=>{
 const notFound=read('dist/404.html'),app=read('dist/app.js'),gallery=read('dist/gallery.mjs');
 assert.ok(notFound.includes('<meta name="robots" content="noindex, nofollow">'));
 assert.ok(notFound.includes('<a href="/">'));
 assert.ok(app.includes("location.hash==='#admin'"));
 assert.ok(gallery.includes("'#infinite-gallery'"));
 const builder=read('scripts/build.mjs');
 assert.ok(builder.includes('/admin*\\n  X-Robots-Tag: noindex, nofollow'));
});

test('structured website metadata matches public homepage, publisher attribution and actual release date',()=>{
 const html=read('dist/index.html'),sitemap=read('dist/sitemap.xml');
 const data=JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
 assert.equal(data['@context'],'https://schema.org');
 assert.equal(data['@type'],'WebSite');
 assert.equal(data.name,'Anime Vault');
 assert.equal(data.url,home);
 assert.equal(data.publisher['@type'],'Person');
 assert.equal(data.publisher.name,'Gourab Dandapat');
 assert.deepEqual(data.publisher.sameAs,['https://github.com/gourab-builds']);
 assert.match(data.description,/public read-only collection/);
 assert.match(html,/<h1 aria-label="My anime universe\."/);
 assert.match(html,/<footer>[^<]*[\s\S]*?Personal anime watchlist by <a href="https:\/\/github.com\/gourab-builds"[^>]*>Gourab Dandapat<\/a>/);
 assert.match(sitemap,/<lastmod>2026-12-25<\/lastmod>/);
});

test('IndexNow proof is generated only from optional build configuration and ignored narrowly',()=>{
 const builder=read('scripts/build.mjs'),ignore=read('.gitignore');
 assert.ok(builder.includes("if(env.INDEXNOW_KEY)"));
 assert.ok(builder.includes("!/^"+"[0-9a-f]{32}$/" + ".test(env.INDEXNOW_KEY)"));
 assert.ok(builder.includes("fs.writeFileSync('dist/'+env.INDEXNOW_KEY+'.txt',env.INDEXNOW_KEY)"));
 assert.ok(ignore.split(/\r?\n/).includes('/dist/'+'[0-9a-f]'.repeat(32)+'.txt'));
});

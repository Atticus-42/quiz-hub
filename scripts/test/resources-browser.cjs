const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
(async()=>{
const root=process.cwd(),errors=[];fs.mkdirSync('tmp',{recursive:true});
const server=http.createServer((req,res)=>{let name=decodeURIComponent(req.url.split('?')[0]);if(name.endsWith('/'))name+='index.html';const file=path.join(root,name);if(!file.startsWith(root)||!fs.existsSync(file)){res.writeHead(404);return res.end();}res.setHeader('Content-Type',({'.html':'text/html','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.pdf':'application/pdf'})[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
try{const page=await browser.newPage();page.on('pageerror',e=>errors.push(e.message));
await page.route('https://api.github.com/**',r=>r.abort());
for(const width of [320,375,768,1440]){await page.setViewportSize({width,height:900});for(const route of ['how-to/','los-radios/']){await page.goto(base+'/'+route);await page.waitForTimeout(150);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),route+' overflow '+width);if(width===1440||width===375)await page.screenshot({path:'tmp/'+route.replace('/','')+'-'+width+'.png',fullPage:true});}}
await page.goto(base+'/los-radios/');await page.waitForFunction(()=>document.querySelector('#release-status').textContent.includes('Update check unavailable'));assert((await page.locator('#apk-download').getAttribute('href')).includes('2.0.0-preview.61'));
assert.equal(await page.locator('#apk-sha').textContent(),'c62b55b6b96250c0d0b0f59296734213c31bcec3d7cbedd28131b73ece3ca2f1');
for(const region of ['Luzon · 370 MB','Visayas · 145 MB','Mindanao · 201 MB'])assert((await page.locator('main').innerText()).includes(region));
await page.unroute('https://api.github.com/**');await page.route('https://api.github.com/**',r=>r.fulfill({json:[{draft:false,prerelease:true,tag_name:'los-radios-v2.0.0-preview.62',published_at:'2027-01-03T00:00:00Z',html_url:'https://github.com/Atticus-42/los-radios-packs/releases/tag/los-radios-v2.0.0-preview.62',assets:[{name:'Los-Radios.apk',state:'uploaded',size:12000000,browser_download_url:'https://github.com/Atticus-42/los-radios-packs/releases/download/los-radios-v2.0.0-preview.62/Los-Radios.apk',digest:'sha256:'+'a'.repeat(64)}]}]}));await page.reload();await page.waitForFunction(()=>document.querySelector('#release-version').textContent==='2.0.0-preview.62');assert.equal(await page.locator('#apk-sha').textContent(),'a'.repeat(64));assert((await page.locator('#apk-download').getAttribute('href')).includes('2.0.0-preview.62'));
assert.equal(await page.locator('.identity-ribbon').count(),1);assert.deepEqual(errors,[]);console.log('PASS resources: 8 responsive layouts, release fallback and newer-release checksum/download.');
}finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

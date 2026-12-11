import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import lighthouse from 'lighthouse';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const stage=process.argv[2] || 'homepage-motion';
const base = process.env.SITE_URL || 'http://127.0.0.1:8000/';
const out=new URL(`../../docs/qa/${stage}/`,import.meta.url);
await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({...(process.env.QA_BROWSER==='chromium'?{}:{channel:'chrome'}),headless:true,args:['--remote-debugging-port=9224']});
const context=await browser.newContext({viewport:{width:1440,height:1000}});
const page=await context.newPage();
const results={capturedAt:new Date().toISOString(),checks:[],accessibility:[],lighthouse:[],errors:[]};
const check=(name,passed)=>{results.checks.push({name,passed});assert.ok(passed,name);};
page.on('pageerror',e=>results.errors.push(e.message));
try {
 await page.goto(base,{waitUntil:'networkidle'});
 const archiveSummary = page.locator('[data-workshop-archive] > summary');
 const archiveRoom = page.locator('[data-workshop]');
 const roomWorld = archiveRoom.locator('[data-room-world]');
 await archiveSummary.click();
 check('Six controls overlay the earlier workbench',await page.locator('.room-hotspot:visible').count()===6);
 check('Camera transitions animate at the default motion setting',await roomWorld.evaluate(n=>getComputedStyle(n).transitionDuration!=='0s'));
 await archiveRoom.getByRole('button',{name:'Pause motion',exact:true}).focus();
 await page.keyboard.press('Enter');
 check('Pause removes camera transitions',await roomWorld.evaluate(n=>getComputedStyle(n).transitionDuration==='0s'));
 await page.keyboard.press('Enter');
 check('Keyboard restores camera transitions',await roomWorld.evaluate(n=>getComputedStyle(n).transitionDuration!=='0s'));
 await archiveSummary.click();
 for(const [width,height] of [[1440,1000],[1024,768],[768,1024],[390,844],[320,568]]) {
  await page.setViewportSize({width,height});await page.evaluate(()=>scrollTo(0,0));
  check(`No overflow at ${width}`,await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.screenshot({path:new URL(`home-${width}.png`,out).pathname.replace(/^\/(\w:)/,'$1')});
 }
 await page.setViewportSize({width:1440,height:1000});
 await page.locator('#featured-work').scrollIntoViewIfNeeded();
 await page.waitForTimeout(800);
 await page.locator('#featured-work').screenshot({path:new URL('featured-work-1440.png',out).pathname.replace(/^\/(\w:)/,'$1'),style:'.site-header-wrap,.skip-link { visibility: hidden !important; }'});
 await page.locator('#fieldbook').scrollIntoViewIfNeeded();
 await page.screenshot({path:new URL('section-boundaries-1440.png',out).pathname.replace(/^\/(\w:)/,'$1')});
 for(const theme of ['signal','midnight','quiet']) {
  await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
  const scan=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();
  results.accessibility.push({theme,violations:scan.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))});
  check(`No axe violations in ${theme}`,scan.violations.length===0);
 }
 await page.emulateMedia({reducedMotion:'reduce'});
 check('Reduced motion uses the cover still',await page.locator('[data-kinetic-orb] img').isVisible());
 await archiveSummary.click();
 check('Reduced motion removes camera transitions',await roomWorld.evaluate(n=>getComputedStyle(n).transitionDuration==='0s'));
 check('Reduced motion retains all six workbench controls',await page.locator('.room-hotspot:visible').count()===6);
 check('No console errors',results.errors.length===0);
 await page.close();
 for(const mode of ['mobile','desktop']) {
  const settings={onlyCategories:['performance','accessibility','seo'],formFactor:mode,
   screenEmulation:mode==='desktop'?{mobile:false,width:1350,height:940,deviceScaleFactor:1,disabled:false}:{mobile:true,width:412,height:823,deviceScaleFactor:1.75,disabled:false},
   throttling:mode==='desktop'?{rttMs:40,throughputKbps:10240,cpuSlowdownMultiplier:1,requestLatencyMs:0,downloadThroughputKbps:0,uploadThroughputKbps:0}:{rttMs:150,throughputKbps:1638.4,cpuSlowdownMultiplier:4,requestLatencyMs:0,downloadThroughputKbps:0,uploadThroughputKbps:0}};
  const {lhr}=await lighthouse(base,{port:9224,logLevel:'error'},{extends:'lighthouse:default',settings});
  const row={mode,scores:Object.fromEntries(Object.entries(lhr.categories).map(([k,v])=>[k,Math.round(v.score*100)])),lcp:lhr.audits['largest-contentful-paint'].numericValue,cls:lhr.audits['cumulative-layout-shift'].numericValue};
  results.lighthouse.push(row);console.log(row);
 }
} finally {
 await fs.writeFile(new URL('results.json',out),JSON.stringify(results,null,2)+'\n');
 console.log(JSON.stringify({checks:results.checks.length,failed:results.checks.filter(c=>!c.passed),errors:results.errors}));
 await browser.close();
}

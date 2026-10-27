import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
test('workbench, collection and confirmed manual identification',async({page})=>{
 await page.goto('/');
 await expect(page).toHaveTitle(/DeckFoundry/);
 await expect(page.getByRole('progressbar',{name:'Deck completion'})).toHaveAttribute('aria-valuenow','70');
 const nav=page.getByRole('navigation',{name:'Main navigation'});
 await nav.getByRole('button',{name:/My collection/}).click();
 const dreepy=page.getByLabel('Dreepy quantity',{exact:true}).first();const prior=Number(await dreepy.inputValue());
 await page.getByRole('button',{name:'Add one Dreepy',exact:true}).first().click();
 await expect(dreepy).toHaveValue(String(prior+1));const dragapult=page.getByLabel('Dragapult ex quantity',{exact:true}).first();const ownedBefore=Number(await dragapult.inputValue());
 await page.getByRole('button',{name:/Scan or identify a card/}).click();
 await page.getByLabel('Search by name, set code, or collector number').fill('TWM 130');
 await expect(page.getByRole('dialog')).toBeVisible();
 await page.locator('.sc-candidate').first().click();
 await page.getByRole('button',{name:'Confirm Dragapult ex',exact:true}).click();
 await expect(page.getByRole('dialog')).toHaveCount(0);
 await expect(dragapult).toHaveValue(String(ownedBefore+1));
 const scan=await new AxeBuilder({page}).analyze();
 expect(scan.violations.filter(v=>v.impact==='critical'||v.impact==='serious')).toEqual([]);
 await page.screenshot({path:test.info().outputPath('collection.png'),fullPage:true});
});
test('cloud pull request acceptance, release and stock-safe workflow',async({page})=>{
 await page.goto('/');
 await page.getByRole('button',{name:/Review [0-9]+ singles/}).click();
 await expect(page.getByRole('dialog')).toBeVisible();
 await page.getByLabel('Pickup handle (optional, no email or phone)').fill('Cloud QA');
 await page.getByRole('button',{name:'Confirm pull request →',exact:true}).click();
 await expect(page.locator('.pickup-code')).toHaveCount(1);
 await expect(page.locator('.status-requested')).toHaveCount(1);
 const nav=page.getByRole('navigation',{name:'Main navigation'});
 await nav.getByRole('button',{name:/Shop console/}).click();
 await page.getByRole('navigation',{name:'Shop console sections'}).getByRole('button',{name:/Pull requests/}).click();
 await page.getByRole('button',{name:'Accept hold',exact:true}).click();
 await expect(page.getByRole('button',{name:'Release stock',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Release stock',exact:true}).click();
 await expect(page.getByText('released',{exact:true}).first()).toBeVisible();
 await nav.getByRole('button',{name:/My requests/}).click();
 await expect(page.locator('.status-released')).toHaveCount(1);
 await page.getByRole('button',{name:'Save workspace',exact:true}).click();
 await expect(page.getByRole('status').filter({hasText:/Workspace saved/})).toBeVisible();
 await page.screenshot({path:test.info().outputPath('request-lifecycle.png'),fullPage:true});
});
test('experimental OCR performs real local inference and never auto-adds',async({page})=>{
 test.setTimeout(180000);
 await page.goto('/');
 await page.getByRole('button',{name:'Scan a card ↗',exact:true}).click();
 const buffer=await page.evaluate(()=>{
  const canvas=document.createElement('canvas');canvas.width=1200;canvas.height=1600;
  const ctx=canvas.getContext('2d')!;ctx.fillStyle='#fff';ctx.fillRect(0,0,1200,1600);
  ctx.fillStyle='#111';ctx.font='bold 80px sans-serif';ctx.fillText('Dragapult ex',60,140);
  ctx.font='bold 60px sans-serif';ctx.fillText('TWM 130/167',60,1480);
  return canvas.toDataURL('image/png').split(',')[1];
 });
 await page.locator('#sc-photo').setInputFiles({name:'synthetic-card.png',mimeType:'image/png',buffer:Buffer.from(buffer,'base64')});
 await page.getByRole('button',{name:'Read this photo',exact:true}).click();
 await expect(page.locator('#sc-search')).not.toHaveValue('',{timeout:120000});
 await expect(page.getByRole('dialog')).toBeVisible();
 await page.screenshot({path:test.info().outputPath('experimental-ocr.png'),fullPage:true});
});
test('public embed is read-only and has matching headers',async({page,request})=>{
 if(process.env.BASE_URL){const response=await request.get('/');expect(response.headers()['content-security-policy']).toContain("frame-ancestors 'none'");const embedded=await request.get('/embed');expect(embedded.headers()['content-security-policy']).toContain('frame-ancestors *');}
 await page.goto('/embed');
 await expect(page.getByRole('heading',{name:/Your list/})).toBeVisible();
 await expect(page.getByRole('link',{name:/Open in DeckFoundry/})).toHaveAttribute('target','_blank');
 await expect(page.getByRole('button',{name:/Save|Confirm pull|Rotate/})).toHaveCount(0);
 await page.screenshot({path:test.info().outputPath('embed.png'),fullPage:true});
});

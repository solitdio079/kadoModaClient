// Requires Playwright on NODE_PATH and the local Vite server. API is mocked.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
 const browser = await chromium.launch({headless:true,channel:'chrome'});
 try {
  const context = await browser.newContext({viewport:{width:1280,height:960}});
  const errors=[]; const writes=[];
  const product={id:23,name:'Renkli Saten Elbise',details:'Tüm renklerde ortak ürün açıklaması.',price:'100',sizes:['S','M'],total_qty:4,variant:'Siyah, Mavi',images:[],categoryId:1,campaignId:null,isDemo:false,category:{id:1,name:'Elbiseler'},campaign:null,colorVariants:[{id:'black',color:'Siyah',sizes:[{size:'S',quantity:1},{size:'M',quantity:0}]},{id:'blue',color:'Mavi',sizes:[{size:'M',quantity:3}]}]};
  const token=`header.${Buffer.from(JSON.stringify({id:1})).toString('base64url')}.sig`;
  await context.route('**/api/**',async route=>{
   const req=route.request(),path=new URL(req.url()).pathname.replace('/api','');let result={data:[]};
   if(path==='/product'&&req.method()==='GET')result={data:[product]};
   else if(path==='/category')result={data:[product.category]};
   else if(path==='/auth/login')result={token};
   else if(path==='/users/1')result={data:{id:1,name:'Test Admin',email:'admin@example.test',role:'ADMIN'}};
   else if(path==='/product/23'&&req.method()==='PUT'){writes.push(req.postData());result={data:product};}
   await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(result)});
  });
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));const base=process.env.TEST_BASE_URL||'http://127.0.0.1:5182';
  await page.goto(base+'/urun/23');await page.getByRole('heading',{name:product.name,exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'M · Tükendi',exact:true}).isDisabled(),true);
  await page.getByRole('button',{name:'Sepete ekle',exact:true}).click();
  await page.getByRole('button',{name:'Mavi',exact:true}).click();
  assert.equal(await page.getByRole('button',{name:'M',exact:true}).isEnabled(),true);
  assert.equal(await page.getByRole('button',{name:'S',exact:true}).count(),0);
  await page.getByRole('button',{name:'Sepete ekle',exact:true}).click();
  await page.goto(base+'/sepetim');await page.getByText('Siyah · Beden: S',{exact:true}).waitFor();await page.getByText('Mavi · Beden: M',{exact:true}).waitFor();
  await page.setViewportSize({width:390,height:844});await page.goto(base+'/urun/23');await page.getByRole('button',{name:'Mavi',exact:true}).click();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.screenshot({path:'/private/tmp/kadomoda-colors-mobile.png',fullPage:true});
  await page.setViewportSize({width:1280,height:960});await page.goto(base+'/admin');await page.getByRole('link',{name:'Giriş yap',exact:true}).click();
  await page.getByLabel('E-posta adresi',{exact:true}).fill('admin@example.test');await page.getByLabel('Şifre',{exact:true}).fill('test-only-password');await page.getByRole('button',{name:'Giriş yap',exact:true}).click();
  await page.getByRole('button',{name:product.name+': düzenle',exact:true}).click();
  const dialog=page.getByRole('dialog');await dialog.getByRole('heading',{name:'Renkler ve beden stokları'}).waitFor();
  await dialog.getByLabel('Mavi M stok adedi',{exact:true}).fill('7');
  await dialog.getByRole('button',{name:'Renk ekle',exact:true}).click();await dialog.getByLabel('Renk 3 adı',{exact:true}).fill('Kırmızı');await dialog.getByLabel('Kırmızı M stok adedi',{exact:true}).fill('2');
  await page.screenshot({path:'/private/tmp/kadomoda-colors-admin.png',fullPage:true});
  await dialog.getByRole('button',{name:'Ürünü kaydet',exact:true}).click();await dialog.waitFor({state:'hidden'});
  assert.equal(writes.length,1);assert(writes[0].includes('"color":"Kırmızı"'));assert(writes[0].includes('"quantity":7'));assert(writes[0].includes('"id":"blue"'));
  assert.deepEqual(errors,[]);console.log('Passed desktop/mobile color switching, unavailable sizes, separate cart colors, admin matrix save and stable color IDs.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});

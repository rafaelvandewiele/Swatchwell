import {it as test} from 'vitest';
import assert from 'node:assert/strict';
import * as client from '../../../packages/shared/src/retailer-release.ts';
import * as edge from './retailer-release.ts';
import {IMPORT_RETAILER_NAMES,CATALOG_RETAILER_NAMES} from '../../../packages/shared/src/retailer-directory.ts';
import {retailers} from './retailers.ts';
import {createActiveImportHandler} from './handler.ts';
import {jpegFixture} from './image-fixtures.ts';
import {shopifyProductEndpoint} from './product.ts';

const project='https://fixture.supabase.co',auth=project+'/auth/v1/user',quota=project+'/rest/v1/rpc/reserve_wardrobe_import';
const config={projectUrl:project,anonKey:'fixture-anon',serviceKey:'fixture-service'};
const user={id:'11111111-2222-4333-8444-555555555555',email_confirmed_at:'2026-01-01T00:00:00Z'};
const active=new Set<string>(client.ACTIVE_IMPORT_RETAILER_IDS);
function request(url:string){return new Request('https://fixture.example/import',{method:'POST',headers:{Authorization:'Bearer fixture','Content-Type':'application/json'},body:JSON.stringify({url,purpose:'private-wardrobe-v1',privateUse:true,includePhoto:true,allowIndependentSource:true})});}

test('public directory is exactly the active subset; internal catalogue stays intact',()=>{
  assert.deepEqual(client.ACTIVE_IMPORT_RETAILER_IDS,edge.ACTIVE_IMPORT_RETAILER_IDS);
  assert.deepEqual(IMPORT_RETAILER_NAMES,client.ACTIVE_IMPORT_RETAILER_NAMES);
  assert.deepEqual([...CATALOG_RETAILER_NAMES].sort(),Object.values(retailers).map(x=>x.name).sort());
  assert.equal(active.size,10);
  for(const [id,shop] of Object.entries(retailers)){
    assert.equal(client.isActiveImportRetailer(id),active.has(id));
    assert.equal(edge.isActiveImportRetailer(id),active.has(id));
    assert.equal(IMPORT_RETAILER_NAMES.some(name=>name===shop.name),active.has(id));
    for(const host of shop.pages)for(const m of [client,edge]){
      assert.equal(m.isActiveImportUrl('https://'+host+'/fixture'),active.has(id),host);
      assert.equal(m.isActiveImportUrl('https://'+host+'.example.org/fixture'),false);
      assert.equal(m.isActiveImportUrl('https://'+host+':444/fixture'),false);
      assert.equal(m.isActiveImportUrl('https://user@'+host+'/fixture'),false);
      assert.equal(m.isActiveImportUrl('http://'+host+'/fixture'),false);
      assert.equal(m.isActiveImportUrl('https://'+host+'/fixture#variant'),false);
    }
  }
  assert.equal(client.isActiveImportUrl('https://cdn.shopify.com/product.jpg'),false);
  assert.equal(client.isActiveImportUrl(null),false);
});

test('all 96 paused retailers are refused by the production handler before quota or network',async()=>{
  let paused=0;
  for(const [id,shop] of Object.entries(retailers)){
    if(active.has(id))continue;
    paused++;
    for(const host of shop.pages){
      const calls:string[]=[];
      const handler=createActiveImportHandler(config,async input=>{
        calls.push(String(input));
        if(String(input)===auth)return Response.json(user);
        throw Error('Paused retailer contacted');
      });
      const url='https://'+host+'/fixture';
      const result=await handler(request(url));
      assert.equal(result.status,400,id+' '+host);
      assert.deepEqual(await result.json(),{error:'unsupported_retailer'},id);
      assert.deepEqual(calls,[auth],id);
    }
  }
  assert.equal(paused,96);
});

test('all ten active retailer routes still import controlled full-size photos',async()=>{
  for(const id of active){
    const shop=retailers[id];
    const page=new URL('https://'+shop.pages[0]+(shop.shopify?'/products/fixture-blue-shirt?variant=102':'/fixture-blue-shirt'));
    const url=page.href,endpoint=shopifyProductEndpoint(page,id)?.href??url;
    const host=shop.images.find(h=>!['cdn.media.amplience.net','assets.digitalcontent.marksandspencer.app'].includes(h))??shop.pages[0];
    const photo='https://'+host+'/fixtures/ART123456_blue_packshot_front_01.jpg';
    const calls:string[]=[];
    const handler=createActiveImportHandler(config,async input=>{
      const value=String(input);calls.push(value);
      if(value===auth)return Response.json(user);
      if(value===quota)return Response.json(true);
      if(value===endpoint)return shop.shopify?Response.json({id:123,handle:'fixture-blue-shirt',title:'Blue shirt',vendor:'Example',type:'Shirt',options:[{name:'Color',position:1,values:['Blue']}],variants:[{id:102,options:['Blue'],featured_image:{src:photo}}],featured_image:photo,images:[photo]}):new Response('<script type="application/ld+json">'+JSON.stringify({'@type':'Product',url,name:'Blue shirt',brand:'Example',color:'Blue',image:photo})+'</script>',{headers:{'content-type':'text/html'}});
      if(value===photo)return new Response(jpegFixture(),{headers:{'content-type':'image/jpeg'}});
      throw Error('Unexpected request '+value);
    });
    const result=await handler(request(url));
    const body=await result.json();
    assert.equal(result.status,200,id+': '+JSON.stringify(body));
    assert.equal(body.photoStatus,'imported',id);
    assert.deepEqual(calls,[auth,quota,endpoint,photo],id);
  }
});

test('active imports cannot follow a redirect into a paused retailer',async()=>{
  const url='https://www.brooklyn.be/fixture',calls:string[]=[];
  const handler=createActiveImportHandler(config,async input=>{
    const value=String(input);calls.push(value);
    if(value===auth)return Response.json(user);
    if(value===quota)return Response.json(true);
    if(value===url)return new Response(null,{status:302,headers:{location:'https://www.zalando.be/fixture'}});
    throw Error('Unexpected external request');
  });
  const result=await handler(request(url));
  assert.equal(result.status,422);
  assert.deepEqual(calls,[auth,quota,url]);
});


// All active storefront aliases fail before quota and upstream transport.
test('active store homepages are not products',async()=>{
  const checked=new Set<string>();
  for(const id of active)for(const host of retailers[id].pages){
    const url='https://'+host+'/?utm_source=fixture';
    const calls:string[]=[];
    const handler=createActiveImportHandler(config,async input=>{
      calls.push(String(input));if(String(input)===auth)return Response.json(user);
      throw Error('Homepage used quota or upstream access');
    });
    const response=await handler(request(url));
    assert.equal(response.status,400,host);
    assert.deepEqual(await response.json(),{error:'not_a_product'},host);
    assert.deepEqual(calls,[auth],host);checked.add(host);
  }
  assert.ok(checked.size>=20);
});

// Every individually recognised active category fails before quota/transport.
test('known active catalogue pages are not garment imports',async()=>{
 const urls=[
  'https://www.amiparis.com/en-be/collections/men-shirts',
  'https://arte-antwerp.com/collections/shirts',
  'https://bellerose.com/collections/men-shirts',
  'https://www.brooklyn.be/nl/heren/hemden',
  'https://www.charlestyrwhitt.com/eu/en_IE/mens-shirts/',
  'https://colorfulstandard.com/collections/tees',
  'https://danjohn.com/en-de/collections',
  'https://www.e5.be/nl/heren/herenkleding/hemden',
  'https://no-excess.com/collections/shirts',
  'https://www.uniqlo.com/be/en/men/shirts-and-polos',
 ];
 for(const url of urls){
  const calls:string[]=[];
  const handler=createActiveImportHandler(config,async input=>{
   calls.push(String(input));if(String(input)===auth)return Response.json(user);
   throw Error('Catalogue page used quota or upstream access');
  });
  const result=await handler(request(url+'?utm_source=fixture'));
  assert.equal(result.status,400,url);
  assert.deepEqual(await result.json(),{error:'not_a_product'},url);
  assert.deepEqual(calls,[auth],url);
 }
 // Unknown catalogue filter parameters fail even earlier at URL validation.
 const calls:string[]=[];
 const handler=createActiveImportHandler(config,async input=>{
  calls.push(String(input));if(String(input)===auth)return Response.json(user);
  throw Error('Filtered catalogue used quota or upstream access');
 });
 const filtered=await handler(request('https://danjohn.com/en-de/collections?page=2'));
 assert.equal(filtered.status,400);
 assert.deepEqual(await filtered.json(),{error:'invalid_url'});
 assert.deepEqual(calls,[auth]);
});

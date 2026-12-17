import assert from 'node:assert/strict';
import {createActiveImportHandler} from '../supabase/functions/import-wardrobe-product/handler.ts';
import {shopifyProductEndpoint} from '../supabase/functions/import-wardrobe-product/product.ts';
import {jpegFixture} from '../supabase/functions/import-wardrobe-product/image-fixtures.ts';
import {matchesImportedProductRequest,normalizePrivateImportRequestUrl} from '../packages/shared/src/product-source.ts';
import {ACTIVE_IMPORT_RETAILER_IDS,isActiveImportUrl} from '../packages/shared/src/retailer-release.ts';

// Shared registration for both Vitest and the dependency-free Node runner.
// Documented product-link shapes, with entirely synthetic metadata and raster
// responses. No retailer, image CDN or production service is contacted.
export function registerActiveReferenceTests(test:(name:string,run:()=>void|Promise<void>)=>unknown){
const ledger={
  "retailers": [
    {
      "id": "tyrwhitt",
      "sample": {
        "url": "https://www.charlestyrwhitt.com/eu/en_IE/pure-merino-zip-neck-jumper---olive-green/KNJ0432OLV.html"
      }
    },
    {
      "id": "uniqlo",
      "sample": {
        "url": "https://www.uniqlo.com/be/en/products/E486578-000/00?colorDisplayCode=65"
      }
    },
    {
      "id": "colorfulstandard",
      "sample": {
        "url": "https://colorfulstandard.com/products/organic-button-down-shirt-shirt-polar-blue-male"
      }
    },
    {
      "id": "ami",
      "sample": {
        "url": "https://www.amiparis.com/en-be/products/blue-cotton-shirt-with-ami-de-coeur-hsh958co03074844"
      }
    },
    {
      "id": "brooklyn",
      "sample": {
        "url": "https://www.brooklyn.be/nl/twelve-ounce-lichtblauw-the-oxford-hemd-blauw-201887186-1264"
      }
    },
    {
      "id": "danjohn",
      "sample": {
        "url": "https://danjohn.com/it-it/products/camicia-misto-lino-coreana-a-righe-celeste"
      }
    },
    {
      "id": "e5",
      "sample": {
        "url": "https://www.e5.be/nl/matinique-blauw-hemd-regular-fit-30205626-8337249"
      }
    },
    {
      "id": "bellerose",
      "sample": {
        "url": "https://bellerose.com/products/men-shirts-gollip-blue-fog"
      }
    },
    {
      "id": "arte",
      "sample": {
        "url": "https://arte-antwerp.com/products/pink-serial-t-shirt-white"
      }
    },
    {
      "id": "noexcess",
      "sample": {
        "url": "https://no-excess.com/products/sedoc-travel-shirt-dark-brown"
      }
    }
  ]
};
const project='https://fixture.supabase.co',auth=project+'/auth/v1/user',quota=project+'/rest/v1/rpc/reserve_wardrobe_import';
const config={projectUrl:project,anonKey:'fixture-anon',serviceKey:'fixture-service'};
const user={id:'11111111-2222-4333-8444-555555555555',email_confirmed_at:'2026-01-01T00:00:00Z'};
const photoFor=(id:string,page:URL)=>id==='uniqlo'?'https://image.uniqlo.com/UQ/ST3/WesternCommon/imagesgoods/486578/item/goods_65_486578_3x4.jpg':
  id==='tyrwhitt'?page.origin+'/images/KNJ0432OLV_FULL_04.jpg':
  id==='brooklyn'?page.origin+'/media/catalog/product/1264_0001_e527.jpg':
  id==='e5'?'https://cdn.e5.be/products/blauw-hemd-regular-fit-matinique-8337249.jpg':
  'https://cdn.shopify.com/s/files/1/0123/4567/8910/files/fixture-packshot-front.jpg?v=1796560000';

for(const id of ACTIVE_IMPORT_RETAILER_IDS){
  test(id+': documented product route imports exact controlled metadata and full-size raster',async()=>{
    const source=ledger.retailers.find(row=>row.id===id)?.sample?.url;
    assert.ok(source,id+' sample');
    const requestUrl=normalizePrivateImportRequestUrl(source);
    assert.ok(requestUrl);
    assert.equal(isActiveImportUrl(requestUrl),true);
    const page=new URL(requestUrl),photo=photoFor(id,page),endpoint=shopifyProductEndpoint(page,id)?.href;
    const title=id==='tyrwhitt'?'Olive green jumper':id==='arte'?'White T-shirt':'Blue Oxford shirt';
    const category=id==='tyrwhitt'?'Sweaters':id==='arte'?'T-shirts':'Shirts';
    const colour=id==='tyrwhitt'?'Olive green':id==='arte'?'White':'Blue';
    const data={'@type':'Product',url:page.href,name:title,category,color:colour,image:id==='uniqlo'?[photo.replace('goods_65_','goods_01_'),photo]:[photo]};
    const shopify={id:123456789,handle:page.pathname.replace(/\/$/,'').split('/').at(-1),title,type:category,featured_image:photo,images:[photo],variants:[],options:[]};
    const calls:string[]=[];
    const handler=createActiveImportHandler(config,async(input,init)=>{
      const value=String(input);calls.push(value);
      if(value===auth)return Response.json(user);
      if(value===quota)return Response.json(true);
      const headers=new Headers(init?.headers);assert.equal(headers.has('Authorization'),false);assert.equal(headers.has('apikey'),false);assert.equal(headers.has('Cookie'),false);
      if(value===endpoint)return Response.json(shopify);
      if(value===page.href)return new Response('<script type="application/ld+json">'+JSON.stringify(data)+'</script><img src="'+photo+'" alt="Product only front view">',{headers:{'content-type':'text/html'}});
      if(value===photo)return new Response(jpegFixture(1200,1800),{headers:{'content-type':'image/jpeg'}});
      throw Error('Unexpected request: '+value);
    });
    const response=await handler(new Request('https://fixture.example/import',{method:'POST',headers:{Authorization:'Bearer fixture','Content-Type':'application/json'},body:JSON.stringify({url:source,purpose:'private-wardrobe-v1',privateUse:true,includePhoto:true})}));
    const result=await response.json();
    assert.equal(response.status,200,id+': '+JSON.stringify(result));
    assert.equal(matchesImportedProductRequest(source,result),true,id+' response identity');
    assert.equal(result.category,category);
    assert.equal(result.photoStatus,'imported',id+' '+JSON.stringify(calls));
    assert.deepEqual(result.photoDimensions,{width:1200,height:1800});
    assert.deepEqual(calls,[auth,quota,endpoint??page.href,photo]);
  });
}

// Exercise explicit selected variants on the real recorded Shopify route shapes.
// IDs and galleries here are fixtures, not a claim about a retailer's catalogue.
for(const id of ACTIVE_IMPORT_RETAILER_IDS){
  const source=ledger.retailers.find(row=>row.id===id)?.sample?.url;
  if(!source)continue; // The per-retailer reference check above requires a source.
  const page=new URL(source),endpoint=shopifyProductEndpoint(page,id)?.href;
  if(!endpoint)continue;
  test(id+': explicit Shopify variant keeps its own photo and unknown variant never borrows the default',async()=>{
    const red='https://cdn.shopify.com/s/files/1/0123/4567/8910/files/red-packshot-front.jpg?v=1796560000';
    const blue=red.replace('red-packshot','blue-packshot');
    const data={id:123456789,handle:page.pathname.replace(/\/$/,'').split('/').at(-1),title:'Oxford Shirt',type:'Shirt',
      options:[{name:'Color',position:1,values:['Red','Polar Blue']}],variants:[
        {id:101,sku:'RED-S',options:['Red'],featured_image:{src:red}},
        {id:102,sku:'BLUE-M',options:['Polar Blue'],featured_image:{src:blue}}],featured_image:red,images:[red,blue]};
    for(const variant of ['102','999']){
      const selected=new URL(page);selected.searchParams.set('variant',variant);
      const calls:string[]=[];
      const handler=createActiveImportHandler(config,async(input)=>{
        const value=String(input);calls.push(value);
        if(value===auth)return Response.json(user);
        if(value===quota)return Response.json(true);
        if(value===endpoint)return Response.json(data);
        if(value===blue)return new Response(jpegFixture(1200,1800),{headers:{'content-type':'image/jpeg'}});
        throw Error('Unexpected image or metadata request '+value);
      });
      const response=await handler(new Request('https://fixture.example/import',{method:'POST',headers:{Authorization:'Bearer fixture','Content-Type':'application/json'},body:JSON.stringify({url:selected.href,purpose:'private-wardrobe-v1',privateUse:true,includePhoto:true})}));
      const result=await response.json();
      assert.equal(response.status,200,id+': '+JSON.stringify(result));
      assert.equal(matchesImportedProductRequest(selected.href,result),true);
      assert.deepEqual(result.colors,variant==='102'?['#A9C9E9']:[]);
      assert.deepEqual(calls,variant==='102'?[auth,quota,endpoint,blue]:[auth,quota,endpoint]);
      if(variant==='102')assert.equal(result.photoStatus,'imported');
      else assert.equal(result.image,null);
    }
  });
}

// Regressions for the two active-store fixes in this draft. An unavailable
// exact photo must never make a generic or different-colour image acceptable.
const currentCases=[
 {name:'e5 NL nested medium image',page:'https://www.e5.be/nl/matinique-blauw-hemd-regular-fit-30205626-8337249',photo:'https://cdn.e5.be/products/magento/medium/blauw-hemd-regular-fit-matinique-8337249-10.jpg',wrong:'https://cdn.e5.be/products/magento/medium/blauw-hemd-regular-fit-matinique-8486991-10.jpg',nested:true},
 {name:'e5 FR nested medium image',page:'https://www.e5.be/fr/matinique-chemise-bleue-regular-fit-30205626-8337249',photo:'https://cdn.e5.be/products/magento/medium/chemise-bleue-regular-fit-matinique-8337249-10.jpg',wrong:'https://cdn.e5.be/products/magento/medium/chemise-bleue-regular-fit-matinique-8486991-10.jpg',nested:true},
 {name:'e5 NL nested primary image',page:'https://www.e5.be/nl/matinique-blauw-hemd-regular-fit-30205626-8337249',photo:'https://cdn.e5.be/products/magento/medium/blauw-hemd-regular-fit-matinique-8337249.jpg',wrong:'https://cdn.e5.be/products/magento/medium/blauw-hemd-regular-fit-matinique-8486991.jpg',nested:true},
 {name:'e5 FR nested primary image',page:'https://www.e5.be/fr/matinique-chemise-bleue-regular-fit-30205626-8337249',photo:'https://cdn.e5.be/products/magento/medium/chemise-bleue-regular-fit-matinique-8337249.jpg',wrong:'https://cdn.e5.be/products/magento/medium/chemise-bleue-regular-fit-matinique-8486991.jpg',nested:true},
 ...['be/en','be/fr','be/nl'].map(market=>({name:'Uniqlo '+market,page:'https://www.uniqlo.com/'+market+'/products/E486578-000/00?colorDisplayCode=65',photo:'https://image.uniqlo.com/UQ/ST3/eu/imagesgoods/486578/item/eugoods_65_486578_3x4.jpg',wrong:'https://image.uniqlo.com/UQ/ST3/eu/imagesgoods/486578/item/eugoods_01_486578_3x4.jpg',nested:false}))
];
for(const row of currentCases)test(row.name+': exact photo, opt-out and no unrelated fallback through active handler',async()=>{
 const images=row.nested?['https://www.e5.be/media/catalog/product/'+row.wrong,'https://www.e5.be/media/catalog/product/'+row.photo]:[row.wrong,row.photo,'https://image.uniqlo.com/example.jpg'];
 const data={'@type':'Product',url:row.page,name:'Blue Oxford shirt',color:'Blue',image:images};
 for(const mode of ['success','no-photo','missing','redirect'] as const){
  const calls:string[]=[];
  const handler=createActiveImportHandler(config,async(input)=>{
   const value=String(input);calls.push(value);
   if(value===auth)return Response.json(user);
   if(value===quota)return Response.json(true);
   if(value===row.page)return new Response('<script type="application/ld+json">'+JSON.stringify(data)+'</script>',{headers:{'content-type':'text/html'}});
   if(value===row.photo)return mode==='missing'?new Response(null,{status:404}):mode==='redirect'?new Response(null,{status:302,headers:{location:row.wrong}}):new Response(jpegFixture(1200,1800),{headers:{'content-type':'image/jpeg'}});
   throw Error('Unexpected request '+value);
  });
  const response=await handler(new Request('https://fixture.example/import',{method:'POST',headers:{Authorization:'Bearer fixture','Content-Type':'application/json'},body:JSON.stringify({url:row.page+(row.nested?'?utm_source=fixture':'&sizeDisplayCode=004&utm_source=fixture'),purpose:'private-wardrobe-v1',privateUse:true,includePhoto:mode!=='no-photo'})}));
  const result=await response.json();
  assert.equal(response.status,200,row.name+': '+mode);
  assert.equal(result.sourceUrl,row.page);assert.equal(result.name,'Blue Oxford shirt');
  assert.equal(result.photoStatus,mode==='success'?'imported':mode==='no-photo'?'not_requested':mode==='missing'?'unavailable':'quality_rejected');
  if(mode==='success')assert.deepEqual(result.photoDimensions,{width:1200,height:1800});else assert.equal(result.image,null);
  assert.deepEqual(calls,mode==='no-photo'?[auth,quota,row.page]:[auth,quota,row.page,row.photo]);
 }
});
}

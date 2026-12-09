import { test } from 'node:test';
import {matchesImportedProductRequest} from "../packages/shared/src/product-source.ts";
import assert from 'node:assert/strict';
import { createUserDirectedImportHandler } from '../supabase/functions/import-wardrobe-product/handler.ts';
import { parseProduct, inferColors, retailerUrl } from '../supabase/functions/import-wardrobe-product/product.ts';
import { retailers } from '../supabase/functions/import-wardrobe-product/retailers.ts';
import { jpegFixture } from '../supabase/functions/import-wardrobe-product/image-fixtures.ts';

// Synthetic HTTP responses, not a live availability test or permission review.
const project = 'https://fixture.supabase.co';
const auth = project + '/auth/v1/user';
const quota = project + '/rest/v1/rpc/reserve_wardrobe_import';
const config = {projectUrl:project,anonKey:'fixture-anon',serviceKey:'fixture-service'};
const user = {id:'11111111-2222-4333-8444-555555555555',email_confirmed_at:'2026-01-01T00:00:00Z'};
const image = () => new Response(jpegFixture(1200,1800),{headers:{'content-type':'image/jpeg'}});
const html = (data:unknown,extra='') => new Response('<script type="application/ld+json">'+JSON.stringify(data)+'</script>'+extra,{headers:{'content-type':'text/html'}});
function fixture(routes:Record<string,()=>Response>,options:{allowed?:boolean;confirmed?:boolean}={}) {
  const calls:string[]=[];
  const handler=createUserDirectedImportHandler(config,async(input,init)=>{
    const url=String(input);calls.push(url);
    const headers=new Headers(init?.headers);
    if(url===auth){assert.equal(headers.get('Authorization'),'Bearer fixture-user');return Response.json(options.confirmed===false?{...user,email_confirmed_at:null}:user);}
    if(url===quota){assert.equal(headers.get('Authorization'),'Bearer fixture-service');assert.equal(JSON.parse(String(init?.body)).p_user_id,user.id);return Response.json(options.allowed!==false);}
    assert.equal(headers.has('Authorization'),false);assert.equal(headers.has('apikey'),false);assert.equal(headers.has('Cookie'),false);
    assert.ok(Object.hasOwn(routes,url),'Unexpected external request: '+url);
    return routes[url]();
  });
  async function run(url:string,overrides:Record<string,unknown>={}){
    const response=await handler(new Request('https://fixture.example/import',{method:'POST',headers:{Authorization:'Bearer fixture-user','Content-Type':'application/json',Origin:'https://swatchwell.app'},body:JSON.stringify({url,purpose:'private-wardrobe-v1',privateUse:true,includePhoto:true,...overrides})}));
    assert.equal(response.headers.get('Cache-Control'),'no-store');
    const body=await response.json();
    if(response.ok)assert.equal(matchesImportedProductRequest(url,body),true,"Client rejected exact successful server response");
    return {status:response.status,body};
  }
  return {calls,run};
}
const garment=(url:string,images:string[],extra:Record<string,unknown>={})=>({'@type':'Product',url,name:'Blue Oxford shirt',brand:'Fixture',color:'Blue',category:'Shirts',image:images,...extra});
const zalando='https://www.zalando.be/pullandbear-jas-brown-puc22t12z-o11.html';
const zalandoAsset=(c:string)=>'https://img01.ztat.net/article/spp-media-p1/'+ 'a'.repeat(32)+'/'+c.repeat(32)+'.jpg?imwidth=1800';
const pullbear='https://www.pullandbear.com/gb/high-neck-jumper-l03558305?pelement=677318356&colorId=070';
const pullbearCanonical='https://www.pullandbear.com/gb/knitted-high-neck-jumper-l03558305?colorId=070&pelement=677318356';
const pullbearAsset=(id:string)=>'https://static.pullandbear.net/assets/public/aaaa/bbbb/cccc/dddd/'+id+'/'+id+'.jpg';
// River Woods path is deliberately synthetic; do not infer a live URL from it.
const riverwoods='https://www.riverwoods.net/fixture/blue-shirt';
const riverwoodsAsset='https://www.riverwoods.net/fixture/blue-shirt-front.jpg';
const scenarios=[
  {name:'Zalando',url:zalando,photo:zalandoAsset('c'),data:garment(zalando,[zalandoAsset('b'),zalandoAsset('c')],{sku:'PUC22T12Z-O11',name:'Jas - brown',category:'Jassen',color:'Brown',brand:'Pull&Bear'}),extra:'<img src="'+zalandoAsset('b')+'" alt="Bruine jas, gecombineerd met een blauwe jeans"><img src="'+zalandoAsset('c')+'" alt="Product only front view">',category:'Outerwear',color:'Brown'},
  {name:'Pull&Bear',url:pullbear,photo:pullbearAsset('03558305070-A8M'),data:garment(pullbear,[pullbearAsset('03558305418-M'),pullbearAsset('03558305070-A8M')],{name:'High neck jumper',category:'Sweaters',color:'Black'}),extra:'',category:'Sweaters',color:'Black'},
  {name:'River Woods',url:riverwoods,photo:riverwoodsAsset,data:garment(riverwoods,[riverwoodsAsset]),extra:'',category:'Shirts',color:'Blue'},
];
for(const s of scenarios){
  test(s.name+' handler returns exact metadata and full-size JPEG',async()=>{
    const f=fixture({[s.url]:()=>html(s.data,s.extra),[s.photo]:image});
    const {status,body}=await f.run(s.url);
    assert.equal(status,200);assert.equal(body.sourceUrl,s.url);assert.equal(body.category,s.category);assert.deepEqual(body.colors,inferColors(s.color));assert.equal(body.photoStatus,'imported');assert.equal(body.image.contentType,'image/jpeg');assert.deepEqual(body.photoDimensions,{width:1200,height:1800});assert.deepEqual(f.calls,[auth,quota,s.url,s.photo]);
  });
  test(s.name+' metadata-only import makes no photo request',async()=>{
    const f=fixture({[s.url]:()=>html(s.data,s.extra)});const {status,body}=await f.run(s.url,{includePhoto:false});assert.equal(status,200);assert.equal(body.photoStatus,'not_requested');assert.equal(body.image,null);assert.deepEqual(f.calls,[auth,quota,s.url]);
  });
  test(s.name+' upstream access denials and rate limits are terminal',async()=>{
    for(const code of [401,403,429,451]){
      const f=fixture({[s.url]:()=>new Response('Denied',{status:code})});const {status,body}=await f.run(s.url,{allowIndependentSource:true});assert.equal(status,422);assert.deepEqual(body,{error:'retailer_unavailable',reason:code===429?'upstream_rate_limited':'access_denied'});assert.deepEqual(f.calls,[auth,quota,s.url]);
    }
  });
  test(s.name+' photo refusal retains metadata without trying alternatives',async()=>{
    const f=fixture({[s.url]:()=>html(s.data,s.extra),[s.photo]:()=>new Response('Denied',{status:403})});const {status,body}=await f.run(s.url);assert.equal(status,200);assert.equal(body.photoStatus,'restricted');assert.equal(body.image,null);assert.deepEqual(f.calls,[auth,quota,s.url,s.photo]);
  });
  test(s.name+' respects page photo rights and metadata restrictions',async()=>{
    const photo=fixture({[s.url]:()=>html(s.data,'<meta name="robots" content="noimageai">')});const p=await photo.run(s.url);assert.equal(p.status,200);assert.equal(p.body.photoStatus,'restricted');assert.equal(p.body.image,null);assert.deepEqual(photo.calls,[auth,quota,s.url]);
    const metadata=fixture({[s.url]:()=>html(s.data,'<meta name="robots" content="noai">')});const m=await metadata.run(s.url);assert.equal(m.status,403);assert.equal(m.body.error,'rights_not_verified');assert.deepEqual(metadata.calls,[auth,quota,s.url]);
  });
  test(s.name+' verifies consent, confirmed account and quota before retailer access',async()=>{
    const noConsent=fixture({});assert.equal((await noConsent.run(s.url,{privateUse:false})).body.error,'private_use_required');assert.deepEqual(noConsent.calls,[auth]);
    const noAccount=fixture({},{confirmed:false});assert.equal((await noAccount.run(s.url)).status,401);assert.deepEqual(noAccount.calls,[auth]);
    const noQuota=fixture({},{allowed:false});assert.equal((await noQuota.run(s.url)).body.error,'daily_limit');assert.deepEqual(noQuota.calls,[auth,quota]);
  });
}
test('Pull&Bear exact slug redirects preserve colour, article and photo through the handler',async()=>{
  const s=scenarios[1];const f=fixture({[pullbear]:()=>new Response(null,{status:302,headers:{location:pullbearCanonical}}),[pullbearCanonical]:()=>html(s.data),[s.photo]:image});const r=await f.run(pullbear);assert.equal(r.status,200);assert.equal(r.body.sourceUrl,pullbearCanonical);assert.equal(r.body.photoStatus,'imported');assert.deepEqual(f.calls,[auth,quota,pullbear,pullbearCanonical,s.photo]);
  for(const other of [pullbearCanonical.replace('070','418'),pullbearCanonical.replace('677318356','677318357'),pullbearCanonical.replace('colorId=','cS='),pullbearCanonical.replace('/gb/','/be/nl/')]){
    const bad=fixture({[pullbear]:()=>new Response(null,{status:302,headers:{location:other}})});const b=await bad.run(pullbear);assert.equal(b.status,422);assert.equal(b.body.error,'not_a_product');assert.deepEqual(bad.calls,[auth,quota,pullbear]);
  }
});
test('River Woods and Pull&Bear navigation is rejected without consuming quota',async()=>{
  for(const url of ['https://www.riverwoods.net/','https://www.pullandbear.com/be/nl/heren/kleding/overhemden-n6313','https://www.pullandbear.com/null']){const f=fixture({});const r=await f.run(url);assert.equal(r.status,422);assert.equal(r.body.error,'not_a_product');assert.deepEqual(f.calls,[auth]);}
});
test('Zalando unrelated SKU cannot import even when image is valid',async()=>{
  const s=scenarios[0];const f=fixture({[s.url]:()=>html({...s.data,sku:'PUC22T12Z-O12'})});const r=await f.run(s.url);assert.equal(r.status,422);assert.equal(r.body.error,'not_a_product');assert.deepEqual(f.calls,[auth,quota,s.url]);
});
test('Known retailer directory: exact host and structured metadata fixture for every entry',()=>{
  for(const [id,shop] of Object.entries(retailers)){
    const page=new URL('https://'+shop.pages[0]+(id==='zalando'?'/fixture-blue-shirt-qs122d0j2-k11.html':'/product'));
    for(const host of shop.pages){assert.equal(retailerUrl('https://'+host+'/item')?.retailer,id);assert.equal(retailerUrl('https://'+host+'.example.org/item'),null);}
    const data=garment(page.href,[page.origin+'/product-front.jpg']);
    const result=parseProduct('<script type="application/ld+json">'+JSON.stringify(data)+'</script>',page);
    assert.equal(result?.name,'Blue Oxford shirt',id);
    assert.equal(result?.category,'Shirts',id);
    assert.deepEqual(result?.imageUrls,[page.origin+'/product-front.jpg'],id);
  }
});

test('Selected Pull&Bear cS variant cannot borrow a page-level image',async()=>{
  const url='https://www.pullandbear.com/es/en/faux-fur-hooded-jacket-l07720332?cS=716&pelement=775847000';
  const photo=pullbearAsset('07720332716-M'),wrong=pullbearAsset('07720332700-M');
  const data=garment(url,[wrong,photo],{name:'Faux fur hooded jacket',category:'Outerwear',color:'Dark brown'});
  const extra='<meta property="og:url" content="'+url+'"><meta property="og:type" content="product"><meta property="og:title" content="Red jacket"><meta property="product:color" content="Red"><meta property="og:image" content="'+wrong+'">';
  const f=fixture({[url]:()=>html(data,extra),[photo]:image});const r=await f.run(url);assert.equal(r.status,200);assert.deepEqual(r.body.colors,inferColors('Dark brown'));assert.equal(r.body.photoStatus,'imported');assert.deepEqual(f.calls,[auth,quota,url,photo]);
});
test('Zalando preserves a full-size alternative after an invalid image body',async()=>{
  const s=scenarios[0],alternate=zalandoAsset('b');
  const f=fixture({[s.url]:()=>html(s.data,s.extra),[s.photo]:()=>new Response('not an image',{headers:{'content-type':'image/jpeg'}}),[alternate]:image});const r=await f.run(s.url);assert.equal(r.status,200);assert.equal(r.body.photoStatus,'imported');assert.deepEqual(f.calls,[auth,quota,s.url,s.photo,alternate]);
});
test('River Woods cannot replace an exact product with a different redirect',async()=>{
  const f=fixture({[riverwoods]:()=>new Response(null,{status:302,headers:{location:'https://www.riverwoods.net/fixture/another-shirt'}})});const r=await f.run(riverwoods);assert.equal(r.status,422);assert.equal(r.body.error,'not_a_product');assert.deepEqual(f.calls,[auth,quota,riverwoods]);
});
test('Unknown image destination never receives a request after an image redirect',async()=>{
  for(const s of scenarios){
    const data={...s.data,image:[s.photo]};const f=fixture({[s.url]:()=>html(data),[s.photo]:()=>new Response(null,{status:302,headers:{location:'https://unrelated.example/photo.jpg'}})});const r=await f.run(s.url);assert.equal(r.status,200);assert.equal(r.body.image,null);assert.notEqual(r.body.photoStatus,'imported');assert.deepEqual(f.calls,[auth,quota,s.url,s.photo]);
  }
});
test('A refusal remains terminal if response-body cancellation fails',async()=>{
  for(const s of scenarios){
    const denied=()=>new Response(new ReadableStream<Uint8Array>({cancel(){return Promise.reject(Error('cleanup failed'));}}),{status:403});
    const f=fixture({[s.url]:denied});const r=await f.run(s.url);assert.equal(r.status,422);assert.equal(r.body.reason,'access_denied');assert.deepEqual(f.calls,[auth,quota,s.url]);
    const photo=fixture({[s.url]:()=>html(s.data,s.extra),[s.photo]:denied});const p=await photo.run(s.url);assert.equal(p.status,200);assert.equal(p.body.photoStatus,'restricted');assert.equal(p.body.image,null);assert.deepEqual(photo.calls,[auth,quota,s.url,s.photo]);
  }
});

test('Zalando Belgian language aliases support exact metadata and redirects while refusing other countries and articles',async()=>{
  // Both article URLs are published. All responses and image IDs are synthetic.
  const nl='https://www.zalando.be/pullandbear-jas-brown-puc22t12z-o11.html';
  const fr='https://fr.zalando.be/pullandbear-veste-mi-saison-brown-puc22t12z-o11.html';
  const model=zalandoAsset('b'),photo=zalandoAsset('c');
  const data=garment(nl,[model,photo],{sku:'PUC22T12Z-O11',name:'Veste mi-saison - brown',category:'Vestes',color:'Brown',brand:'Pull&Bear',offers:{url:fr}});
  const captions='<img src="'+model+'" alt="Veste, vue de face, associ\u00e9e \u00e0 un jean clair"><img src="'+photo+'" alt="Veste, vue de face">';
  const extra='<link rel="canonical" href="'+nl+'"><meta property="og:url" content="'+fr+'">'+captions;
  const direct=fixture({[fr]:()=>html(data,extra),[photo]:image});
  const first=await direct.run(fr+'?size=XL');assert.equal(first.status,200);assert.equal(first.body.sourceUrl,fr);assert.equal(first.body.photoStatus,'imported');assert.equal(first.body.category,'Outerwear');assert.deepEqual(direct.calls,[auth,quota,fr,photo]);
  const redirect=fixture({[nl]:()=>new Response(null,{status:302,headers:{location:fr}}),[fr]:()=>html(data,extra),[photo]:image});
  const second=await redirect.run(nl);assert.equal(second.status,200);assert.equal(second.body.sourceUrl,fr);assert.equal(second.body.photoStatus,'imported');assert.deepEqual(redirect.calls,[auth,quota,nl,fr,photo]);
  for(const location of [fr.replace('o11','o12'),fr.replace('fr.zalando.be','www.zalando.fr'),fr.replace('fr.zalando.be','www.zalando.nl'),fr+'?variant=other']){
    const denied=fixture({[nl]:()=>new Response(null,{status:302,headers:{location}})});
    const result=await denied.run(nl);assert.equal(result.status,422);assert.equal(result.body.error,'not_a_product');assert.deepEqual(denied.calls,[auth,quota,nl]);
  }
  for(const url of [nl,fr]){
    const forbidden=fixture({[url]:()=>new Response('Denied',{status:403})});const result=await forbidden.run(url);assert.equal(result.status,422);assert.equal(result.body.reason,'access_denied');assert.deepEqual(forbidden.calls,[auth,quota,url]);
  }
});

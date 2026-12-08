import {describe,expect,it} from 'vitest';
import {renderNativeCombinationSvg,renderNativeGarmentSvg,type NativeCombinationColours,type NativeGarmentRole} from './native-garment-svg';
import {NATIVE_GARMENT_TEMPLATES} from './native-garment-templates';

const roles=['upper','shirt','trousers'] as const;
const tintCounts={upper:14,shirt:8,trousers:4};
const sourceTransforms={upper:'translate(500 162)',shirt:'translate(500 337)',trousers:'translate(657)'};
const colours:NativeCombinationColours=Object.freeze({
  upper:Object.freeze({hex:'#123456'}),shirt:Object.freeze({hex:'#abcdef'}),trousers:Object.freeze({hex:'#fedcba'}),
});
const ids=(xml:string)=>[...xml.matchAll(/\bid="([^"]+)"/g)].map(match=>match[1]);
const references=(xml:string)=>[...xml.matchAll(/(?:url\(#([^)]*)\)|xlink:href="#([^"]+)")/g)].map(match=>match[1]??match[2]);
const paths=(xml:string)=>[...xml.matchAll(/\bd="([^"]+)"/g)].map(match=>match[1]);
const fillCount=(xml:string,hex:string)=>xml.split('fill="'+hex+'"').length-1;

describe('native single garment artwork',()=>{
  it.each(roles)('retains the original square framing, geometry and black details for %s while normalizing the tint',role=>{
    const xml=renderNativeGarmentSvg(role,'#AbC','preview_1');
    expect(xml).toContain('viewBox="0 0 2000 2000"');
    expect(xml).toContain('preserveAspectRatio="xMidYMid meet" fill="#000000"');
    expect(xml).toContain('transform="'+sourceTransforms[role]+'"');
    expect(paths(xml)).toEqual(paths(NATIVE_GARMENT_TEMPLATES[role].innerXml));
    expect(fillCount(xml,'#aabbcc')).toBe(tintCounts[role]);
    expect(fillCount(xml,'#000000')).toBe(1);
    expect(xml).not.toContain('__SWATCHWELL_');
    expect(ids(xml).sort()).toEqual(['a','b','c'].map(id=>'preview_1-'+role+'-'+id));
    expect(references(xml).sort()).toEqual(ids(xml).sort());
  });

  it('keeps simultaneous previews isolated and rejects injected or ambiguous role/colour/namespace inputs',()=>{
    const first=renderNativeGarmentSvg('upper','#fff','first');
    const second=renderNativeGarmentSvg('upper','#FFF','second');
    expect(ids(first).some(id=>ids(second).includes(id))).toBe(false);
    for(const namespace of ['',':r0:','1preview','bad name','bad.name','a'.repeat(97),'x"><script/>',null]) {
      expect(()=>renderNativeGarmentSvg('shirt','#ffffff',namespace as string)).toThrow();
    }
    for(const hex of ['','#ffff','#ggg','white','ffffff',' #fff','#fff" onload="alert(1)',null]) {
      expect(()=>renderNativeGarmentSvg('upper',hex as string,'valid')).toThrow();
    }
    for(const role of ['shoes','__proto__',null]) {
      expect(()=>renderNativeGarmentSvg(role as NativeGarmentRole,'#fff','valid')).toThrow();
    }
  });
});

describe('native complete outfit artwork',()=>{
  it('keeps all three garment colours independent in the web paint order and calibrated positions',()=>{
    const xml=renderNativeCombinationSvg(colours,'complete');
    const trousersStart=xml.indexOf('<g transform="translate(-80 245.11) scale(0.2)">');
    const upperStart=xml.indexOf('<g transform="translate(-80 -47.9425) scale(0.2)">');
    const shirtStart=xml.indexOf('<g transform="translate(-80 -66.9925) scale(0.2)">');
    expect(trousersStart).toBeGreaterThan(0);
    expect(upperStart).toBeGreaterThan(trousersStart);
    expect(shirtStart).toBeGreaterThan(upperStart);
    const fragments={trousers:xml.slice(trousersStart,upperStart),upper:xml.slice(upperStart,shirtStart),shirt:xml.slice(shirtStart)};
    for(const role of roles) {
      expect(paths(fragments[role])).toEqual(paths(NATIVE_GARMENT_TEMPLATES[role].innerXml));
      expect(fillCount(fragments[role],colours[role].hex)).toBe(tintCounts[role]-(role==='upper'?1:0));
      for(const other of roles.filter(value=>value!==role)) {
        if(role==='upper'&&other==='shirt')expect(fillCount(fragments[role],colours[other].hex)).toBe(1);
        else expect(fragments[role]).not.toContain(colours[other].hex);
      }
    }
    expect(fillCount(xml,'#000000')).toBe(1);
    expect(xml).toContain('<path d="m582 1476-157-0.023c15-16 26-31 35-50 31-66 41-144 50-216l19 123c10 49 23 103 53 144" fill="'+colours.shirt.hex+'"');
    expect(ids(xml)).toHaveLength(11);
    expect(new Set(ids(xml)).size).toBe(11);
    expect(references(xml).sort()).toEqual(ids(xml).sort());
  });

  it('clips the overflow and front shirt in root coordinates, keeping the collar and lapels visible',()=>{
    const xml=renderNativeCombinationSvg(colours,'complete');
    expect(xml).toContain('viewBox="0 0 240 635"');
    expect(xml).toContain('<clipPath id="complete-canvas" clipPathUnits="userSpaceOnUse"><rect x="0" y="0" width="240" height="635"/></clipPath>');
    expect(xml).toContain('<g clip-path="url(#complete-canvas)">\n<g transform="translate(-80 245.11) scale(0.2)">');
    expect(xml).toContain('<clipPath id="complete-shirt-window" clipPathUnits="userSpaceOnUse"><polygon points="102.6,9.8075 144.8,9.8075 149.2,21.0075 121.6,153.0075 101.6,21.0075"/></clipPath>');
    expect(xml).toContain('<g clip-path="url(#complete-shirt-window)">\n<g transform="translate(-80 -66.9925) scale(0.2)">');
  });

  it('is deterministic without mutating the selected colours and rejects invalid colours in every role',()=>{
    const before=JSON.stringify(colours);
    const rendered=renderNativeCombinationSvg(colours,'complete');
    expect(renderNativeCombinationSvg(colours,'complete')).toBe(rendered);
    expect(JSON.stringify(colours)).toBe(before);
    expect(rendered).not.toMatch(/__SWATCHWELL_|<image|<script|https?:[^" ]+\.(?:png|svg)/);
    for(const role of roles) {
      expect(()=>renderNativeCombinationSvg({...colours,[role]:{hex:'url(https://example.test)'}},'complete')).toThrow();
    }
    expect(()=>renderNativeCombinationSvg(colours,'" invalid')).toThrow();
    const other=renderNativeCombinationSvg(colours,'other');
    expect(ids(rendered).some(id=>ids(other).includes(id))).toBe(false);
  });
});

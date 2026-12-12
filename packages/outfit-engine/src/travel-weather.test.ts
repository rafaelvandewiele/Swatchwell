import {test} from 'vitest';
import assert from 'node:assert/strict';
import type {ClothingItem} from '@swatchwell/shared';
import {classifyTravelWeather,selectTravelOutfit,type TripInput,type TravelWeather} from './travel';

const examples: [string,TravelWeather][]=[
  ['8°C–24°C','mild'],['20°C to 32°C','warm'],['8 tot 24 °C','mild'],['20°C à 32°C','warm'],['20 °C bis 32 °C','warm'],
  ['50°F–86°F','mild'],['-8°C – -2°C','cold'],['24,5–28,5°C','warm'],['−15 °C','cold'],['+28 °C','warm'],
  ['heet','warm'],['heiß','warm'],['canicule','warm'],['ijzig','cold'],['gelé','cold'],['frostig','cold'],['gematigd','mild'],['doux','mild'],['mild','mild'],
  ['28°C, sunny','warm'],['12–18°C','mild'],['-3°C','cold'],['86°F','warm'],['koud','cold'],['','unknown'],['changeable','unknown'],
  ['1000°C','unknown'],['-90–40°C','unknown'],['10°C–86°F','unknown'],['cold and hot','unknown']
];
for(const [input,expected] of examples)test(JSON.stringify(input)+' -> '+expected,()=>assert.equal(classifyTravelWeather(input),expected));

const input:TripInput={destination:'Paris',startDate:'2027-03-27',endDate:'2027-03-27',tripType:'city',activities:['Sightseeing'],dressCode:'Smart casual',weather:''};
const item=(id:string,category:ClothingItem['category']):ClothingItem=>({id,name:id,category,color:'#aaccee'});
const base=[item('shirt','shirt'),item('pants','pants')];
const layered={id:'layered',items:[...base,item('sweater','sweater'),item('jacket','jacket')],score:90};
const simple={id:'simple',items:base,score:90};
test('range classification changes actual travel outfit preference',()=>{
  assert.equal(selectTravelOutfit([layered,simple],{...input,weather:'20°C bis 32°C'},'Sightseeing',[])?.id,'simple');
  assert.equal(selectTravelOutfit([layered,simple],{...input,weather:'-8°C – -2°C'},'Sightseeing',[])?.id,'layered');
});

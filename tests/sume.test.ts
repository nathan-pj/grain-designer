import test from 'node:test';
import assert from 'node:assert/strict';
import {sumePayload} from '../server/sume.js';
const model={id:'example',capabilities:{image_edit:true,qualities:['high'],aspect_ratios:['1:1']}};
const input={prompt:'Product photo',references:[],directory:'/tmp/job',sumeOptions:{quality:'high'}};
test('Sume validates model settings and reference support',()=>{
 assert.deepEqual(sumePayload(input,model,['https://example.com/image.png']),{model:'example',prompt:'Product photo',num_images:1,mode:'async',quality:'high',image_urls:['https://example.com/image.png']});
 assert.throws(()=>sumePayload({...input,sumeOptions:{quality:'max'}},model,[]));
 assert.throws(()=>sumePayload(input,{...model,capabilities:{image_edit:false}},['image']));
 assert.throws(()=>sumePayload(input,model,Array(17).fill('image')));
});

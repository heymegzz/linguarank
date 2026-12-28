import {test} from 'node:test'
import assert from 'node:assert/strict'
import {subset, summary,visibility,loss,type Run,type Block} from '../src/stats.ts'
const rows=[
  {intent_id:'one',language:'english',model:'a',brands:['X','Y']},
  {intent_id:'one',language:'hindi',model:'a',brands:['Y']},
  {intent_id:'one',language:'hinglish',model:'a',brands:['Z']},
  {intent_id:'two',language:'english',model:'a',brands:['Y']},
  {intent_id:'one',language:'english',model:'b',brands:['Z']}
] as Run[]
test('keep absences in matched groups',()=>{
  const match=subset(rows,{brand:'X',pair:'english-hindi'})
  assert.equal(match.length,2)
  assert.equal(visibility(match,'X').visibility,0.5)
  assert.equal(loss(match,'X','english','hindi').rate,1)
  assert.equal(subset(rows,{intent:'two',model:'b'}).length,0)
})
test('cluster by intent and suppress single intent intervals',()=>{
  const sample=[{id:'one',cross:0},{id:'one',cross:0},{id:'two',cross:1}] as Block[]
  assert.deepEqual(summary(sample,'cross'),{value:0.5,ci:null})
})

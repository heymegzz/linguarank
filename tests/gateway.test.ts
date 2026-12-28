import {test} from 'node:test'
import assert from 'node:assert/strict'
import {decode,validate,quota} from '../server/playground.mjs'
test('validate the only supported request shape',()=>{
  for(const q of [null,'ab','a'.repeat(301),'inject\nheader'])assert.throws(()=>validate({action:'recommend',query:q}))
  assert.throws(()=>validate({action:'recommend',query:'a laptop',model:'arbitrary'}))
  assert.throws(()=>validate({action:'chat',query:'a laptop'}))
  assert.equal(validate({action:'translate',query:'Camera phone'}).query,'Camera phone')
  assert.throws(()=>decode('recommend',{items:[]}))
  assert.throws(()=>decode('translate',{hindi:'Hello',hinglish:'India phone'}))
})
test('rolling IP and global quotas',()=>{
  const allow=quota()
  for(let i=0;i<6;i++)assert.ok(allow('a',0))
  assert.equal(allow('a',1),false)
  assert.ok(allow('a',61000))
  for(let i=0;i<73;i++)assert.ok(allow(i,62000))
  assert.equal(allow('b',64000),false)
  assert.ok(allow('b',86400000))
})

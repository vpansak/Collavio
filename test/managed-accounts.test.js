const test=require('node:test');
const assert=require('node:assert/strict');
const {validPassword,normalizeEmail,validateCreator,findCreatorLogin}=require('../managed-accounts');
const base={name:'Test Creator',instagram:'@creator.test',password:'long-password-123',confirmPassword:'long-password-123'};
test('creates a creator without email and normalizes Instagram',()=>{
  const result=validateCreator(base);
  assert.equal(result.email,null);
  assert.equal(result.handle,'creator.test');
  assert.equal(result.instagramUrl,'https://www.instagram.com/creator.test/');
  assert.equal(validateCreator({...base,email:' CREATOR@EXAMPLE.COM '}).email,'creator@example.com');
});
test('rejects invalid identity and passwords',()=>{
  assert.throws(()=>validateCreator({...base,instagram:'@admin'}));
  assert.throws(()=>validateCreator({...base,instagram:'https://instagram.com/p/abc'}));
  assert.throws(()=>validateCreator({...base,confirmPassword:'different'}));
  assert.throws(()=>validateCreator({...base,password:'short',confirmPassword:'short'}));
  assert.equal(validPassword('अ'.repeat(30)),false);
  assert.throws(()=>normalizeEmail('bad'));
});
test('login supports email and mapped Instagram',async()=>{
  const calls=[];
  const db={prepare(sql){return {get(value){calls.push({sql,value});return sql.includes('platform_settings')?{value:'creator-id'}:{id:'creator-id'}}}}};
  assert.equal((await findCreatorLogin(db,' CREATOR@EXAMPLE.COM ')).id,'creator-id');
  assert.equal((await findCreatorLogin(db,'@Creator.Test')).id,'creator-id');
  assert.equal(calls[0].value,'creator@example.com');
  assert.equal(calls[1].value,'managed-instagram:creator.test');
  assert.equal(calls[2].value,'creator-id');
  assert.equal(await findCreatorLogin(db,''),null);
});

const test=require('node:test');
const assert=require('node:assert/strict');
const {validPassword,normalizeEmail,validateCreator,findCreatorLogin}=require('../managed-accounts');
const base={name:'Test Creator',email:'creator@example.com',instagram:'@creator.test',password:'long-password-123'};
test('normalizes creator identity and keeps login name distinct from Instagram',()=>{
  const result=validateCreator({...base,username:'@login_name'});
  assert.equal(result.handle,'login_name');
  assert.equal(result.instagramUrl,'https://www.instagram.com/creator.test/');
  assert.equal(validateCreator(base).handle,'creator.test');
});
test('rejects invalid or reserved usernames and weak passwords',()=>{
  assert.throws(()=>validateCreator({...base,username:'admin'}));
  assert.throws(()=>validateCreator({...base,instagram:'https://instagram.com/p/abc'}));
  assert.throws(()=>validateCreator({...base,password:'short'}));
  assert.equal(validPassword('अ'.repeat(30)),false);
  assert.equal(validPassword('123456789012',12),true);
  assert.throws(()=>normalizeEmail('bad'));
});
test('login lookup separates email and creator handles',async()=>{
  const calls=[];
  const db={prepare(sql){return {get(value){calls.push({sql,value});return {id:'1'}}}}};
  assert.equal((await findCreatorLogin(db,' CREATOR@EXAMPLE.COM ')).id,'1');
  await findCreatorLogin(db,'@Creator.Test');
  assert.equal(calls[0].value,'creator@example.com');
  assert.equal(calls[1].value,'creator.test');
  assert.match(calls[0].sql,/role IN/);
  assert.match(calls[1].sql,/role='creator'/);
  assert.equal(await findCreatorLogin(db,''),null);
});

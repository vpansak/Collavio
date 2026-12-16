const {test}=require('node:test');
const assert=require('node:assert/strict');
const {PGlite}=require('@electric-sql/pglite');
const fs=require('node:fs');
const {parameters}=require('../database');
test('PostgreSQL migration supports users, sessions, creator search and OAuth identities',async()=>{
 const pg=new PGlite();
 try {
  await pg.exec(fs.readFileSync('migrations/001_initial.sql','utf8'));
  const query=(sql,values)=>pg.query(parameters(sql),values);
  await query('INSERT INTO users(id,name,email,password,role,status) VALUES(?,?,?,?,?,?)',['pg-creator','Test','pg@example.com',null,'creator','approved']);
  await query('INSERT INTO creator_profiles(id,handle,city,category,followers,views,rating,engagement,budget) VALUES(?,?,?,?,?,?,?,?,?)',['pg-creator','test','Mumbai','Food',10000,20000,4.5,5.2,5000]);
  assert.equal((await query('SELECT id FROM creator_profiles WHERE budget<=?',[10000])).rows.length,1);
  await query('INSERT INTO sessions VALUES(?,?,?)',['hash','pg-creator',Date.now()+600000]);
  assert.equal((await query('SELECT user_id FROM sessions WHERE token=? AND expires>?',['hash',Date.now()])).rows[0].user_id,'pg-creator');
  await query('INSERT INTO oauth_states VALUES(?,?,?,?,?,?,?)',['state','browser','verifier','nonce','creator',null,Date.now()+600000]);
  await query("INSERT INTO oauth_identities VALUES('google',?,?)",['subject','pg-creator']);
  assert.equal((await query("SELECT u.* FROM oauth_identities i JOIN users u ON u.id=i.user_id WHERE i.provider='google' AND i.subject=?",['subject'])).rows[0].name,'Test');
  await pg.exec(fs.readFileSync('migrations/001_initial.sql','utf8'));
 }finally{await pg.close()}
});

const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const cookies = require('cookie-parser');
const { DatabaseSync } = require('node:sqlite');
const { installGoogleAuth } = require('../google-auth');

test('Google OAuth enforces browser state, nonce, verified email and safe account linking', async () => {
  const previous = Object.fromEntries(['GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','GOOGLE_REDIRECT_URI'].map(k=>[k,process.env[k]]));
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE users(id TEXT PRIMARY KEY,name TEXT,email TEXT UNIQUE,password TEXT,role TEXT,status TEXT,details TEXT);
  CREATE TABLE creator_profiles(id TEXT,handle TEXT,city TEXT,category TEXT,followers INTEGER,views INTEGER,rating REAL,engagement REAL,about TEXT);
  CREATE TABLE business_profiles(id TEXT,category TEXT,city TEXT,address TEXT);
  CREATE TABLE notifications(id TEXT,user_id TEXT,message TEXT);`);
  let claims, signedIn = null, verifiedCalls=0;
  class FakeGoogle {
    generateAuthUrl(options) { return 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams(options); }
    async getToken(options) { assert.ok(options.codeVerifier); return {tokens:{id_token:'signed-token'}}; }
    async verifyIdToken(options) { verifiedCalls++; assert.equal(options.audience,'test-client'); return {getPayload:()=>claims}; }
  }
  const app=express(); app.use(cookies());
  app.use((req,res,next)=>{if(signedIn)req.user=db.prepare('SELECT * FROM users WHERE id=?').get(signedIn);next()});
  await installGoogleAuth(app,{exec:sql=>db.exec(sql),prepare:sql=>db.prepare(sql),transaction:async fn=>{db.exec('BEGIN');try{const r=await fn();db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}},{createSession:(req,res,uid)=>res.cookie('session',uid),OAuthClient:FakeGoogle});
  const server=app.listen(0,'127.0.0.1'); await new Promise(r=>server.once('listening',r));
  const base='http://127.0.0.1:'+server.address().port;
  const get=(path,cookie)=>fetch(base+path,{redirect:'manual',headers:cookie?{cookie}:{}});
  try {
    delete process.env.GOOGLE_CLIENT_ID;
    assert.deepEqual(await (await get('/api/auth/providers')).json(),{google:false});
    assert.equal((await get('/api/auth/google?role=creator')).headers.get('location'),'/#auth-error=not-configured');
    process.env.GOOGLE_CLIENT_ID='test-client';process.env.GOOGLE_CLIENT_SECRET='test-secret';process.env.GOOGLE_REDIRECT_URI='http://localhost:3000/api/auth/google/callback';
    assert.equal((await get('/api/auth/google?role=invalid')).status,400);
    assert.equal((await get('/api/auth/google?role=brand&intent=signup')).status,400);
    const begin=async(role='creator',intent='')=>{const r=await get('/api/auth/google?role='+role+(intent?'&intent='+intent:''));const url=new URL(r.headers.get('location'));assert.equal(url.searchParams.get('code_challenge_method'),'S256');assert.ok(url.searchParams.get('code_challenge'));return {state:url.searchParams.get('state'),nonce:url.searchParams.get('nonce'),cookie:r.headers.get('set-cookie').split(';')[0]}};
    const finish=(s,cookie=s.cookie)=>get('/api/auth/google/callback?code=test&state='+s.state,cookie);
    let s=await begin();assert.equal((await finish(s,'wrong=value')).headers.get('location'),'/#auth-error=invalid-state');assert.equal(verifiedCalls,0);
    claims={sub:'google-1',email:'creator@example.com',email_verified:true,name:'Google Creator',nonce:s.nonce};
    let response=await finish(s);assert.equal(response.headers.get('location'),'/#onboarding');assert.ok(response.headers.get('set-cookie').includes('session='));
    const creator=db.prepare('SELECT * FROM users WHERE email=?').get(claims.email);assert.equal(creator.role,'creator');assert.equal(creator.status,'approved');assert.equal(creator.password,null);assert.equal(db.prepare('SELECT COUNT(*) n FROM creator_profiles').get().n,1);
    assert.equal((await finish(s)).headers.get('location'),'/#auth-error=invalid-state');
    s=await begin('brand');claims.nonce=s.nonce;assert.equal((await finish(s)).headers.get('location'),'/#onboarding');assert.equal(db.prepare('SELECT role FROM users WHERE id=?').get(creator.id).role,'creator');
    db.prepare("UPDATE users SET status='pending' WHERE id=?").run(creator.id);
    db.prepare('INSERT INTO notifications VALUES(?,?,?)').run('old-review',creator.id,'Your ID is under review. Posting becomes available after admin approval.');
    s=await begin();claims.nonce=s.nonce;assert.equal((await finish(s)).headers.get('location'),'/#onboarding');
    assert.equal(db.prepare('SELECT status FROM users WHERE id=?').get(creator.id).status,'approved');
    assert.equal(db.prepare("SELECT COUNT(*) n FROM notifications WHERE id='old-review'").get().n,0);
    s=await begin('brand');claims={sub:'google-brand',email:'brand@example.com',email_verified:true,name:'Google Brand',nonce:s.nonce};
    assert.equal((await finish(s)).headers.get('location'),'/#onboarding');
    assert.equal(db.prepare('SELECT status FROM users WHERE email=?').get(claims.email).status,'approved');
    assert.equal(db.prepare('SELECT COUNT(*) n FROM business_profiles').get().n,1);
    db.prepare("UPDATE users SET details='{}' WHERE email=?").run(claims.email);s=await begin('brand');claims.nonce=s.nonce;assert.equal((await finish(s)).headers.get('location'),'/#dashboard');

    s=await begin('creator','signup');claims={sub:'new-google-only',email:'new-google-only@example.com',email_verified:true,name:'New Creator',nonce:s.nonce};assert.equal((await finish(s)).headers.get('location'),'/#onboarding');assert.equal(db.prepare("SELECT role FROM users WHERE email='new-google-only@example.com'").get().role,'creator');
    db.prepare("UPDATE users SET details='{}' WHERE email='new-google-only@example.com'").run();s=await begin('creator','login');claims.nonce=s.nonce;assert.equal((await finish(s)).headers.get('location'),'/#dashboard');
    s=await begin('creator','signup');claims={sub:'google-1',email:'creator@example.com',email_verified:true,nonce:s.nonce};assert.equal((await finish(s)).headers.get('location'),'/#auth-error=registered-creator');
    s=await begin('creator','signup');claims={sub:'google-brand',email:'brand@example.com',email_verified:true,nonce:s.nonce};assert.equal((await finish(s)).headers.get('location'),'/#auth-error=registered-business');
    s=await begin('creator','login');claims.nonce=s.nonce;assert.equal((await finish(s)).headers.get('location'),'/#auth-error=business-account');
    db.prepare("INSERT INTO users VALUES('google-only-local','Local Creator','google-only@example.com','hash','creator','approved','{}')").run();
    s=await begin('creator','login');claims={sub:'google-only-subject',email:'google-only@example.com',email_verified:true,nonce:s.nonce};assert.equal((await finish(s)).headers.get('location'),'/#dashboard');assert.equal(db.prepare("SELECT user_id FROM oauth_identities WHERE subject='google-only-subject'").get().user_id,'google-only-local');
    db.prepare("INSERT INTO users VALUES('admin-owner','Admin','admin-owner@example.com',NULL,'admin','approved','{}')").run();
    db.prepare("INSERT INTO oauth_identities VALUES('google','admin-owner-subject','admin-owner')").run();
    signedIn='admin-owner';s=await begin('creator','login');claims={sub:'admin-owner-subject',email:'admin-owner@example.com',email_verified:true,name:'Creator Owner',nonce:s.nonce};assert.equal((await finish(s)).headers.get('location'),'/#onboarding');assert.equal(db.prepare("SELECT role FROM users WHERE id='admin-owner'").get().role,'creator');assert.ok(db.prepare("SELECT id FROM creator_profiles WHERE id='admin-owner'").get());signedIn=null;
    s=await begin();claims={sub:'unverified',email:'unverified@example.com',email_verified:false,nonce:s.nonce};assert.equal((await finish(s)).headers.get('location'),'/#auth-error=invalid-response');
    s=await begin();claims={sub:'nonce-mismatch',email:'x@example.com',email_verified:true,nonce:'wrong'};assert.equal((await finish(s)).headers.get('location'),'/#auth-error=invalid-response');
    db.prepare("INSERT INTO users VALUES('local','Local','local@example.com','hash','brand','approved','{}')").run();
    s=await begin();claims={sub:'google-local',email:'local@example.com',email_verified:true,nonce:s.nonce};assert.equal((await finish(s)).headers.get('location'),'/#auth-error=account-exists');
    signedIn='local';s=await begin();claims.nonce=s.nonce;assert.equal((await finish(s)).headers.get('location'),'/#dashboard');assert.equal(db.prepare("SELECT user_id FROM oauth_identities WHERE subject='google-local'").get().user_id,'local');
    signedIn=null;db.prepare("UPDATE users SET status='blocked' WHERE id='local'").run();s=await begin();claims.nonce=s.nonce;assert.equal((await finish(s)).headers.get('location'),'/#auth-error=inactive-account');
    signedIn='local';const independentAdmin=await get('/api/auth/google?role=admin');assert.equal(independentAdmin.status,302);assert.ok(independentAdmin.headers.get('location').startsWith('https://accounts.google.com/'));
  } finally {server.closeAllConnections();await new Promise(r=>server.close(r));db.close();for(const [k,v] of Object.entries(previous)){if(v===undefined)delete process.env[k];else process.env[k]=v}}
});

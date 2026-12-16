const {test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {DatabaseSync}=require('node:sqlite'),express=require('express'),cookies=require('cookie-parser');
const {installGoogleAuth}=require('../google-auth');const {scopedUser,saveAdminScope,scopeKey,isAdminEmail}=require('../admin-access');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
test('admin Google gate requires verified allowed email and a dedicated unexpired session scope',async()=>{
 const envKeys=['GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','GOOGLE_REDIRECT_URI'];const old=Object.fromEntries(envKeys.map(k=>[k,process.env[k]]));
 const raw=new DatabaseSync(':memory:');raw.exec("CREATE TABLE users(id TEXT PRIMARY KEY,name TEXT,email TEXT UNIQUE,password TEXT,role TEXT,status TEXT,details TEXT);CREATE TABLE platform_settings(key TEXT PRIMARY KEY,value TEXT);CREATE TABLE sessions(token TEXT PRIMARY KEY,user_id TEXT,expires INTEGER);");
 const db={exec:s=>raw.exec(s),prepare:s=>raw.prepare(s),transaction:async fn=>{raw.exec('BEGIN');try{const v=await fn();raw.exec('COMMIT');return v}catch(e){raw.exec('ROLLBACK');throw e}}};
 const allowed=new Set(['approved-admin@example.com','new-admin@example.com']);const allows=email=>allowed.has(String(email).toLowerCase());let claims;
 raw.prepare("INSERT INTO users VALUES('owner','Existing Creator','approved-admin@example.com','hash','creator','approved','{}')").run();
 class FakeGoogle {generateAuthUrl(options){return 'https://accounts.google.com/o/oauth2/v2/auth?'+new URLSearchParams(options)}async getToken(){return {tokens:{id_token:'signed-token'}}}async verifyIdToken(){return {getPayload:()=>claims}}}
 const app=express();app.use(cookies());app.use(async(req,res,next)=>{if(req.cookies.session){const s=raw.prepare('SELECT user_id FROM sessions WHERE token=? AND expires>?').get(hash(req.cookies.session),Date.now());if(s){const u=raw.prepare('SELECT id,email,role,status FROM users WHERE id=?').get(s.user_id);req.user=await scopedUser(db,u,hash(req.cookies.session),{allows})}}next()});
 await installGoogleAuth(app,db,{OAuthClient:FakeGoogle,adminEmailAllowed:allows,createSession:async(req,res,id,options={})=>{const token=crypto.randomBytes(20).toString('hex'),expires=Date.now()+60000;raw.prepare('INSERT INTO sessions VALUES(?,?,?)').run(hash(token),id,expires);if(options.adminIdentity)await saveAdminScope(db,hash(token),id,options.adminIdentity,expires,{allows});res.cookie('session',token)}});
 app.get('/admin-probe',(req,res)=>!req.user?res.sendStatus(401):req.user.role!=='admin'?res.sendStatus(403):res.json({ok:true}));
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base='http://127.0.0.1:'+server.address().port;const get=(path,cookie)=>fetch(base+path,{redirect:'manual',headers:cookie?{cookie}:{}});
 try{
  process.env.GOOGLE_CLIENT_ID='test-client';process.env.GOOGLE_CLIENT_SECRET='test-secret';process.env.GOOGLE_REDIRECT_URI='http://localhost:3000/api/auth/google/callback';
  const begin=async()=>{const r=await get('/api/auth/google?role=admin');const url=new URL(r.headers.get('location'));return {state:url.searchParams.get('state'),nonce:url.searchParams.get('nonce'),cookie:r.headers.get('set-cookie').split(';')[0]}};
  const finish=s=>get('/api/auth/google/callback?code=test&state='+s.state,s.cookie);
  let s=await begin();claims={sub:'other',email:'other@example.com',email_verified:true,nonce:s.nonce};let r=await finish(s);assert.equal(r.headers.get('location'),'/#admin-error=not-registered');assert.equal(raw.prepare('SELECT count(*) n FROM users').get().n,1);assert.ok(!r.headers.get('set-cookie').includes('session='));
  s=await begin();claims={sub:'owner-google',email:'approved-admin@example.com',email_verified:false,nonce:s.nonce};assert.match((await finish(s)).headers.get('location'),/invalid-response/);
  s=await begin();claims={sub:'owner-google',email:'approved-admin@example.com',email_verified:true,nonce:s.nonce};r=await finish(s);assert.equal(r.headers.get('location'),'/#admin');const cookie=r.headers.getSetCookie().find(x=>x.startsWith('session=')).split(';')[0];assert.equal((await get('/admin-probe',cookie)).status,200);assert.equal(raw.prepare("SELECT role FROM users WHERE id='owner'").get().role,'creator');
  assert.match((await finish(s)).headers.get('location'),/invalid-state/);
  allowed.delete('approved-admin@example.com');assert.equal((await get('/admin-probe',cookie)).status,403);allowed.add('approved-admin@example.com');
  const token=cookie.split('=')[1];const key=scopeKey(hash(token));const proof=JSON.parse(raw.prepare('SELECT value FROM platform_settings WHERE key=?').get(key).value);raw.prepare('UPDATE platform_settings SET value=? WHERE key=?').run(JSON.stringify({...proof,expires:0}),key);assert.equal((await get('/admin-probe',cookie)).status,403);
  s=await begin();claims={sub:'new-admin-google',email:'new-admin@example.com',email_verified:true,nonce:s.nonce};r=await finish(s);assert.equal(r.headers.get('location'),'/#admin');const created=raw.prepare("SELECT id,role FROM users WHERE email='new-admin@example.com'").get();assert.equal(created.role,'admin');
  const plainToken='unscoped-admin-token';raw.prepare('INSERT INTO sessions VALUES(?,?,?)').run(hash(plainToken),created.id,Date.now()+60000);assert.equal((await get('/admin-probe','session='+plainToken)).status,403);
  assert.equal(isAdminEmail('unregistered-admin@example.com'),false);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));raw.close();for(const[k,v]of Object.entries(old))v===undefined?delete process.env[k]:process.env[k]=v}
});

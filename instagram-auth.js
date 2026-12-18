const crypto=require('node:crypto');
const hash=value=>crypto.createHash('sha256').update(value).digest('hex');
function instagramConfig(){
 const {META_APP_ID:clientId,META_APP_SECRET:clientSecret,META_INSTAGRAM_CONFIG_ID:configId,INSTAGRAM_REDIRECT_URI:redirectUri,INSTAGRAM_UNIFIED_ENABLED:enabled}=process.env;
 if(enabled!=='true'||!clientId||!clientSecret||!configId||!redirectUri)return null;
 try{const url=new URL(redirectUri);if(url.pathname!=='/api/auth/instagram/callback'||url.search||url.hash||(url.protocol!=='https:'&&!(url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname))))return null;}catch{return null}
 return {clientId,clientSecret,configId,redirectUri};
}
function installInstagramAuth(app,db,{createSession,auth}){
 const fail=(res,code)=>res.redirect('/#auth-error=instagram-'+code);
 async function start(res,settings,linkId=null){
  const state=crypto.randomBytes(32).toString('base64url'),browser=crypto.randomBytes(32).toString('base64url');
  await db.prepare('DELETE FROM oauth_states WHERE expires < ?').run(Date.now());
  await db.prepare('INSERT INTO oauth_states VALUES(?,?,?,?,?,?,?)').run(hash(state),hash(browser),'','',linkId?'instagram:link':'instagram:login',linkId,Date.now()+600000);
  res.cookie('instagram_oauth',browser,{httpOnly:true,secure:settings.redirectUri.startsWith('https:'),sameSite:'lax',path:'/api/auth/instagram',maxAge:600000});
  const url=new URL('https://www.facebook.com/dialog/oauth');
  url.search=new URLSearchParams({client_id:settings.clientId,redirect_uri:settings.redirectUri,response_type:'code',config_id:settings.configId,prompt:'login',state}).toString();
  return url.href;
 }
 app.get('/api/auth/instagram',(req,res)=>{
  const settings=instagramConfig();if(!settings)return fail(res,'not-configured');
  return start(res,settings).then(url=>res.redirect(url)).catch(()=>fail(res,'failed'));
 });
 app.post('/api/auth/instagram/link',auth(['creator']),async(req,res)=>{
  const settings=instagramConfig();if(!settings)return res.status(503).json({error:'Instagram sign-in is not configured.'});
  if(req.get('origin')!==new URL(settings.redirectUri).origin)return res.sendStatus(403);
  res.json({url:await start(res,settings,req.user.id)});
 });
 app.get('/api/auth/instagram/callback',async(req,res)=>{
  res.set('Cache-Control','no-store');const settings=instagramConfig();if(!settings)return fail(res,'not-configured');
  const browser=req.cookies.instagram_oauth;res.clearCookie('instagram_oauth',{path:'/api/auth/instagram'});
  if(typeof req.query.state!=='string'||!browser)return fail(res,'failed');
  const state=await db.prepare('SELECT * FROM oauth_states WHERE state_hash=?').get(hash(req.query.state));
  if(!state||!['instagram:login','instagram:link'].includes(state.role)||state.expires<Date.now()||state.browser_hash!==hash(browser))return fail(res,'failed');
  await db.prepare('DELETE FROM oauth_states WHERE state_hash=?').run(state.state_hash);
  if(req.query.error||typeof req.query.code!=='string')return fail(res,'cancelled');
  try{
   const exchange=new URL('https://graph.facebook.com/v27.0/oauth/access_token');
   exchange.search=new URLSearchParams({client_id:settings.clientId,client_secret:settings.clientSecret,code:req.query.code,redirect_uri:settings.redirectUri}).toString();
   const tokenResponse=await fetch(exchange,{signal:AbortSignal.timeout(15000)});
   const token=await tokenResponse.json();if(!tokenResponse.ok||!token.access_token)return fail(res,'failed');
   const accountsUrl=new URL('https://graph.facebook.com/v27.0/me/assigned_instagram_accounts');
   accountsUrl.searchParams.set('fields','id,username');accountsUrl.searchParams.set('limit','2');
   const response=await fetch(accountsUrl,{headers:{Authorization:'Bearer '+token.access_token},signal:AbortSignal.timeout(15000)});
   const result=await response.json();
   if(!response.ok||!Array.isArray(result.data)||result.data.length!==1||result.paging?.next)return fail(res,'account-selection');
   const profile=result.data[0],rawId=String(profile.id||''),subject='unified:'+rawId,handle=String(profile.username||'').toLowerCase();
   if(!/^\d+$/.test(rawId)||!/^[a-z0-9._]{1,30}$/.test(handle))return fail(res,'failed');
   let uid;
   await db.transaction(async()=>{
    if(db.dialect==='postgres')await db.exec('SELECT pg_advisory_xact_lock(74103821)');
    const linked=await db.prepare("SELECT user_id FROM oauth_identities WHERE provider='instagram' AND subject=?").get(subject);
    const target=state.role==='instagram:link'?state.link_user_id:linked?.user_id;
    if(state.role==='instagram:link'&&(!req.user||req.user.id!==target||req.user.role!=='creator'))throw Error('conflict');
    if(linked&&linked.user_id!==target)throw Error('conflict');
    if(target){
     const user=await db.prepare("SELECT * FROM users WHERE id=? AND role='creator'").get(target);
     if(!user||['blocked','rejected'].includes(user.status))throw Error('conflict');
     const other=await db.prepare("SELECT subject FROM oauth_identities WHERE provider='instagram' AND user_id=?").get(target);
     if(other&&other.subject!==subject)throw Error('conflict');
     uid=target;
     const details={...JSON.parse(user.details||'{}'),verifiedInstagramUsername:handle,instagramUrl:'https://www.instagram.com/'+handle+'/'};
     await db.prepare('UPDATE users SET details=? WHERE id=?').run(JSON.stringify(details),uid);
    }else{
     const owner=await require('./influencer-management').instagramOwner(db,handle);
     const profileOwner=await db.prepare('SELECT id FROM creator_profiles WHERE lower(handle)=?').get(handle);
     if(owner||profileOwner)throw Error('existing');
     uid=crypto.randomUUID();
     await db.prepare("INSERT INTO users(id,name,email,password,role,status,details) VALUES(?,?,NULL,NULL,'creator','approved',?)").run(uid,handle,JSON.stringify({authProvider:'instagram',verifiedInstagramUsername:handle,instagramUrl:'https://www.instagram.com/'+handle+'/',onboardingRequired:true}));
     await db.prepare("INSERT INTO creator_profiles(id,handle,city,category,followers,views,rating,engagement,about) VALUES(?,?,'','Lifestyle',0,0,0,0,'')").run(uid,handle);
     await db.prepare('INSERT INTO platform_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run('managed-instagram:'+handle,uid);
    }
    if(!linked)await db.prepare("INSERT INTO oauth_identities VALUES('instagram',?,?)").run(subject,uid);
   });
   if(state.role==='instagram:link')return res.redirect('/#dashboard');
   const user=await db.prepare('SELECT details FROM users WHERE id=?').get(uid);
   await createSession(req,res,uid);
   return res.redirect(JSON.parse(user.details||'{}').onboardingRequired?'/'+'#onboarding':'/'+'#dashboard');
  }catch(error){return fail(res,error.message==='existing'?'existing':'conflict')}
 });
}
module.exports={instagramConfig,installInstagramAuth};

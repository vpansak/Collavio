const crypto=require('node:crypto');
const {isAdminEmail,scopeKey}=require('./admin-access');
const {instagramProfile,profileUsername}=require('./instagram-profile');
const {videoEmbed}=require('./post-links');
const instagramKey=handle=>'managed-instagram:'+handle.toLowerCase();
const parse=value=>{try{return JSON.parse(value||'{}')}catch{return {}}};
async function instagramOwner(db,handle){
 const row=await db.prepare('SELECT value FROM platform_settings WHERE key=?').get(instagramKey(handle));
 return row?.value||null;
}
async function reserveInstagram(db,handle,id){
 const owner=await instagramOwner(db,handle);
 const profile=await db.prepare('SELECT id FROM creator_profiles WHERE lower(handle)=? AND id<>?').get(handle,id);
 if((owner&&owner!==id)||profile)throw Error('That Instagram ID is already in use.');
 await db.prepare('INSERT INTO platform_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(instagramKey(handle),id);
}
async function lockNames(db){if(db.dialect==='postgres')await db.exec('SELECT pg_advisory_xact_lock(74103821)')}
function installInfluencerManagement(app,db,auth,{validateCreator,validPassword,normalizeEmail,bcrypt}){
 const fail=(res,error)=>res.status(400).json({error:error.message});
 const getCreator=async id=>await db.prepare("SELECT u.*,c.handle FROM users u JOIN creator_profiles c ON c.id=u.id WHERE u.id=? AND u.role='creator'").get(id);
 app.post('/api/admin/creators',auth(['admin']),async(req,res)=>{
  let data;try{data=validateCreator(req.body)}catch(error){return fail(res,error)}
  const passwordHash=await bcrypt.hash(data.password,12),id=crypto.randomUUID();
  try{await db.transaction(async()=>{
   await lockNames(db);
   if(data.email&&await db.prepare('SELECT id FROM users WHERE lower(email)=?').get(data.email))throw Error('An account already exists with this email.');
   await reserveInstagram(db,data.handle,id);
   const details={authProvider:'password',emailVerified:false,managedByAdmin:true,onboardingRequired:false,onboardingCompleted:true,username:data.handle,instagramUrl:data.instagramUrl,contactEmail:data.email||'',phone:data.phone};
   await db.prepare("INSERT INTO users(id,name,email,password,role,status,details) VALUES(?,?,?,?,'creator','approved',?)").run(id,data.name,data.email,passwordHash,JSON.stringify(details));
   await db.prepare("INSERT INTO creator_profiles(id,handle,city,category,followers,views,rating,engagement,about) VALUES(?,?,'','Lifestyle',0,0,0,0,'')").run(id,data.handle);
  })}catch(error){if(error.code==='23505')return fail(res,Error('Email or Instagram ID already exists.'));return fail(res,error)}
  res.status(201).json({ok:true,id,username:data.handle,bioPath:'/'+encodeURIComponent(data.handle)});
 });
 app.patch('/api/admin/creators/:id',auth(['admin']),async(req,res)=>{
  const id=req.params.id,user=await getCreator(id);if(!user)return res.sendStatus(404);
  const b=req.body;let name,email,instagram,phone,passwordHash;
  try{
   name=String(b.name||'').trim();if(!name||name.length>120)throw Error('Enter a valid name.');
   email=String(b.email||'').trim()?normalizeEmail(b.email):null;
   if(isAdminEmail(user.email)||(email&&isAdminEmail(email)))throw Error('Administrative account credentials cannot be edited here.');
   instagram=instagramProfile(b.instagram);profileUsername('',instagram.handle);
   phone=String(b.phone||'').trim();if(phone&&!/^\+?[\d\s()-]{7,25}$/.test(phone))throw Error('Enter a valid mobile number.');
   if(b.password){if(!validPassword(b.password)||b.password!==b.confirmPassword)throw Error('Enter matching passwords of at least 10 characters.');passwordHash=await bcrypt.hash(b.password,12)}
  }catch(error){return fail(res,error)}
  try{await db.transaction(async()=>{
   await lockNames(db);
   if(email&&await db.prepare('SELECT id FROM users WHERE lower(email)=? AND id<>?').get(email,id))throw Error('An account already exists with this email.');
   await reserveInstagram(db,instagram.handle,id);
   const details=parse(user.details),oldInstagram=(()=>{try{return instagramProfile(details.instagramUrl).handle}catch{return ''}})();
   if(oldInstagram&&oldInstagram!==instagram.handle){
    const oldKey=instagramKey(oldInstagram);
    await db.prepare('DELETE FROM platform_settings WHERE key=? AND value=?').run(oldKey,id);
   }
   details.instagramUrl=instagram.instagramUrl;details.phone=phone;
   details.whatsapp=String(b.whatsapp||'').trim().slice(0,25);
   details.city=String(b.city||'').trim().slice(0,120);
   details.about=String(b.about||'').trim().slice(0,2000);details.contactEmail=email||'';if(email!==(user.email||null))details.emailVerified=false;
   if(email!==(user.email||null)){
    await db.prepare("DELETE FROM oauth_identities WHERE provider='google' AND user_id=?").run(id);
    await revokeCreatorSessions(db,id);
   }
   if(passwordHash)await revokeCreatorSessions(db,id);
   await db.prepare('UPDATE users SET name=?,email=?,password=?,details=? WHERE id=?').run(name,email,passwordHash||user.password,JSON.stringify(details),id);
   await db.prepare('UPDATE creator_profiles SET city=?,category=?,about=? WHERE id=?').run(details.city,String(b.category||'Lifestyle').trim().slice(0,80)||'Lifestyle',details.about,id);
  })}catch(error){return fail(res,error)}
  res.json({ok:true});
 });
 app.get('/api/admin/creators/:id/posts',auth(['admin']),async(req,res)=>{
  if(!await getCreator(req.params.id))return res.sendStatus(404);
  const posts=await db.prepare('SELECT id,url,type FROM portfolio_items WHERE creator_id=? ORDER BY id DESC').all(req.params.id);
  res.json(posts);
 });
 app.post('/api/admin/creators/:id/posts',auth(['admin']),async(req,res)=>{
  if(!await getCreator(req.params.id))return res.sendStatus(404);
  const {platform,url}=req.body;try{videoEmbed(platform,url)}catch(error){return fail(res,error)}
  const id=String(Date.now()).padStart(16,'0')+'-'+crypto.randomUUID();
  await db.prepare('INSERT INTO portfolio_items VALUES(?,?,?,?)').run(id,req.params.id,url,platform);
  res.status(201).json({ok:true,id});
 });
 app.delete('/api/admin/creators/:id/posts/:postId',auth(['admin']),async(req,res)=>{
  const result=await db.prepare('DELETE FROM portfolio_items WHERE id=? AND creator_id=?').run(req.params.postId,req.params.id);
  if(!result.changes)return res.sendStatus(404);
  res.json({ok:true});
 });
}
async function revokeCreatorSessions(db,id){
 const sessions=await db.prepare('SELECT token FROM sessions WHERE user_id=?').all(id);
 for(const s of sessions){
  if(await db.prepare('SELECT value FROM platform_settings WHERE key=?').get(scopeKey(s.token)))continue;
  await db.prepare('DELETE FROM sessions WHERE token=?').run(s.token);
 }
}
module.exports={instagramOwner,reserveInstagram,lockNames,instagramKey,installInfluencerManagement};

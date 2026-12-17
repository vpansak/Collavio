const crypto = require('node:crypto');
const {isAdminEmail} = require('./admin-access');
const {instagramProfile,profileUsername} = require('./instagram-profile');
const {issueSession} = require('./session-access');

function validPassword(value,minimum=10) {
  return typeof value==='string' && value.length>=minimum && Buffer.byteLength(value,'utf8')<=72;
}
function normalizeEmail(value) {
  const email=typeof value==='string'?value.trim().toLowerCase():'';
  if(email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)||email.split('@').length!==2)throw Error('Enter a valid email address.');
  return email;
}
function validateCreator(input={}) {
  const name=typeof input.name==='string'?input.name.trim():'';
  if(!name||name.length>120)throw Error('Enter a full name of up to 120 characters.');
  const email=String(input.email||'').trim()?normalizeEmail(input.email):null;
  if(email&&isAdminEmail(email))throw Error('This email is reserved for administrative access.');
  const instagram=instagramProfile(input.instagram);
  const {handle,username}=profileUsername('',instagram.handle);
  const phone=String(input.phone||'').trim();
  if(phone&&!/^\+?[\d\s()-]{7,25}$/.test(phone))throw Error('Enter a valid mobile number.');
  if(input.password!==input.confirmPassword)throw Error('Passwords do not match.');
  if(!validPassword(input.password))throw Error('Use a password of at least 10 characters and at most 72 UTF-8 bytes.');
  return {name,email,handle,username,phone,instagramUrl:instagram.instagramUrl,password:input.password};
}
async function findCreatorLogin(db,identifier) {
  if(typeof identifier!=='string')return null;
  const key=identifier.trim().toLowerCase();
  if(!key||key.length>254)return null;
  if(key.includes('@')&&!key.startsWith('@'))return await db.prepare("SELECT * FROM users WHERE lower(email)=? AND role IN ('creator','brand')").get(key);
  const handle=key.replace(/^@/,'');
  const mapped=await require('./influencer-management').instagramOwner(db,handle);
  if(mapped)return await db.prepare("SELECT * FROM users WHERE id=? AND role='creator'").get(mapped);
  return await db.prepare("SELECT u.* FROM users u JOIN creator_profiles c ON c.id=u.id WHERE lower(c.handle)=? AND u.role='creator'").get(handle);
}
function installManagedAccounts(app,db,auth) {
  const bcrypt=require('bcryptjs');
  const {rateLimit}=require('express-rate-limit');
  const loginLimit=rateLimit({windowMs:15*60*1000,limit:15,standardHeaders:'draft-7',legacyHeaders:false,message:{error:'Too many login attempts. Try again later.'}});
  const secure=process.env.NODE_ENV==='production'||!!process.env.VERCEL;
  require('./influencer-management').installInfluencerManagement(app,db,auth,{validateCreator,validPassword,normalizeEmail,bcrypt});
  const passwordKey=id=>'admin-password:'+id;
  app.post('/api/admin/password',auth(['admin']),async(req,res)=>{
    if(!isAdminEmail(req.user.email))return res.sendStatus(403);
    if(!validPassword(req.body.password,12))return res.status(400).json({error:'Use at least 12 characters and at most 72 UTF-8 bytes.'});
    const hash=await bcrypt.hash(req.body.password,12);
    await db.prepare("INSERT INTO platform_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(passwordKey(req.user.id),hash);
    res.json({ok:true});
  });
  app.post('/api/admin/login',loginLimit,async(req,res)=>{
    let email;try{email=normalizeEmail(req.body.email)}catch{return res.status(401).json({error:'Email or password is incorrect.'})}
    const password=req.body.password;
    if(!isAdminEmail(email)||typeof password!=='string'||Buffer.byteLength(password,'utf8')>72)return res.status(401).json({error:'Email or password is incorrect.'});
    const user=await db.prepare('SELECT id,email,status FROM users WHERE lower(email)=?').get(email);
    const row=user&&await db.prepare('SELECT value FROM platform_settings WHERE key=?').get(passwordKey(user.id));
    if(!user||['blocked','rejected'].includes(user.status)||!row||!(await bcrypt.compare(password,row.value)))return res.status(401).json({error:'Email or password is incorrect.'});
    await issueSession(db,req,res,user.id,{adminIdentity:{email:user.email,subject:'password:'+user.id},secure});
    res.json({ok:true});
  });
}
module.exports={validPassword,normalizeEmail,validateCreator,findCreatorLogin,installManagedAccounts};

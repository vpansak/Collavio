const crypto = require('node:crypto');
const {isAdminEmail} = require('./admin-access');
const {instagramProfile,profileUsername} = require('./instagram-profile');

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
  require('./influencer-management').installInfluencerManagement(app,db,auth,{validateCreator,validPassword,normalizeEmail,bcrypt});

}
module.exports={validPassword,normalizeEmail,validateCreator,findCreatorLogin,installManagedAccounts};

const crypto=require('node:crypto');
// Approved addresses are represented by exact normalized-email hashes, server-side only.
const approvedHashes=new Set(['e0ba8bb3750c643667b4291a3d73d0a962e45ba8a6a1626793ccc60cb115c14f','cf0004c70d563589fb42e1f7cca8b15fdfeb2f231a00985d81b665b78a03952b','fb95f09bce50c7b940acff7adda80037524df625a693cccdd389b1dd4f39a3ac']);
const normalize=email=>String(email||'').trim().toLowerCase();
const isAdminEmail=email=>approvedHashes.has(crypto.createHash('sha256').update(normalize(email)).digest('hex'));
const scopeKey=hash=>'admin-session:'+hash;
async function saveAdminScope(db,hash,userId,identity,expires,{allows=isAdminEmail}={}) {
 if(!allows(identity.email)||!identity.subject)throw Error('Admin not registered');
 await db.prepare('INSERT INTO platform_settings(key,value) VALUES(?,?)').run(scopeKey(hash),JSON.stringify({userId,email:normalize(identity.email),subject:identity.subject,expires}));
}
async function scopedUser(db,user,hash,{demo=false,allows=isAdminEmail}={}) {
 let verified=false;
 const row=await db.prepare('SELECT value FROM platform_settings WHERE key=?').get(scopeKey(hash));
 if(row){try{const proof=JSON.parse(row.value);verified=proof.userId===user.id && proof.email===normalize(user.email) && allows(proof.email) && typeof proof.subject==='string' && !!proof.subject && !proof.subject.startsWith('password:') && proof.expires>Date.now()}catch{}}
 const access=verified || (demo&&user.role==='admin');
 return {...user,accountRole:user.role,adminAccess:access,adminEligible:allows(user.email),role:access?'admin':user.role==='admin'?'restricted':user.role};
}
async function inquiryNumber(db) {
 const row=await db.prepare("SELECT value FROM platform_settings WHERE key='inquiry_whatsapp_number'").get();
 return row?.value||'66942033973';
}
module.exports={isAdminEmail,scopeKey,saveAdminScope,scopedUser,inquiryNumber};

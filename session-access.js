const crypto=require('node:crypto');
const hash=value=>crypto.createHash('sha256').update(value).digest('hex');
async function loadSessionUser(db,cookies,{administrative=false,demo=false,allows}={}){
 const token=administrative?(cookies.admin_session||(demo?cookies.session:null)):cookies.session;
 if(!token)return null;
 const session=await db.prepare('SELECT user_id FROM sessions WHERE token=? AND expires>?').get(hash(token),Date.now());if(!session)return null;
 const row=await db.prepare('SELECT id,name,email,role,status,details FROM users WHERE id=?').get(session.user_id);if(!row)return null;
 const {details,...safe}=row,user={...safe,onboardingRequired:!!JSON.parse(details||'{}').onboardingRequired};
 if(administrative)return require('./admin-access').scopedUser(db,user,hash(token),{demo,...(allows?{allows}:{})});
 // Public identity never exposes allowlist eligibility, admin scope or admin role.
 if(row.role==='admin')return demo?user:null;
 return user;
}
async function issueSession(db,req,res,userId,{adminIdentity,secure=false,allows}={}){
 const name=adminIdentity?'admin_session':'session',token=crypto.randomBytes(32).toString('hex'),digest=hash(token),expires=Date.now()+604800000;
 await db.transaction(async()=>{
  if(req.cookies[name]){const old=hash(req.cookies[name]);await db.prepare('DELETE FROM sessions WHERE token=?').run(old);await db.prepare('DELETE FROM platform_settings WHERE key=?').run(require('./admin-access').scopeKey(old));}
  await db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest,userId,expires);
  if(adminIdentity)await require('./admin-access').saveAdminScope(db,digest,userId,adminIdentity,expires,allows?{allows}:{});
 });
 res.cookie(name,token,{path:adminIdentity?'/api/admin':'/',httpOnly:true,sameSite:'lax',secure,maxAge:604800000});
}
async function logoutSession(db,req,res,{administrative=false}={}){
 const name=administrative?'admin_session':'session',token=req.cookies[name];
 if(token){const digest=hash(token);await db.prepare('DELETE FROM sessions WHERE token=?').run(digest);await db.prepare('DELETE FROM platform_settings WHERE key=?').run(require('./admin-access').scopeKey(digest));}
 res.clearCookie(name,{path:administrative?'/api/admin':'/'}).json({ok:true});
}
module.exports={loadSessionUser,issueSession,logoutSession};

// One-time clean start explicitly requested by the owner. Never runs on preview/other projects.
const RESET_KEY='maintenance:creomela-clean-start-20261216-v1';
const BACKUP_KEY=RESET_KEY+':backup';
const tables=['creator_ratings','payouts','campaigns','reviews','payments','admin_notes','portfolio_items','media_files','saved_creators','collaboration_requests','notifications','creator_profiles','business_profiles'];
const parse=value=>{try{return JSON.parse(value||'{}')}catch{return {}}};
async function counts(db){
 const count=async table=>Number((await db.prepare('SELECT COUNT(*) AS n FROM '+table).get()).n);
 return {users:Number((await db.prepare("SELECT COUNT(*) AS n FROM users WHERE role IN ('creator','brand')").get()).n),creators:await count('creator_profiles'),businesses:await count('business_profiles'),posts:await count('portfolio_items'),inquiries:await count('collaboration_requests'),leads:Number((await db.prepare("SELECT COUNT(*) AS n FROM platform_settings WHERE key LIKE 'lead-visit:%'").get()).n)};
}
async function resetWorkspace(db,{authorized=false,allows=require('./admin-access').isAdminEmail}={}){
 if(!authorized)throw Error('An explicitly authorized clean start is required.');
 const completed=await db.prepare('SELECT value FROM platform_settings WHERE key=?').get(RESET_KEY);if(completed)return {...parse(completed.value),alreadyCompleted:true};
 return db.transaction(async()=>{
  if(db.dialect==='postgres'){
   await db.exec("SET LOCAL lock_timeout='5s'");
   await db.exec('LOCK TABLE users,sessions,oauth_states,oauth_identities,platform_settings,'+tables.join(',')+' IN ACCESS EXCLUSIVE MODE');
  }
  const done=await db.prepare('SELECT value FROM platform_settings WHERE key=?').get(RESET_KEY);if(done)return {...parse(done.value),alreadyCompleted:true};
  const users=await db.prepare('SELECT id,name,email,role,status,details FROM users').all(),admins=users.filter(u=>allows(u.email)),ids=new Set(admins.map(u=>u.id));
  const before=await counts(db),snapshot={createdAt:new Date().toISOString(),users,tables:{},oauthIdentities:await db.prepare('SELECT * FROM oauth_identities').all(),leadVisits:await db.prepare("SELECT value FROM platform_settings WHERE key LIKE 'lead-visit:%'").all()};
  for(const table of tables)snapshot.tables[table]=await db.prepare('SELECT * FROM '+table).all();
  // Snapshot stays inside the private database; passwords, session tokens and OAuth states are excluded.
  await db.prepare('INSERT INTO platform_settings(key,value) VALUES(?,?)').run(BACKUP_KEY,JSON.stringify(snapshot));
  const sessions=await db.prepare('SELECT token,user_id,expires FROM sessions').all(),keptTokens=new Set();
  for(const session of sessions){
   const proofRow=await db.prepare('SELECT value FROM platform_settings WHERE key=?').get(require('./admin-access').scopeKey(session.token)),proof=parse(proofRow?.value),owner=admins.find(u=>u.id===session.user_id);
   const keep=owner&&proof.userId===owner.id&&String(proof.email||'').toLowerCase()===owner.email.toLowerCase()&&allows(proof.email)&&proof.subject&&proof.expires>Date.now()&&Number(session.expires)>Date.now();
   if(keep)keptTokens.add(session.token);else await db.prepare('DELETE FROM sessions WHERE token=?').run(session.token);
  }
  for(const row of await db.prepare("SELECT key FROM platform_settings WHERE key LIKE 'admin-session:%'").all())if(!keptTokens.has(row.key.slice('admin-session:'.length)))await db.prepare('DELETE FROM platform_settings WHERE key=?').run(row.key);
  await db.prepare("DELETE FROM platform_settings WHERE key LIKE 'lead-visit:%'").run();
  await db.prepare("DELETE FROM platform_settings WHERE key LIKE 'managed-instagram:%'").run();
  await db.prepare('DELETE FROM oauth_states').run();
  for(const table of tables)await db.prepare('DELETE FROM '+table).run();
  for(const user of users){
   if(ids.has(user.id))await db.prepare("UPDATE users SET role='admin',password=NULL,status='approved',details=? WHERE id=?").run(JSON.stringify({authProvider:'google',emailVerified:true,onboardingRequired:false}),user.id);
   else{await db.prepare('DELETE FROM oauth_identities WHERE user_id=?').run(user.id);await db.prepare('DELETE FROM users WHERE id=?').run(user.id)}
  }
  const after=await counts(db);if(Object.values(after).some(n=>n!==0))throw Error('Clean start verification failed.');
  const report={state:'completed',completedAt:new Date().toISOString(),countsBefore:before,countsAtReset:after,adminIdentitiesPreserved:admins.length,adminAccessPreserved:true};
  await db.prepare('INSERT INTO platform_settings(key,value) VALUES(?,?)').run(RESET_KEY,JSON.stringify(report));return report;
 });
}
function eligibleReset(env,host){return env.VERCEL_ENV==='production'&&env.VERCEL_PROJECT_PRODUCTION_URL==='crewmela.vercel.app'&&String(host||'').toLowerCase().replace(/:443$/,'')==='crewmela.vercel.app'}
function installWorkspaceReset(app,db){
 let running;
 app.use(async(req,res,next)=>{
  if(!req.path.startsWith('/api/')||!eligibleReset(process.env,req.headers.host))return next();
  try{if(!running)running=resetWorkspace(db,{authorized:true});await running;next()}catch(error){running=null;console.error('Authorized clean-start failed:',error.name);res.status(503).json({error:'Maintenance is in progress. Please try again shortly.'})}
 });
 app.get('/api/maintenance/reset-status',async(req,res)=>{
  res.set('Cache-Control','no-store');const row=await db.prepare('SELECT value FROM platform_settings WHERE key=?').get(RESET_KEY);
  if(!row)return res.json({state:'not-run',targetMatched:eligibleReset(process.env,req.headers.host)});
  const {state,completedAt,countsAtReset,adminAccessPreserved}=parse(row.value);res.json({state,completedAt,countsAtReset,adminAccessPreserved});
 });
}
module.exports={resetWorkspace,eligibleReset,installWorkspaceReset,RESET_KEY,BACKUP_KEY};

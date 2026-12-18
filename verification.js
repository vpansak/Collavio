const prefix='profile-review:';
const badges=['blue','yellow','red','green'];
function parse(value){try{return JSON.parse(value||'{}')}catch{return {}}}
async function badgeMap(db){
 const rows=await db.prepare('SELECT key,value FROM platform_settings WHERE key LIKE ?').all(prefix+'%');
 return Object.fromEntries(rows.map(r=>[r.key.slice(prefix.length),parse(r.value)]).filter(([,r])=>r.status==='approved'&&badges.includes(r.badge)).map(([id,r])=>[id,r.badge]));
}
function installVerification(app,db,auth){
 const key=id=>prefix+id;
 const read=async id=>parse((await db.prepare('SELECT value FROM platform_settings WHERE key=?').get(key(id)))?.value);
 const save=async(id,value)=>db.prepare('INSERT INTO platform_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key(id),JSON.stringify(value));
 app.get('/api/verification',(req,res)=>{if(!req.user)return res.status(401).json({error:'Sign in first.'});return read(req.user.id).then(r=>res.json(r))});
 app.post('/api/verification',auth(['creator']),async(req,res)=>{
  if(req.user.onboardingRequired)return res.status(400).json({error:'Complete your profile first.'});
  const current=await read(req.user.id);if(['pending','approved'].includes(current.status))return res.json(current);
  const request={status:'pending',requestedAt:new Date().toISOString()};await save(req.user.id,request);res.json(request);
 });
 app.get('/api/admin/verification',auth(['admin']),async(req,res)=>{
  const users=await db.prepare("SELECT u.id,u.name,u.role,c.handle,c.city,c.category,c.about FROM users u LEFT JOIN creator_profiles c ON c.id=u.id WHERE u.role IN ('creator','admin')").all();
  const result=[];for(const user of users)result.push({...user,status:'none',...await read(user.id)});
  res.json(result.sort((a,b)=>Number(b.status==='pending')-Number(a.status==='pending')||(b.requestedAt||'').localeCompare(a.requestedAt||'')));
 });
 app.patch('/api/admin/verification/:id',auth(['admin']),async(req,res)=>{
  const id=req.params.id, current=await read(id);
  const target=await db.prepare("SELECT id FROM users WHERE id=? AND role IN ('creator','admin')").get(id);
  if(!target)return res.status(404).json({error:'Profile not found.'});
  const {status,badge}=req.body;
  if(!['approved','rejected'].includes(status)||(status==='approved'&&!badges.includes(badge)))return res.status(400).json({error:'Choose a valid decision and badge.'});
  const decision={status,requestedAt:current.requestedAt,reviewedAt:new Date().toISOString(),reviewedBy:req.user.id,...(status==='approved'?{badge}:{})};
  await save(id,decision);res.json(decision);
 });
}
module.exports={installVerification,badgeMap};

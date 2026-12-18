const crypto=require('node:crypto');
const prefix='profile-review:';
const badges=['blue','yellow','red','green'];
const docTypes=['Aadhaar (masked)','PAN (number masked)','Driving licence','Voter ID','Passport'];
function parse(v){try{return JSON.parse(v||'{}')}catch{return {}}}
function key(){
 const secret=process.env.VERIFICATION_ENCRYPTION_KEY||process.env.POSTGRES_URL||process.env.DATABASE_URL;
 if(!secret)throw Error('Private verification storage is not configured.');
 return crypto.createHmac('sha256',secret).update('crewmela-verification-images-v1').digest();
}
function encrypt(data){
 const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',key(),iv);
 return Buffer.concat([iv,c.update(data),c.final(),c.getAuthTag()]).toString('base64');
}
function decrypt(value){
 const b=Buffer.from(value,'base64'),d=crypto.createDecipheriv('aes-256-gcm',key(),b.subarray(0,12));
 d.setAuthTag(b.subarray(-16));return Buffer.concat([d.update(b.subarray(12,-16)),d.final()]);
}
function imageBytes(value){
 if(typeof value!=='string'||!/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(value))throw Error('Upload a JPG or PNG image.');
 const b=Buffer.from(value.split(',')[1],'base64');
 if(b.length>650000||b.length<12||!(b[0]===0xff&&b[1]===0xd8&&b[2]===0xff||b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))))throw Error('Invalid image or image too large.');
 return b;
}
async function badgeMap(db){
 const rows=await db.prepare('SELECT key,value FROM platform_settings WHERE key LIKE ?').all(prefix+'%');
 return Object.fromEntries(rows.map(r=>[r.key.slice(prefix.length),parse(r.value)]).filter(([,r])=>r.status==='approved'&&badges.includes(r.badge)).map(([id,r])=>[id,r.badge]));
}
function installVerification(app,db,auth){
 const keyFor=id=>prefix+id;
 const read=async id=>parse((await db.prepare('SELECT value FROM platform_settings WHERE key=?').get(keyFor(id)))?.value);
 const save=async(id,v)=>db.prepare('INSERT INTO platform_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(keyFor(id),JSON.stringify(v));
 const imageKey=id=>'verification-images:'+id;
 const readImages=async id=>parse((await db.prepare('SELECT value FROM platform_settings WHERE key=?').get(imageKey(id)))?.value);
 const saveImages=async(id,v)=>db.prepare('INSERT INTO platform_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(imageKey(id),JSON.stringify(v));
 const publicStatus=r=>({status:r.status||'none',badge:r.badge,requestedAt:r.requestedAt,hasSubmission:!!r.legalName});
 app.get('/api/verification',(req,res)=>{if(!req.user)return res.status(401).json({error:'Sign in first.'});return read(req.user.id).then(r=>res.json(publicStatus(r)))});
 app.post('/api/verification',auth(['creator']),async(req,res)=>{
  if(req.user.onboardingRequired)return res.status(400).json({error:'Complete your profile first.'});
  const current=await read(req.user.id);if(current.status==='approved'||current.status==='pending'&&current.legalName)return res.json(publicStatus(current));
  const b=req.body||{},name=String(b.legalName||'').trim(),email=String(b.email||'').trim(),phone=String(b.whatsapp||'').trim(),instagram=String(b.instagram||'').trim();
  if(name.length<2||name.length>120||! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254||! /^\+?[0-9 ()-]{8,20}$/.test(phone)||!docTypes.includes(b.documentType)||b.consent!==true||b.nameMatch!==true)return res.status(400).json({error:'Complete all fields and confirm the document and photo match.'});
  let url;try{url=new URL(instagram)}catch{}
  if(!url||url.protocol!=='https:'||!['instagram.com','www.instagram.com'].includes(url.hostname)||!/^\/[A-Za-z0-9._]+\/?$/.test(url.pathname))return res.status(400).json({error:'Enter a valid Instagram profile URL.'});
  let portrait,document;try{portrait=encrypt(imageBytes(b.portrait));document=encrypt(imageBytes(b.document))}catch(e){return res.status(400).json({error:e.message})}
  const request={status:'pending',requestedAt:new Date().toISOString(),legalName:name,email,whatsapp:phone,instagram:url.origin+url.pathname,documentType:b.documentType};
  await saveImages(req.user.id,{portrait,document});await save(req.user.id,request);res.json(publicStatus(request));
 });
 app.get('/api/admin/verification',auth(['admin']),async(req,res)=>{
  const users=await db.prepare("SELECT u.id,u.name,u.role,c.handle,c.city,c.category,c.about FROM users u LEFT JOIN creator_profiles c ON c.id=u.id WHERE u.role IN ('creator','admin')").all();
  const result=[];for(const u of users){const r=await read(u.id);result.push({...u,status:'none',...r,hasImages:r.status==='pending'&&!!(await readImages(u.id)).document})}
  res.json(result.sort((a,b)=>Number(b.status==='pending')-Number(a.status==='pending')||(b.requestedAt||'').localeCompare(a.requestedAt||'')));
 });
 app.get('/api/admin/verification/:id/image/:kind',auth(['admin']),async(req,res)=>{
  if(!['portrait','document'].includes(req.params.kind))return res.sendStatus(404);
  const r=await readImages(req.params.id),v=r[req.params.kind];if(!v)return res.sendStatus(404);
  try{const b=decrypt(v);res.set('Cache-Control','no-store');res.type(b[0]===0xff?'jpeg':'png');res.send(b)}catch{return res.status(500).json({error:'Unable to decrypt image.'})}
 });
 app.patch('/api/admin/verification/:id',auth(['admin']),async(req,res)=>{
  const id=req.params.id,current=await read(id);
  const target=await db.prepare("SELECT id FROM users WHERE id=? AND role IN ('creator','admin')").get(id);
  if(!target)return res.status(404).json({error:'Profile not found.'});
  const {status,badge}=req.body;
  if(!['approved','rejected'].includes(status)||(status==='approved'&&!badges.includes(badge)))return res.status(400).json({error:'Choose a valid decision and badge.'});
  const {portrait,document,...metadata}=current;
  const decision={...metadata,status,reviewedAt:new Date().toISOString(),reviewedBy:req.user.id,...(status==='approved'?{badge}:{badge:undefined})};
  await save(id,decision);await db.prepare('DELETE FROM platform_settings WHERE key=?').run(imageKey(id));res.json(publicStatus(decision));
 });
}
module.exports={installVerification,badgeMap};

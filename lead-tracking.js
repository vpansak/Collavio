const crypto=require('node:crypto');
const sources=new Set(['bio','feed','category','search']);
const events=new Set(['page_open','profile_open','contact_click','form_start','submit_attempt','whatsapp_open']);
const keyFor=token=>'lead-visit:'+crypto.createHash('sha256').update(token).digest('hex');
const validToken=token=>typeof token==='string'&&/^[a-f0-9]{48}$/.test(token);
const sourceOf=value=>sources.has(value)?value:'bio';
async function visitSource(db,token,creatorId){if(!validToken(token))return null;const row=await db.prepare('SELECT value FROM platform_settings WHERE key=?').get(keyFor(token));if(!row)return null;const data=JSON.parse(row.value);return data.creatorId===creatorId?sourceOf(data.source):null}
async function mutateVisit(db,token,creatorId,change){
 if(!validToken(token))return false;
 const key=keyFor(token);
 for(let attempt=0;attempt<5;attempt++){
  const row=await db.prepare('SELECT value FROM platform_settings WHERE key=?').get(key);if(!row)return false;
  const data=JSON.parse(row.value);if(data.creatorId!==creatorId)return false;
  change(data);data.lastSeen=new Date().toISOString();
  const result=await db.prepare('UPDATE platform_settings SET value=? WHERE key=? AND value=?').run(JSON.stringify(data),key,row.value);
  if(result.changes)return true;
 }
 return false;
}
function draftFields(body){
 const limits={companyName:120,requirements:3000,phone:25,whatsapp:25,email:254,budget:20,website:1000,companyInstagram:1000,hasSocialMedia:3,additionalDetails:5000,categoryDescription:300};
 const fields=Object.fromEntries(Object.entries(limits).filter(([key])=>typeof body[key]==='string').map(([key,max])=>[key,body[key].trim().slice(0,max)]));
 if(Array.isArray(body.companySocials))fields.companySocials=body.companySocials.slice(0,20).map(link=>({platform:typeof link?.platform==='string'?link.platform.slice(0,30):'',url:typeof link?.url==='string'?link.url.slice(0,1000):''}));return fields;
}
function installLeadTracking(app,db,creator,rateLimit,namespace='public-creators'){
 const limit=rateLimit({windowMs:15*60*1000,limit:120,message:{error:'Please try again later.'}});
 app.post('/api/'+namespace+'/:handle/activity',limit,async(req,res)=>{
  const profile=await creator(req.params.handle);if(!profile)return res.status(404).json({error:'Creator unavailable.'});
  const event=req.body.event;
  if(!events.has(event)&&event!=='draft')return res.status(400).json({error:'Unknown activity.'});
  let token=req.body.visitToken;
  if(!token){
   if(!['page_open','profile_open','contact_click'].includes(event))return res.status(400).json({error:'Open the creator link first.'});
   token=crypto.randomBytes(24).toString('hex');const now=new Date().toISOString();
   const data={id:'VIS-'+crypto.randomBytes(8).toString('hex'),creatorId:profile.id,creatorName:profile.name,creatorHandle:profile.isCategory?'':profile.handle,categoryName:profile.isCategory?profile.name:'',source:sourceOf(req.body.source),firstSeen:now,lastSeen:now,events:{[event]:1},consent:false,draft:null,submittedReference:null};
   await db.prepare('INSERT INTO platform_settings(key,value) VALUES(?,?)').run(keyFor(token),JSON.stringify(data));return res.status(201).json({visitToken:token});
  }
  const ok=await mutateVisit(db,token,profile.id,data=>{
   if(event==='draft'){data.consent=req.body.consent===true;data.draft=data.consent?draftFields(req.body.draft||{}):null;}
   else data.events[event]=Math.min(1000,(data.events[event]||0)+1);
  });
  if(!ok)return res.status(400).json({error:'Activity session unavailable.'});res.json({ok:true});
 });
}
async function adminLeads(db){
 const rows=await db.prepare("SELECT value FROM platform_settings WHERE key LIKE 'lead-visit:%'").all();
 const submitted=await db.prepare("SELECT id,details FROM collaboration_requests WHERE brand_id IS NULL AND id LIKE 'INQ-%'").all();
 const submissions=new Map(submitted.map(row=>[row.id,JSON.parse(row.details||'{}')]));
 return rows.map(row=>{const d=JSON.parse(row.value);if(d.submittedReference&&submissions.has(d.submittedReference)){const details=submissions.get(d.submittedReference);d.draft=draftFields({...details,budget:String(details.budget||'')});d.consent=true}return {id:d.id,creatorId:d.creatorId,creatorName:d.creatorName,creatorHandle:d.creatorHandle,categoryName:d.categoryName||'',source:d.source,firstSeen:d.firstSeen,lastSeen:d.lastSeen,events:d.events,consent:d.consent,draft:d.consent?d.draft:null,submittedReference:d.submittedReference,stage:d.submittedReference?'Submitted':d.consent&&d.draft?'Not submitted':d.events.form_start?'Form started':'Opened'}}).sort((a,b)=>b.lastSeen.localeCompare(a.lastSeen));
}
module.exports={installLeadTracking,mutateVisit,adminLeads,sourceOf,visitSource};

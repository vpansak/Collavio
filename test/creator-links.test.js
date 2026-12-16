const {test}=require('node:test'),assert=require('node:assert/strict');
const {publicHandle,validateInquiry}=require('../creator-links');
const brief={requirements:'One product video with a short introduction.',phone:'9876543210',whatsapp:'9123456789',email:'company@example.com',budget:20000};
test('creator links accept usernames and inquiries validate only short required contact/brief fields',()=>{
 assert.ok(publicHandle('creator.name_1'));for(const name of ['..','api','app.js','images','bad/name','bad name'])assert.ok(!publicHandle(name));
 const result=validateInquiry({...brief,companyName:'',website:''});assert.equal(result.website,'');assert.equal(result.companyName,'');assert.equal(result.whatsapp,'9123456789');assert.equal(result.currency,'INR');
 assert.equal(validateInquiry({...brief,website:'example.com'}).website,'https://example.com/');
 for(const change of [{whatsapp:''},{phone:''},{phone:'-------'},{email:'bad'},{budget:0},{budget:1.5},{budget:'Infinity'},{requirements:''},{requirements:'a'.repeat(3001)},{website:'javascript:alert(1)'}])assert.throws(()=>validateInquiry({...brief,...change}));
});
test('public bio-link inquiry stays linked to its creator, persists for admins and hides private contact details',async()=>{
 const base=(process.env.TEST_BASE_URL||'http://localhost:3000')+'/api';
 const call=async(path,method='GET',body,cookie)=>{const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(cookie?{cookie}:{})},body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]}};
 const suffix=Date.now();
 const make=async name=>call('/register','POST',{role:'creator',name:'Creator '+name,email:`bio-${name}-${suffix}@example.com`,instagramUrl:`https://instagram.com/bio.${name}.${suffix}/`,whatsapp:'9876543210',phone:'9876543210',country:'IN',state:'UP',city:'Gorakhpur',dob:'2000-01-02',password:'TestPassword123!',confirmPassword:'TestPassword123!',terms:true});
 const first=await make('first'),second=await make('second');assert.equal(first.status,200);assert.equal(second.status,200);
 const handle=`bio.first.${suffix}`;
 assert.equal((await call('/creator-link')).status,401);
 const own=await call('/creator-link','GET',null,first.cookie);assert.equal(own.data.path,'/'+handle);assert.ok(!own.data.path.includes('#'));
 const profile=(await call('/public-creators/'+handle.toUpperCase())).data;assert.equal(profile.name,'Creator first');for(const key of ['email','phone','whatsapp','budget','details'])assert.equal(profile[key],undefined);
 assert.equal((await call('/public-creators/missing.creator')).status,404);
 assert.equal((await call('/public-creators/'+handle+'/inquiries','POST',{...brief,whatsapp:''})).status,400);
 assert.equal((await call('/public-creators/'+handle+'/inquiries','POST',{...brief,creatorId:second.data.applicationId})).status,409);
 const submitted=await call('/public-creators/'+handle+'/inquiries','POST',{...brief,companyName:'Test Company',creator_id:second.data.applicationId});assert.equal(submitted.status,201);assert.match(submitted.data.reference,/^INQ-/);assert.equal(submitted.data.email,undefined);
 assert.equal((await call('/admin/inquiries')).status,401);assert.equal((await call('/admin/inquiries','GET',null,first.cookie)).status,403);
 const admin=await call('/login','POST',{email:'admin@collab.studio',password:'DemoPass123!'});const rows=(await call('/admin/inquiries','GET',null,admin.cookie)).data;
 const saved=rows.find(row=>row.id===submitted.data.reference);assert.ok(saved);assert.equal(saved.creator_id,first.data.applicationId);assert.equal(saved.details.creatorHandle,handle);assert.equal(saved.details.creatorName,'Creator first');assert.equal(saved.details.phone,brief.phone);assert.equal(saved.details.whatsapp,brief.whatsapp);assert.equal(saved.details.email,brief.email);assert.equal(saved.details.budget,20000);assert.equal(saved.details.website,'');
 const dashboard=(await call('/dashboard','GET',null,admin.cookie)).data;assert.ok(dashboard.notifications.some(n=>n.message.includes(submitted.data.reference)));
});

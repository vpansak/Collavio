const {test}=require('node:test'),assert=require('node:assert/strict');
const base=(process.env.TEST_BASE_URL||'http://localhost:3000')+'/api';
const call=async(path,body,cookie)=>{const r=await fetch(base+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(cookie?{cookie}:{})},body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]}};
test('name-prefix suggestions are empty until typed and return registered complete creators without demo profiles',async()=>{
 const suffix=Date.now(),handle='almond.'+suffix;
 const created=await call('/register',{role:'creator',name:'Almond Test '+suffix,email:`almond-${suffix}@example.com`,instagramUrl:`https://instagram.com/${handle}/`,phone:'9876543210',whatsapp:'9123456789',country:'IN',state:'UP',city:'Gorakhpur',dob:'2000-01-02',password:'TestPassword123!',confirmPassword:'TestPassword123!',terms:true});assert.equal(created.status,200);
 assert.deepEqual((await call('/creators?suggest=1&q=')).data,[]);
 const rows=(await call('/creators?suggest=1&q=Almond')).data;assert.ok(rows.some(c=>c.handle===handle));assert.ok(rows.every(c=>c.name.toLowerCase().split(/\s+/).some(n=>n.startsWith('almond'))||c.handle.startsWith('almond')));assert.ok(rows.every(c=>!c.email&&!c.details));
 const a=(await call('/creators?suggest=1&q=A')).data;assert.ok(a.every(c=>c.name.toLowerCase().split(/\s+/).some(n=>n.startsWith('a'))||c.handle.toLowerCase().startsWith('a')));assert.ok(!a.some(c=>c.handle==='aanya.creates'));
});
test('category requirements and Other description save as unassigned admin inquiries, converting partial leads',async()=>{
 const admin=await call('/login',{email:'admin@collab.studio',password:'DemoPass123!'});
 const path='/public-categories/Other',profile=await call(path);assert.equal(profile.status,200);assert.equal(profile.data.isCategory,true);
 const open=await call(path+'/activity',{event:'page_open',source:'category'}),visitToken=open.data.visitToken;assert.equal(open.status,201);
 await call(path+'/activity',{event:'draft',visitToken,consent:true,draft:{companyName:'Category Draft',categoryDescription:'Drone videography'}});
 let data=(await call('/admin/data',null,admin.cookie)).data;let lead=data.leads.find(l=>l.draft?.companyName==='Category Draft');assert.equal(lead.stage,'Not submitted');assert.equal(lead.categoryName,'Other');assert.equal(lead.draft.categoryDescription,'Drone videography');
 const body={requirements:'One original product video',phone:'9876543210',whatsapp:'9123456789',email:'category@example.com',budget:1000,source:'feed',visitToken};assert.equal((await call(path+'/inquiries',body)).status,400);
 const saved=await call(path+'/inquiries',{...body,categoryDescription:'Drone videography'});assert.equal(saved.status,201);assert.ok(new URL(saved.data.whatsappUrl).searchParams.get('text').includes('Other · Drone videography'));
 data=(await call('/admin/data',null,admin.cookie)).data;const row=data.inquiries.find(i=>i.id===saved.data.reference);assert.equal(row.creatorId,null);assert.equal(row.categoryName,'Other');assert.equal(row.categoryDescription,'Drone videography');assert.equal(row.source,'Category');assert.equal(data.leads.find(l=>l.id===lead.id).stage,'Submitted');
 const food=await call('/public-categories/Food/inquiries',body);assert.equal(food.status,201);assert.equal((await call('/admin/data')).status,401);
});

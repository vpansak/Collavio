const {test}=require('node:test'),assert=require('node:assert/strict');
test('creator activity records source, consented drafts and submitted conversion without leaking private data',async()=>{
 const base=(process.env.TEST_BASE_URL||'http://localhost:3000')+'/api';
 const call=async(path,body,cookie,method=body?'POST':'GET')=>{const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(cookie?{cookie}:{})},body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]}};
 const suffix=Date.now(),handle=`lead.${suffix}`;
 const account=await call('/register',{role:'creator',name:'Lead Test Creator',email:`lead-${suffix}@example.com`,instagramUrl:`https://instagram.com/${handle}/`,phone:'9876543210',whatsapp:'9123456789',country:'IN',state:'UP',city:'Gorakhpur',dob:'2000-01-02',password:'TestPassword123!',confirmPassword:'TestPassword123!',terms:true});assert.equal(account.status,200);
 const path=`/public-creators/${handle}/activity`;
 const open=await call(path,{event:'page_open',source:'search',draft:{email:'not-consented@example.com'}});assert.equal(open.status,201);const visitToken=open.data.visitToken;
 const admin=await call('/login',{email:'admin@collab.studio',password:'DemoPass123!'});
 const lead=async()=>{const response=await call('/admin/data',undefined,admin.cookie);return response.data.leads.find(l=>l.creatorHandle===handle)};
 let row=await lead();assert.equal(row.source,'search');assert.equal(row.draft,null);assert.equal(row.visitToken,undefined);assert.equal(row.creatorName,'Lead Test Creator');
 assert.equal((await call(path,{event:'form_start',visitToken})).status,200);
 await call(path,{event:'draft',visitToken,consent:false,draft:{email:'not-consented@example.com'}});row=await lead();assert.equal(row.draft,null);assert.equal(row.stage,'Form started');
 await call(path,{event:'draft',visitToken,consent:true,draft:{email:'draft@example.com',phone:'9876543210',requirements:'Partial brief',password:'never-store'}});row=await lead();assert.equal(row.draft.email,'draft@example.com');assert.equal(row.draft.password,undefined);assert.equal(row.stage,'Not submitted');
 assert.equal((await call('/admin/data',undefined,account.cookie)).status,403);
 assert.equal((await call(path,{event:'form_start',visitToken:'bad'})).status,400);
 await call(path,{event:'draft',visitToken,consent:false});assert.equal((await lead()).draft,null);
 const submitted=await call(`/public-creators/${handle}/inquiries`,{requirements:'A product video',phone:'9876543210',whatsapp:'9123456789',email:'submitted@example.com',budget:1000,visitToken,source:'feed'});assert.equal(submitted.status,201);
 row=await lead();assert.equal(row.stage,'Submitted');assert.equal(row.submittedReference,submitted.data.reference);assert.equal(row.draft.email,'submitted@example.com');assert.equal(row.draft.phone,'9876543210');
 const data=(await call('/admin/data',undefined,admin.cookie)).data;assert.equal(data.inquiries.find(i=>i.id===submitted.data.reference).source,'Search');
 for(const source of ['bio','feed','category']){const made=await call(path,{event:'page_open',source});assert.equal(made.status,201)}
});

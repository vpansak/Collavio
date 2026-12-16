const {test}=require('node:test'),assert=require('node:assert/strict');
test('admin dashboard shows private real records and per-user inquiry counts; other accounts cannot access it',async()=>{
 const base=(process.env.TEST_BASE_URL||'http://localhost:3000')+'/api';
 const call=async(path,method='GET',body,cookie)=>{const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(cookie?{cookie}:{})},body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]}};
 assert.equal((await call('/admin/data')).status,401);
 const suffix=Date.now();const made=await call('/register','POST',{role:'creator',name:'Admin Count Creator',email:`admin-count-${suffix}@example.com`,instagramUrl:`https://instagram.com/count.${suffix}/`,phone:'9876543210',whatsapp:'9123456789',country:'IN',state:'UP',city:'Gorakhpur',dob:'2000-01-02',password:'TestPassword123!',confirmPassword:'TestPassword123!',terms:true});assert.equal(made.status,200);
 assert.equal((await call('/admin/data','GET',null,made.cookie)).status,403);assert.equal((await call('/admin/settings','GET',null,made.cookie)).status,403);
 const inquiry=await call(`/public-creators/count.${suffix}/inquiries`,'POST',{requirements:'One short product video.',companyName:'=1+1',phone:'9876543210',whatsapp:'9123456789',email:'private-brand@example.com',budget:12000,additionalDetails:'Private extra details'});assert.equal(inquiry.status,201);
 const admin=await call('/login','POST',{email:'admin@collab.studio',password:'DemoPass123!'});const data=(await call('/admin/data','GET',null,admin.cookie)).data;
 const user=data.users.find(u=>u.id===made.data.applicationId);assert.equal(user.receivedInquiries,1);assert.equal(user.totalInquiries,1);assert.equal(user.profile.phone,'9876543210');assert.equal(user.password,undefined);assert.equal(user.details,undefined);
 const row=data.inquiries.find(i=>i.id===inquiry.data.reference);assert.equal(row.email,'private-brand@example.com');assert.equal(row.additionalDetails,'Private extra details');assert.equal(row.creatorId,user.id);assert.ok(row.createdAt);assert.ok(data.stats.totalInquiries>=1);
 assert.equal((await call('/admin/inquiries/'+row.id,'PATCH',{status:'COMPLETED'},admin.cookie)).status,200);assert.equal((await call('/admin/inquiries/'+row.id,'PATCH',{status:'invented'},admin.cookie)).status,400);
 const settings=await call('/admin/settings','GET',null,admin.cookie);assert.equal(settings.data.approvedAccountCount,3);assert.equal((await call('/admin/settings','PATCH',{whatsappNumber:'not-a-number'},admin.cookie)).status,400);assert.equal((await call('/admin/settings','PATCH',{whatsappNumber:settings.data.whatsappNumber},admin.cookie)).status,200);
 const after=(await call('/admin/data','GET',null,admin.cookie)).data;assert.equal(after.inquiries.find(i=>i.id===row.id).status,'COMPLETED');
});

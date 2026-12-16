const {test}=require('node:test'),assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');const {issueSession,loadSessionUser,logoutSession}=require('../session-access');
test('production admin and creator sessions are independent and public identities never expose admin eligibility',async()=>{
 const raw=new DatabaseSync(':memory:');raw.exec("CREATE TABLE users(id TEXT PRIMARY KEY,name TEXT,email TEXT,role TEXT,status TEXT,details TEXT);CREATE TABLE sessions(token TEXT PRIMARY KEY,user_id TEXT,expires INTEGER);CREATE TABLE platform_settings(key TEXT PRIMARY KEY,value TEXT);");
 const db={prepare:sql=>raw.prepare(sql),transaction:async fn=>{raw.exec('BEGIN');try{const out=await fn();raw.exec('COMMIT');return out}catch(e){raw.exec('ROLLBACK');throw e}}};
 raw.prepare("INSERT INTO users VALUES('creator','Creator','allowed@example.com','creator','approved','{}')").run();
 const allows=email=>email==='allowed@example.com',cookies={},attrs={};const response={cookie:(n,v,o)=>{cookies[n]=v;attrs[n]=o},clearCookie:(n,o)=>{delete cookies[n];attrs[n]=o;return response},json:()=>response};
 await issueSession(db,{cookies:{}},response,'creator');const publicToken=cookies.session;
 await issueSession(db,{cookies:{...cookies}},response,'creator',{adminIdentity:{email:'allowed@example.com',subject:'verified-google-subject'},allows,secure:true});assert.equal(cookies.session,publicToken);assert.notEqual(cookies.admin_session,publicToken);assert.equal(attrs.admin_session.path,'/api/admin');assert.equal(attrs.admin_session.httpOnly,true);assert.equal(attrs.admin_session.secure,true);
 let publicUser=await loadSessionUser(db,cookies,{allows}),adminUser=await loadSessionUser(db,cookies,{administrative:true,allows});assert.equal(publicUser.role,'creator');assert.equal(publicUser.adminAccess,undefined);assert.equal(publicUser.adminEligible,undefined);assert.equal(publicUser.accountRole,undefined);assert.equal(adminUser.role,'admin');
 assert.equal(await loadSessionUser(db,{session:publicToken},{administrative:true,allows}),null);assert.equal(await loadSessionUser(db,{admin_session:cookies.admin_session},{allows}),null);
 await logoutSession(db,{cookies:{...cookies}},response,{administrative:true});assert.equal((await loadSessionUser(db,cookies,{allows})).id,'creator');assert.equal(await loadSessionUser(db,cookies,{administrative:true,allows}),null);
 await issueSession(db,{cookies:{...cookies}},response,'creator',{adminIdentity:{email:'allowed@example.com',subject:'verified-google-subject'},allows});await logoutSession(db,{cookies:{...cookies}},response);assert.equal(await loadSessionUser(db,cookies,{allows}),null);assert.equal((await loadSessionUser(db,cookies,{administrative:true,allows})).role,'admin');
 raw.prepare("UPDATE users SET status='blocked' WHERE id='creator'").run();assert.equal((await loadSessionUser(db,cookies,{administrative:true,allows})).status,'blocked');raw.close();
});

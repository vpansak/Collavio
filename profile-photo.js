const crypto=require('node:crypto');
const multer=require('multer');
function photoUrl(id,details,fallback=null){
 const saved=typeof details==='string'?JSON.parse(details||'{}'):details;
 return saved?.profilePhoto?'/api/profile-photo/'+encodeURIComponent(id)+'?v='+encodeURIComponent(saved.profilePhoto.version):fallback;
}
async function savePhoto(db,id,bytes){
 const jpeg=bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff;
 const png=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
 const webp=bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP';
 if(!jpeg&&!png&&!webp)throw Error('Use a JPG, PNG or WebP image.');
 let image;try{image=await require('sharp')(bytes,{limitInputPixels:20000000}).rotate().resize(256,256,{fit:'cover'}).jpeg({quality:80}).toBuffer()}catch{throw Error('This image could not be read. Choose another photo.')}
 if(image.length>128*1024)throw Error('Choose a simpler or smaller photo.');
 const profilePhoto={data:image.toString('base64'),version:crypto.randomUUID()};
 for(let attempt=0;attempt<3;attempt++){
  const row=await db.prepare('SELECT details FROM users WHERE id=?').get(id);if(!row)throw Error('Profile not found.');
  const details={...JSON.parse(row.details||'{}'),profilePhoto};
  const changed=await db.prepare('UPDATE users SET details=? WHERE id=? AND details=?').run(JSON.stringify(details),id,row.details);
  if(changed.changes)return photoUrl(id,details);
 }
 throw Error('Profile changed while uploading. Please try again.');
}
function installProfilePhotos(app,db,auth){
 const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:3*1024*1024,files:1,fields:0}}).single('photo');
 const receive=target=>(req,res,next)=>upload(req,res,error=>{
  if(error||!req.file)return res.status(400).json({error:'Choose one JPG, PNG or WebP photo up to 3 MB.'});
  (async()=>{
   const id=target?req.params.id:req.user.id;
   if(target&&!await db.prepare("SELECT id FROM users WHERE id=? AND role='creator'").get(id))return res.sendStatus(404);
   try{return res.json({ok:true,photoUrl:await savePhoto(db,id,req.file.buffer)})}
   catch(error){return res.status(400).json({error:error.message})}
  })().catch(next);
 });
 app.post('/api/profile-photo',auth(),receive(false));
 app.post('/api/admin/creators/:id/photo',auth(['admin']),receive(true));
 app.get('/api/profile-photo/:id',async(req,res)=>{
  const row=await db.prepare('SELECT details,status FROM users WHERE id=?').get(req.params.id);
  if(!row||row.status!=='approved')return res.sendStatus(404);
  const details=JSON.parse(row.details||'{}');
  if(details.onboardingRequired&&req.user?.id!==req.params.id)return res.sendStatus(404);
  const photo=details.profilePhoto;if(!photo?.data)return res.sendStatus(404);
  res.type('image/jpeg').set('Cache-Control',details.onboardingRequired?'private, no-store':'public, max-age=300, must-revalidate').set('ETag','"'+photo.version+'"').send(Buffer.from(photo.data,'base64'));
 });
}
module.exports={photoUrl,installProfilePhotos};

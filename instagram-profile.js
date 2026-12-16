function instagramProfile(value){
 if(typeof value!=='string')throw Error('Enter your Instagram username or profile link.');
 let raw=value.trim(),handle=raw.replace(/^@/,'');
 if(raw.includes('/')||raw.includes(':')){
  let url;try{url=new URL(/^https?:\/\//i.test(raw)?raw:'https://'+raw)}catch{throw Error('Enter your Instagram username or profile link.')}
  if(!['https:','http:'].includes(url.protocol)||!['instagram.com','www.instagram.com'].includes(url.hostname.toLowerCase())||url.username||url.password||url.port)throw Error('Enter a valid Instagram profile link.');
  const parts=url.pathname.split('/').filter(Boolean);if(parts.length!==1)throw Error('Enter an Instagram profile, not a post or reel.');handle=parts[0];
 }
 if(!/^[A-Za-z0-9._]{1,30}$/.test(handle)||['.','..','p','reel','reels','tv','stories','explore','accounts','direct'].includes(handle.toLowerCase())||!require('./creator-links').publicHandle(handle))throw Error('Enter a valid Instagram username or profile link.');
 handle=handle.toLowerCase();return {handle,instagramUrl:'https://www.instagram.com/'+handle+'/'};
}
module.exports={instagramProfile};

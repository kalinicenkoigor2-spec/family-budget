'use strict';
// Web preview equivalent of the native AES-GCM backup format.
// Uses platform cryptography only. Never uses network or stores a password.
window.BackupFile=(()=>{
 const version='FBENC1',iterations=600000,maxText=6000000,maxFile=25000000;
 const encoder=new TextEncoder(),aad=encoder.encode('FamilyBudget/backup/FBENC1');
 const password=p=>{if(typeof p!=='string'||p.length<12||p.length>128)throw Error('Пароль: от 12 до 128 символов. Лучше длинная фраза.');};
 function b64(bytes){let s='';for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(s)}
 function un64(s){return Uint8Array.from(atob(s),x=>x.charCodeAt(0))}
 async function key(p,salt){
  if(!globalThis.crypto?.subtle)throw Error('Шифрование недоступно в этом просмотрщике');
  const raw=encoder.encode(p);
  try{const material=await crypto.subtle.importKey('raw',raw,'PBKDF2',false,['deriveKey']);return await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}finally{raw.fill(0)}
 }
 async function encrypt(p,data){
  password(p);if(typeof data!=='string'||data.length>maxText)throw Error('Архив слишком большой');
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),raw=encoder.encode(data);
  try{const k=await key(p,salt),out=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad,tagLength:128},k,raw));return [version,b64(salt),b64(iv),b64(out)].join('.')}finally{raw.fill(0)}
 }
 async function decrypt(p,envelope){
  password(p);if(typeof envelope!=='string'||envelope.length>maxFile)throw Error('Архив слишком большой');
  const parts=envelope.split('.');if(parts.length!==4||parts[0]!==version||parts[1].length!==24||parts[2].length!==16)throw Error('Неверный формат защищённого архива');
  const salt=un64(parts[1]),iv=un64(parts[2]),cipher=un64(parts[3]);
  if(salt.length!==16||iv.length!==12||cipher.length<16||cipher.length>maxText*3+16)throw Error('Неверный формат защищённого архива');
  const k=await key(p,salt);let raw;
  try{raw=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:aad,tagLength:128},k,cipher));const text=new TextDecoder('utf-8',{fatal:true}).decode(raw);if(text.length>maxText)throw Error('Архив слишком большой');return text}
  catch(e){throw Error('Пароль неверный или архив повреждён')}finally{if(raw)raw.fill(0)}
 }
 return {encrypt,decrypt};
})();

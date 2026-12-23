const { test, before, after } = require('node:test');
const { readFileSync } = require('node:fs');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const {doc, getDoc, setDoc, collection, getDocs, Timestamp} = require('firebase/firestore');
const {ref, uploadBytes, deleteObject} = require('firebase/storage');
let env;
const profile = (id) => ({id,fullname:'Synthetic',email:id+'@example.invalid',age:24,profileImageURLs:[],occupation:'Test',gender:0,sexualOrientation:0,blockedUIDs:[],blockedByUIDs:[],didCompleteOnboarding:true});
function db(id,verified=true) { return env.authenticatedContext(id,{email:id+'@example.invalid', email_verified:verified}).firestore(); }
before(async()=>{
  env=await initializeTestEnvironment({projectId:'demo-tinder-security', firestore:{rules:readFileSync('firestore.rules','utf8')},storage:{rules:readFileSync('storage.rules','utf8')}});
  await env.withSecurityRulesDisabled(async(ctx)=>{
    const d=ctx.firestore();
    for(const id of ['alice','bob','eve']) await setDoc(doc(d,'users',id),profile(id));
    await setDoc(doc(d,'users/alice/user-swipes/bob'),{uid:'bob',didLike:1});
    await setDoc(doc(d,'users/bob/user-swipes/alice'),{uid:'alice',didLike:1});
    await setDoc(doc(d,'threads/t1'),{id:'t1',uids:['alice','bob'],lastUpdated:Timestamp.now()});
  });
});
after(async()=>{if(env) await env.cleanup();});
test('profile is private and owner cannot add role fields', async()=>{
  await assertSucceeds(getDoc(doc(db('alice'),'users/alice')));
  await assertFails(getDoc(doc(db('eve'),'users/alice')));
  await assertFails(getDocs(collection(db('alice'),'users')));
  await assertFails(getDoc(doc(db('alice',false),'users/alice')));
  await assertFails(setDoc(doc(db('alice'),'users/alice'),{...profile('alice'),role:'admin'}));
});
test('chat member and sender validation',async()=>{
  const msg={id:'msg',fromId:'alice',toId:'bob',text:'Synthetic message',timestamp:Timestamp.now(),read:false};
  await assertSucceeds(setDoc(doc(db('alice'),'threads/t1/messages/msg'),msg));
  await assertSucceeds(getDoc(doc(db('bob'),'threads/t1/messages/msg')));
  await assertFails(getDoc(doc(db('eve'),'threads/t1/messages/msg')));
  await assertFails(setDoc(doc(db('eve'),'threads/t1/messages/msg2'),{...msg,id:'msg2',fromId:'eve'}));
  await assertFails(setDoc(doc(db('bob'),'threads/t1/messages/msg3'),{...msg,id:'msg3'}));
});
test('storage owner namespace, type and size constraints',async()=>{
  const storage=env.authenticatedContext('alice',{email_verified:true}).storage();
  const bytes=new Uint8Array([0xff,0xd8,0xff,0xd9]);
  await assertSucceeds(uploadBytes(ref(storage,'profile_images/alice/a.jpg'),bytes,{contentType:'image/jpeg'}));
  await assertFails(uploadBytes(ref(storage,'profile_images/bob/a.jpg'),bytes,{contentType:'image/jpeg'}));
  await assertFails(uploadBytes(ref(storage,'profile_images/alice/b.png'),bytes,{contentType:'image/png'}));
  await assertFails(uploadBytes(ref(storage,'profile_images/alice/too-large.jpg'),new Uint8Array(5*1024*1024+1),{contentType:'image/jpeg'}));
  await assertSucceeds(deleteObject(ref(storage,'profile_images/alice/a.jpg')));
});

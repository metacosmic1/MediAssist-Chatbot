import test from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../src/app.js';
import {openDatabase} from '../src/db.js';
import {passwordHash} from '../src/auth.js';
const setup=async()=>{
  const db=openDatabase(':memory:');const {app}=createApp({db,allowedOrigin:'http://localhost:5173',aiKey:''});
  const server=app.listen(0);await new Promise(resolve=>server.once('listening',resolve));
  const base=`http://127.0.0.1:${server.address().port}`;
  const request=async(path,method='GET',data,cookie,origin)=>{const res=await fetch(base+path,{method,headers:{...(data?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{}),...(origin?{Origin:origin}:{})},body:data?JSON.stringify(data):undefined});return {status:res.status,body:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};};
  return {db,request,close:()=>new Promise(r=>server.close(()=>{db.close();r();}))};
};
test('registration, protected endpoints, login and logout',async()=>{
  const s=await setup();try{
    assert.equal((await s.request('/api/appointments')).status,401);
    const reg=await s.request('/api/auth/register','POST',{name:'Test Patient',email:'PATIENT@example.com',password:'LongerPass123!'});
    assert.equal(reg.status,201);assert.equal(reg.body.user.role,'patient');assert.ok(reg.cookie);
    assert.equal((await s.request('/api/auth/me','GET',undefined,reg.cookie)).body.user.email,'patient@example.com');
    assert.equal((await s.request('/api/admin/overview','GET',undefined,reg.cookie)).status,403);
    assert.equal((await s.request('/api/auth/logout','POST',undefined,reg.cookie)).status,200);
    assert.equal((await s.request('/api/auth/me','GET',undefined,reg.cookie)).body.user,null);
    assert.equal((await s.request('/api/auth/login','POST',{email:'patient@example.com',password:'bad'})).status,401);
    assert.equal((await s.request('/api/auth/login','POST',{email:'patient@example.com',password:'LongerPass123!'})).status,200);
  }finally{await s.close();}
});
test('appointment ownership, slot collision, chat history, origin control',async()=>{
  const s=await setup();try{
    const register=async(email)=>s.request('/api/auth/register','POST',{name:'Synthetic User',email,password:'LongerPass123!'});
    const a=(await register('a@example.com')).cookie,b=(await register('b@example.com')).cookie;
    let date=new Date(Date.now()+86400000);while(![1,3,5].includes(date.getUTCDay()))date=new Date(date.getTime()+86400000);
    const day=date.toISOString().slice(0,10),appointment={doctorId:1,date:day,time:'09:00',reason:'Demo checkup'};
    const booking=await s.request('/api/appointments','POST',appointment,a);assert.equal(booking.status,201);
    assert.equal((await s.request('/api/appointments','POST',appointment,b)).status,409);
    assert.equal((await s.request(`/api/appointments/${booking.body.id}/cancel`,'PATCH',undefined,b)).status,404);
    assert.equal((await s.request(`/api/appointments/${booking.body.id}/cancel`,'PATCH',undefined,a)).status,200);
    assert.equal((await s.request('/api/appointments','POST',appointment,b)).status,201);
    const chat=await s.request('/api/chats','POST',{message:'Where is cardiology?'},a);assert.equal(chat.status,200);assert.match(chat.body.reply,/2nd floor/);
    assert.equal((await s.request('/api/chats','GET',undefined,a)).body.messages.length,2);
    assert.equal((await s.request('/api/chats','GET',undefined,b)).body.messages.length,0);
    assert.equal((await s.request('/api/departments','GET',undefined,null,'https://evil.example')).status,403);
  }finally{await s.close();}
});
test('admin summary and urgent symptom safeguards',async()=>{
  const s=await setup();try{
    s.db.prepare("INSERT INTO users(name,email,password_hash,role) VALUES (?,?,?,'admin')").run('Demo Admin','admin@example.com',passwordHash('LongerPass123!'));
    const login=await s.request('/api/auth/login','POST',{email:'admin@example.com',password:'LongerPass123!'});
    const summary=await s.request('/api/admin/overview','GET',undefined,login.cookie);
    assert.equal(summary.status,200);assert.equal(summary.body.stats.patients,0);
    const result=await s.request('/api/chats','POST',{message:'I have severe chest pain'},login.cookie);
    assert.match(result.body.reply,/emergency/i);
  }finally{await s.close();}
});

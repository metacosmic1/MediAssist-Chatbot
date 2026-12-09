import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import {z} from 'zod';
import {openDatabase} from './db.js';
import {passwordHash,verifyPassword,issueSession,clearSession,sessionAuth,requireUser,requireAdmin} from './auth.js';
import {guidance,aiReply} from './chat.js';

const details = z.object({name:z.string().trim().min(2).max(80),email:z.string().trim().email().max(254).transform(x=>x.toLowerCase()),password:z.string().min(12).max(128)});
const loginDetails = z.object({email:z.string().trim().email().transform(x=>x.toLowerCase()),password:z.string().min(1)});
const appointmentDetails = z.object({doctorId:z.number().int().positive(),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),time:z.string().regex(/^\d{2}:\d{2}$/),reason:z.string().trim().max(400).default('')});
const allowedTimes=['09:00','10:00','11:00','12:00','14:00','15:00','16:00'];
const weekdays=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const sendIssue=(res,err)=>res.status(400).json({error:err?.issues?.[0]?.message||'Invalid request.'});
const limiter=(max)=>rateLimit({windowMs:15*60*1000,limit:max,standardHeaders:'draft-7',legacyHeaders:false,message:{error:'Too many requests. Please try again later.'}});

export function createApp(options={}) {
  const db=options.db||openDatabase();const app=express();
  const secure=options.secure??process.env.COOKIE_SECURE==='true';
  const allowedOrigin=options.allowedOrigin??process.env.CLIENT_ORIGIN??'http://localhost:5173';
  app.disable('x-powered-by');
  app.use(helmet({contentSecurityPolicy:false}));
  app.use(express.json({limit:'20kb'}));
  app.use(cookieParser());
  app.use((req,res,next)=>{
    const origin=req.headers.origin;
    if(origin && origin!==allowedOrigin)return res.status(403).json({error:'Untrusted origin.'});
    next();
  });
  app.use('/api',sessionAuth(db));
  app.get('/api/health',(_req,res)=>res.json({status:'ok',app:'MediAssist'}));
  app.post('/api/auth/register',limiter(12),(req,res)=>{
    const parsed=details.safeParse(req.body);if(!parsed.success)return sendIssue(res,parsed.error);
    const {name,email,password}=parsed.data;
    try{
      const result=db.prepare('INSERT INTO users(name,email,password_hash) VALUES (?,?,?)').run(name,email,passwordHash(password));
      const user={id:Number(result.lastInsertRowid),name,email,role:'patient'};issueSession(db,res,user,secure);res.status(201).json({user});
    }catch(e){if(e.code?.startsWith('SQLITE_CONSTRAINT'))return res.status(409).json({error:'Email is already registered.'});throw e;}
  });
  app.post('/api/auth/login',limiter(20),(req,res)=>{
    const parsed=loginDetails.safeParse(req.body);if(!parsed.success)return sendIssue(res,parsed.error);
    const u=db.prepare('SELECT * FROM users WHERE email=?').get(parsed.data.email);
    if(!u||!verifyPassword(parsed.data.password,u.password_hash))return res.status(401).json({error:'Invalid email or password.'});
    const user={id:u.id,name:u.name,email:u.email,role:u.role};issueSession(db,res,user,secure);res.json({user});
  });
  app.post('/api/auth/logout',requireUser,(req,res)=>{clearSession(db,req,res,secure);res.json({ok:true});});
  app.get('/api/auth/me',(req,res)=>res.json({user:req.user||null}));
  app.get('/api/departments',(_req,res)=>res.json({departments:db.prepare('SELECT * FROM departments ORDER BY id').all()}));
  app.get('/api/doctors',(_req,res)=>res.json({doctors:db.prepare('SELECT d.*,p.name AS department FROM doctors d JOIN departments p ON p.id=d.department_id ORDER BY d.id').all()}));
  app.get('/api/slots',(req,res)=>{
    const parsed=z.object({doctorId:z.coerce.number().int().positive(),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/)}).safeParse(req.query);
    if(!parsed.success)return sendIssue(res,parsed.error);
    const doctor=db.prepare('SELECT * FROM doctors WHERE id=?').get(parsed.data.doctorId);
    if(!doctor)return res.status(404).json({error:'Doctor not found.'});
    const day=new Date(parsed.data.date+'T12:00:00Z');
    if(Number.isNaN(day.getTime())||day.toISOString().slice(0,10)!==parsed.data.date)return res.status(400).json({error:'Invalid date.'});
    if(parsed.data.date<new Date().toISOString().slice(0,10))return res.json({slots:[]});
    if(!doctor.available_days.split(',').includes(weekdays[day.getUTCDay()]))return res.json({slots:[]});
    const reserved=new Set(db.prepare("SELECT visit_time FROM appointments WHERE doctor_id=? AND visit_date=? AND status='confirmed'").all(doctor.id,parsed.data.date).map(x=>x.visit_time));
    res.json({slots:allowedTimes.filter(t=>!reserved.has(t)&&new Date(`${parsed.data.date}T${t}:00Z`).getTime()>Date.now())});
  });
  app.get('/api/appointments',requireUser,(req,res)=>{
    const appointments=db.prepare(`SELECT a.*,d.name AS doctor_name,p.name AS department FROM appointments a JOIN doctors d ON a.doctor_id=d.id JOIN departments p ON p.id=d.department_id WHERE a.user_id=? ORDER BY a.visit_date DESC,a.visit_time DESC`).all(req.user.id);
    res.json({appointments});
  });
  app.post('/api/appointments',requireUser,(req,res)=>{
    const parsed=appointmentDetails.safeParse(req.body);if(!parsed.success)return sendIssue(res,parsed.error);
    const {doctorId,date,time,reason}=parsed.data;
    const doctor=db.prepare('SELECT * FROM doctors WHERE id=?').get(doctorId);if(!doctor)return res.status(404).json({error:'Doctor not found.'});
    const d=new Date(`${date}T12:00:00Z`);
    if(Number.isNaN(d.getTime())||d.toISOString().slice(0,10)!==date||!doctor.available_days.split(',').includes(weekdays[d.getUTCDay()])||!allowedTimes.includes(time)||new Date(`${date}T${time}:00Z`).getTime()<=Date.now())return res.status(400).json({error:'Choose a future available slot on the doctor’s working day.'});
    try {const result=db.prepare('INSERT INTO appointments(user_id,doctor_id,visit_date,visit_time,reason) VALUES (?,?,?,?,?)').run(req.user.id,doctorId,date,time,reason);res.status(201).json({id:Number(result.lastInsertRowid),status:'confirmed'});}
    catch(e){if(e.code?.startsWith('SQLITE_CONSTRAINT'))return res.status(409).json({error:'This time slot is no longer available.'});throw e;}
  });
  app.patch('/api/appointments/:id/cancel',requireUser,(req,res)=>{
    const result=db.prepare("UPDATE appointments SET status='cancelled' WHERE id=? AND user_id=? AND status='confirmed'").run(Number(req.params.id),req.user.id);
    if(!result.changes)return res.status(404).json({error:'Active appointment not found.'});res.json({ok:true});
  });
  app.get('/api/chats',requireUser,(req,res)=>res.json({messages:db.prepare('SELECT id,role,content,created_at FROM chats WHERE user_id=? ORDER BY id ASC LIMIT 200').all(req.user.id)}));
  app.delete('/api/chats',requireUser,(req,res)=>{db.prepare('DELETE FROM chats WHERE user_id=?').run(req.user.id);res.json({ok:true});});
  app.post('/api/chats',requireUser,limiter(30),async(req,res,next)=>{
    const parsed=z.object({message:z.string().trim().min(1).max(1500)}).safeParse(req.body);
    if(!parsed.success)return sendIssue(res,parsed.error);
    const message=parsed.data.message;
    const departments=db.prepare('SELECT name,floor,wing,hours,description FROM departments').all();
    let answer=guidance(message,departments);let mode='navigation';
    // Always prioritize deterministic urgent guidance, regardless of whether AI is enabled.
    const urgent=/(chest pain|difficulty breathing|can't breathe|severe bleeding|stroke|unconscious|suicid)/i.test(message);
    if(!urgent && (options.aiKey??process.env.OPENAI_API_KEY)) {
      try {const response=await aiReply(message,departments,options.aiKey??process.env.OPENAI_API_KEY,options.aiModel??process.env.OPENAI_MODEL);if(response){answer=response;mode='ai';}}catch(e){console.warn('AI provider unavailable; using navigation fallback:',e.message);}
    }
    try {
      db.transaction(()=>{db.prepare("INSERT INTO chats(user_id,role,content) VALUES (?,'user',?)").run(req.user.id,message);db.prepare("INSERT INTO chats(user_id,role,content) VALUES (?,'assistant',?)").run(req.user.id,answer);})();
      res.json({reply:answer,mode});
    }catch(e){next(e);}
  });
  app.get('/api/admin/overview',requireUser,requireAdmin,(_req,res)=>{
    res.json({stats:{patients:db.prepare("SELECT COUNT(*) AS n FROM users WHERE role='patient'").get().n,appointments:db.prepare('SELECT COUNT(*) AS n FROM appointments').get().n,active:db.prepare("SELECT COUNT(*) AS n FROM appointments WHERE status='confirmed'").get().n,conversations:db.prepare("SELECT COUNT(*) AS n FROM chats WHERE role='user'").get().n},appointments:db.prepare(`SELECT a.id,u.name AS patient_name,d.name AS doctor_name,a.visit_date,a.visit_time,a.status FROM appointments a JOIN users u ON a.user_id=u.id JOIN doctors d ON a.doctor_id=d.id ORDER BY a.id DESC LIMIT 50`).all()});
  });
  app.use('/api',(req,res)=>res.status(404).json({error:'API route not found.'}));
  app.use((err,req,res,next)=>{console.error(err);res.status(500).json({error:'An unexpected server error occurred.'});});
  return {app,db};
}

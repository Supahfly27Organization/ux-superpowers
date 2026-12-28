// Scripted Messages API on localhost. usage: node mock.mjs <port> <scenario.mjs> <reqlog>
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';
const [,,port,scen,reqlog]=process.argv;const S=(await import(pathToFileURL(path.resolve(scen)))).default;
fs.writeFileSync(reqlog,'');let id=0;const counts={};
http.createServer(async(q,s)=>{let raw='';for await(const c of q)raw+=c;
 if(!/\/v1\/messages(\?|$)/.test(q.url)||q.method!=='POST'){fs.appendFileSync(reqlog,JSON.stringify({other:q.method+' '+q.url})+'\n');if(/count_tokens/.test(q.url)){s.setHeader('content-type','application/json');return s.end('{"input_tokens":100}')}s.statusCode=404;return s.end('{"type":"error","error":{"type":"not_found_error","message":"mock"}}')}
 const b=JSON.parse(raw);const sys=typeof b.system==='string'?b.system:(b.system||[]).map(x=>x.text).join('\n');
 const tools=(b.tools||[]).map(t=>t.name);
 let r=S({b,sys,tools,all:JSON.stringify(b.messages),counts})||{key:'default',c:['ok']};
 counts[r.key]=(counts[r.key]||0)+1;
 fs.appendFileSync(reqlog,JSON.stringify({key:r.key,n:counts[r.key],model:b.model,stream:!!b.stream,tools,sys:sys.slice(0,300),messages:b.messages,out:r.c})+'\n');
 const content=r.c.map(x=>typeof x==='string'?{type:'text',text:x}:{type:'tool_use',id:'toolu_mock'+String(++id).padStart(6,'0'),name:x.n,input:x.i});
 const stop=content.some(c=>c.type==='tool_use')?'tool_use':'end_turn';const usage={input_tokens:r.tokens||1000,cache_creation_input_tokens:0,cache_read_input_tokens:0,output_tokens:20};
 const msg={id:'msg_mock'+(++id),type:'message',role:'assistant',model:b.model,content,stop_reason:stop,stop_sequence:null,usage};
 if(!b.stream){s.setHeader('content-type','application/json');return s.end(JSON.stringify(msg))}
 s.setHeader('content-type','text/event-stream');const e=(t,d)=>s.write(`event: ${t}\ndata: ${JSON.stringify({type:t,...d})}\n\n`);
 e('message_start',{message:{...msg,content:[],stop_reason:null}});
 content.forEach((c,index)=>{if(c.type==='text'){e('content_block_start',{index,content_block:{type:'text',text:''}});e('content_block_delta',{index,delta:{type:'text_delta',text:c.text}})}else{e('content_block_start',{index,content_block:{...c,input:{}}});e('content_block_delta',{index,delta:{type:'input_json_delta',partial_json:JSON.stringify(c.input)}})}e('content_block_stop',{index})});
 e('message_delta',{delta:{stop_reason:stop,stop_sequence:null},usage});e('message_stop',{});s.end();
}).listen(+port,'127.0.0.1',()=>console.log('up'));

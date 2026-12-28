import fs from 'node:fs';const s=(x,n=600)=>{x=typeof x==='string'?x:JSON.stringify(x);return x?.length>n?x.slice(0,n)+'…':x};
for(const l of fs.readFileSync(process.argv[2],'utf8').split('\n')){if(!l.trim())continue;let m;try{m=JSON.parse(l)}catch{console.log('RAW',s(l));continue}
 if(m.type==='system'&&m.subtype==='init')console.log('INIT',s({model:m.model,mode:m.permissionMode,tools:m.tools,mcp:m.mcp_servers,agents:m.agents,skills:m.skills,plugins:m.plugins?.map(p=>p.name),plugin_errors:m.plugin_errors,keys:Object.keys(m)},3500));
 else if(m.type==='system'&&/^hook/.test(m.subtype)){if(m.subtype!=='hook_started')console.log('HOOK',m.subtype,m.hook_name||m.hook_event,'exit',m.exit_code,m.outcome,s(m.stderr||'',300))}
 else if(m.type==='assistant')for(const c of m.message.content)console.log(m.parent_tool_use_id?'  SUB':'ASST',c.type,m.message.id.slice(-6),s(c.text||c.thinking||{n:c.name,i:c.input}));
 else if(m.type==='user')for(const c of [].concat(m.message.content))console.log(m.parent_tool_use_id?'  SUBUSER':'USER',s(typeof c==='string'?c:c.text||{err:c.is_error,c:c.content}));
 else if(m.type==='result')console.log('RESULT',m.subtype,'turns',m.num_turns,'usd',m.total_cost_usd,s({err:m.errors,denials:m.permission_denials,r:m.result}));
 else console.log(m.type,m.subtype||'',s(m,200));}

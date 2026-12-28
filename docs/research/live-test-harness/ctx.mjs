import fs from 'node:fs';const re=new RegExp(process.argv[3]);
for(const l of fs.readFileSync(process.argv[2],'utf8').trim().split('\n')){const o=JSON.parse(l);if(o.other){console.log('OTHER',o.other);continue}
 const hits=[];o.messages.forEach((m,i)=>{for(const c of [].concat(m.content)){const t=typeof c==='string'?c:c.text||JSON.stringify(c.content||c.input||'');for(const L of t.split(/\\n|\n/))if(re.test(L))hits.push(`  [${i}/${m.role}] ${L.slice(0,260)}`)}});
 console.log(o.key,o.n,o.model,'msgs',o.messages.length,'tools',o.tools.length,'handback',o.tools.includes('SubagentHandback'));console.log(hits.join('\n'))}

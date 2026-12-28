// generic: process env SCN json-ish module
import path from 'node:path';import {pathToFileURL} from 'node:url';
const M=(await import(pathToFileURL(path.resolve(process.env.SEQ)))).default;
export default ({b,sys,tools,all,counts})=>{
 const lu=b.messages.filter(m=>m.role==='user').at(-1);const last=[].concat(lu.content).map(c=>typeof c==='string'?c:c.text||'').join('\n');
 if(/small test worker/.test(sys)){const k=counts.sub||0;return {key:'sub',c:M.sub[Math.min(k,M.sub.length-1)],tokens:M.subTokens}}
 if(/PROBE_PC|detailed summary|create a summary/i.test(last)){return {key:'compact',c:['<analysis>x</analysis><summary>MOCK SUMMARY</summary>']}}
 if(!b.stream||tools.length<2)return {key:'aux',c:['aux']};
 const k=counts.main||0;return {key:'main',c:M.main[Math.min(k,M.main.length-1)],tokens:M.tokens?.[k]};
};

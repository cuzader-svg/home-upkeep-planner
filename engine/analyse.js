const fs=require('fs');const corpus=require('./corpus.json');
const tags=Object.fromEntries(fs.readFileSync('tags/all.tsv','utf8').trim().split('\n').map(l=>{const [k,v,c,r,s,t,o]=l.trim().split('|');return [k,{val:v,cat:c,ret:r,stage:s,themes:t.split(','),outside:o}]}));
const items=corpus.map(x=>({...x,...tags[x.k]}));fs.writeFileSync('coded.json',JSON.stringify(items));
const cnt=(arr,f)=>arr.reduce((m,x)=>{for(const k of [].concat(f(x)))m[k]=(m[k]||0)+1;return m},{});
const pct=(a,b)=>(100*a/b).toFixed(1)+'%';
const out={};
out.n=items.length;
out.bySource=cnt(items,x=>x.src);
out.valence_by_source={app_store:cnt(items.filter(x=>x.src==='app_store'),x=>x.val),complaint_forum:cnt(items.filter(x=>x.src==='complaint_forum'),x=>x.val)};
// star vs valence consistency
const as=items.filter(x=>x.src==='app_store'&&x.val!=='U');let agree=0,dis=[];
for(const x of as){const exp=x.rating<=2?'N':x.rating>=4?'P':'M';const ok=(exp==='N'&&x.val==='N')||(exp==='P'&&(x.val==='P'))||(exp==='M');if(ok)agree++;else dis.push(x.k+'('+x.rating+'★→'+x.val+')')}
out.star_check={compared:as.length,consistent:agree,rate:pct(agree,as.length),mismatches:dis.length,examples:dis.slice(0,40)};
const core=items.filter(x=>x.cat!=='insta');out.insta_excluded=items.length-core.length;
const neg=core.filter(x=>x.val==='N'),ok=core.filter(x=>x.val==='P'||x.val==='M');
out.core={n:core.length,N:neg.length,PM:ok.length};
const sortObj=o=>Object.fromEntries(Object.entries(o).sort((a,b)=>b[1]-a[1]));
out.themes_in_bad=sortObj(cnt(neg,x=>x.themes));out.themes_in_ok=sortObj(cnt(ok,x=>x.themes));
out.stage_bad=sortObj(cnt(neg,x=>x.stage));out.stage_ok=sortObj(cnt(ok,x=>x.stage));
out.category=sortObj(cnt(items,x=>x.cat));
out.cat_x_val={};for(const c of Object.keys(out.category))out.cat_x_val[c]=cnt(items.filter(x=>x.cat===c),x=>x.val);
out.ret=cnt(items,x=>x.ret);
out.ret_items={};for(const r of ['R','X','S'])out.ret_items[r]=items.filter(x=>x.ret===r).map(x=>x.k+':'+x.val+':'+x.cat+':'+x.themes.join('+'));
out.outside=cnt(items.filter(x=>x.outside!=='-'),x=>x.outside);out.outside_items=items.filter(x=>x.outside!=='-').map(x=>x.k+':'+x.outside);
out.rel_items=items.filter(x=>x.themes.some(t=>['same_pro','follow_up'].includes(t))).map(x=>x.k+':'+x.val+':'+x.themes.join('+'));
fs.writeFileSync('analysis.json',JSON.stringify(out,null,1));console.log(JSON.stringify(out,null,0).slice(0,6000));

import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const types={'.js':'text/javascript','.json':'application/json','.png':'image/png','.html':'text/html'};
const srv=http.createServer((q,res)=>{const f='.'+decodeURIComponent(q.url.split('?')[0]);if(!fs.existsSync(f)){res.statusCode=404;console.log('404',f);return res.end();}res.setHeader('Content-Type',types[path.extname(f)]||'application/octet-stream');res.end(fs.readFileSync(f));}).listen(8091);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
fs.mkdirSync('out',{recursive:true});
const shots={
  day_wide:{pos:[16,9,22],look:[0,3,-2],fov:50},
  front_full:{pos:[3.5,1.9,6.2],look:[3.5,1.55,2.6],fov:40},
  three_quarter:{pos:[6.2,2.0,5.4],look:[3.5,1.5,2.6],fov:40,expr:'happy'},
  close_face:{pos:[3.7,2.2,4.1],look:[3.5,2.05,2.6],fov:35},
  back:{pos:[3.6,2.3,0.9],look:[3.5,1.45,2.6],fov:60},
  with_villagers:{pos:[-7.5,2.4,9.5],look:[-11.5,1.6,4.2],fov:50},
  house_tree:{pos:[8,3.5,14],look:[6,3.5,-1],fov:55},
};
const p=await b.newPage({viewport:{width:1080,height:1920}});
p.on('console',m=>{if(m.type()==='error')console.log('console:',m.text());}); p.on('pageerror',e=>console.log('ERR',e.message));
for(const night of ['0','1']){
  await p.goto(`http://localhost:8091/stills.html?night=${night}`); await p.waitForFunction(()=>window.READY,null,{timeout:180000});
  for(const [n,o] of Object.entries(shots)){ if(night==='1'&&!['day_wide','front_full','house_tree'].includes(n))continue;
    await p.evaluate(o=>window.shot(o),o); await p.locator('canvas').screenshot({path:`out/${night==='1'?'night':'day'}_${n}.png`}); }
}
await b.close(); srv.close();

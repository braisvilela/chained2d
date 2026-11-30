const PagesMaps = (() => {
 const key='chained2d.maps.v1';
 const bundled=fetch('./maps.json').then(r=>{if(!r.ok)throw Error('Falha ao carregar mapas');return r.json()});
 const local=()=>JSON.parse(localStorage.getItem(key)||'{}');
 async function all(){return Object.values({...Object.fromEntries((await bundled).map(m=>[m.id,m])),...local()})}
 async function read(id){return (await all()).find(m=>m.id===id)||null}
 async function request(url,opts={}){
  if(url==='/api/backgrounds')return fetch('./backgrounds.json');
  if(url==='/api/maps'&&opts.method==='POST'){
   const m=JSON.parse(opts.body);if(!Array.isArray(m.platforms)||!Array.isArray(m.objects))throw Error('Mapa inválido');
   localStorage.setItem(key,JSON.stringify({...local(),[m.id]:m}));return {ok:true,json:async()=>({ok:true,id:m.id,map:m})};
  }
  const result=url==='/api/maps'?await all():await read(decodeURIComponent(url.split('/').pop()));
  if(!result)throw Error('Mapa não encontrado');return {ok:true,json:async()=>result};
 }
 return {all,read,request};
})();

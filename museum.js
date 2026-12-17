// Keep the coordinates of the original quest chart. Extrude its eight halls
// and place the supplied museum exhibits on this single schematic plane.
const MuseumView = (() => {
  const cache = new Map();
  const mesh = name => window.museumMeshes.find(m => m.name === name);
  const polygon = s => s.split(' ').map(pair => pair.split(',').map(Number));
  // The old paths use absolute M, H and V commands only.
  function pathPoints(d){
    let x,y;
    return Array.from(d.matchAll(/([MHV])(\d+)(?: (\d+))?/g), ([,op,u,v])=>{
      if(op!=='V')x=+u;
      if(op!=='H')y=op==='M'?+v:+u;
      return [x,y];
    });
  }
  function make(overhead) {
    if(cache.has(overhead))return cache.get(overhead);
    const turn = overhead ? 0 : 14*Math.PI/180;
    const elevation = overhead ? Math.PI/2 : 54*Math.PI/180;
    const c=Math.cos(turn),s=Math.sin(turn),a=Math.sin(elevation),b=Math.cos(elevation);
    const project = (x,z,y=0) => [c*x + s*z, a*(c*z - s*x) - b*y, b*(c*z - s*x)+a*y];
    const halls=Object.fromEntries(Object.entries(quest.map.halls).map(([id,path])=>[id,polygon(path)]));
    const rect=(x,z,r,t)=>[[x,z],[r,z],[r,t],[x,t]];
    const rooms={
      ...halls, print:rect(25,182,84,255), return:rect(344,217,408,271),
      cafe:rect(133,-33,233,14), partner:rect(233,-33,325,14)
    };
    const paths=quest.map.links.map(pathPoints);
    const corners=Object.values(rooms).flat().map(([x,z])=>project(x,z));
    const xs=corners.map(p=>p[0]),ys=corners.map(p=>p[1]);
    const left=Math.min(...xs)-14,top=Math.min(...ys)-12;
    const w=Math.max(...xs)+14-left,h=Math.max(...ys)+20-top;
    const point=(x,z)=>{const [u,v]=project(x,z);return [u-left,v-top]};
    const canvas=document.createElement('canvas');
    const ratio=2280/Math.max(w,h);
    canvas.width=Math.ceil(w*ratio);canvas.height=Math.ceil(h*ratio);
    const ctx=canvas.getContext('2d');
    ctx.scale(canvas.width/w,canvas.height/h);
    ctx.translate(-left,-top);
    ctx.lineJoin='round';ctx.lineCap='round';
    function line(path,color,size,dash=[],y=0){
      ctx.beginPath();
      path.forEach(([x,z],i)=>{
        const [u,v]=project(x,z,y);
        if(i)ctx.lineTo(u,v);else ctx.moveTo(u,v);
      });
      ctx.strokeStyle=color;ctx.lineWidth=size;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]);
    }
    function face(points,fill,edge,width=.1) {
      ctx.beginPath();
      points.forEach(([x,y],i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
      ctx.closePath();
      if (fill) {ctx.fillStyle=fill;ctx.fill()}
      if (edge) {ctx.strokeStyle=edge;ctx.lineWidth=width;ctx.stroke()}
    }
    function platform(path,fill,edge,depth){
      const base=path.map(([x,z])=>project(x,z,-depth));
      const rim=path.map(([x,z])=>project(x,z));
      face(base,'#0a1b26','#54758c',1);
      for(let i=0;i<rim.length;i++){
        const j=(i+1)%rim.length;
        const p=rim[i],q=rim[j];
        if(q[0]<p[0])face([p,q,base[j],base[i]],p[1]>q[1]?'#162c40':'#25455e','#54758c',.75);
      }
      face(rim,fill,edge,1.8);
      // A low parapet along the far edges keeps the floor below the pins.
      for(let i=0;i<rim.length;i++){
        const j=(i+1)%rim.length;
        if(rim[j][0]<=rim[i][0])continue;
        const e=project(...path[i],5),f=project(...path[j],5);
        face([rim[i],rim[j],f,e],'#adcedc55',edge,.85);
      }
    }
    const joins=[...paths,[[222,13],[222,64]],[[264,93],[336,93]],[[229,534],[229,576]]];
    for(const [color,size,y] of [['#162c40',24,-7],['#85a8bb',24,-1],['#294b64',21,-1]]){
      for(const path of joins)line(path,color,size,[],y);
    }
    const fills={morning:'#375e78',creators:'#40627b',orbital:'#33536e',mankind:'#294b64',planets:'#385d77',park:'#375a75',partner:'#a47930'};
    for(const [room,path] of Object.entries(rooms)){
      platform(path,fills[room]||'#304e66',room==='partner'?'#ffcf69':'#adcedc',12);
      ctx.save();
      ctx.beginPath();
      path.forEach(([x,z],i)=>{const [u,v]=project(x,z);if(i)ctx.lineTo(u,v);else ctx.moveTo(u,v)});
      ctx.closePath();ctx.clip();
      for(let z=-30;z<655;z+=20)line([[0,z],[420,z]],'#adcedc29',.7);
      for(let x=0;x<420;x+=20)line([[x,-40],[x,655]],'#adcedc29',.7);
      ctx.restore();
    }
    function faces(node,x,z,size) {
      // Normalize each object in the original GLB's world coordinates.
      let l=Infinity,r=-Infinity,t=Infinity,h=-Infinity,base=Infinity,top=-Infinity;
      for(const {xyz} of node.parts)for(let k=0;k<xyz.length;k+=3){
        l=Math.min(l,xyz[k]);r=Math.max(r,xyz[k]);t=Math.min(t,xyz[k+2]);h=Math.max(h,xyz[k+2]);
        base=Math.min(base,xyz[k+1]);top=Math.max(top,xyz[k+1]);
      }
      const scale=size/Math.max(r-l,h-t,top-base);
      const put=(u,v,y)=>project(x+(u-(l+r)/2)*scale,z+(v-(t+h)/2)*scale,(y-base)*scale);
      const tris=[];
      node.parts.forEach(({xyz,idx},part) => {
        const points=[];
        for(let i=0;i<xyz.length;i+=3) points.push(put(xyz[i],xyz[i+2],xyz[i+1]));
        for(let i=0;i<idx.length;i+=3){
          const p=points[idx[i]],q=points[idx[i+1]],r=points[idx[i+2]];
          const ux=q[0]-p[0],uy=q[1]-p[1],uz=q[2]-p[2];
          const vx=r[0]-p[0],vy=r[1]-p[1],vz=r[2]-p[2];
          const nz=ux*vy-uy*vx;
          if(nz>=-1e-8)continue;
          const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz;
          const light=Math.max(0,(nx*.4+ny*.75-nz*.52)/Math.hypot(nx,ny,nz));
          tris.push({ps:[p,q,r],depth:(p[2]+q[2]+r[2])/3,part,light});
        }
      });
      return tris.sort((m,n)=>m.depth-n.depth);
    }
    const mixed=(v,lo,hi)=>'rgb('+lo.map((x,i)=>Math.round(x+v*(hi[i]-x))).join(',')+')';
    const objects=[
      ['AM_cafe.001',182,-8,56],['AM_conference.001',279,-6,55],
      ['EX_10',53,609,38],['EX_11',128,557,35],['EX_14',55,499,41],
      ['EX_17',224,533,41],['EX_50',231,466,33],['EX_44',172,220,38],
      ['EX_45',115,279,53],['EX_15',144,132,34],['EX_35',375,436,59],
      ['EX_36',228,136,68],['EX_25',357,106,52],['EX_27',369,177,49],
      ['AM_vitr_mem.001',237,592,46],['EX_33',297,351,42],['EX_23',378,318,44],
      ['EX_13',139,452,38],['EX_12',57,457,36],['EX_47',291,276,36]
    ];
    const geometry=objects.map(([name,x,z,size])=>{
      const node=mesh(name);
      return {node,tris:faces(node,x,z,size),depth:project(x,z)[2]};
    }).sort((m,n)=>m.depth-n.depth);
    for(const {node,tris} of geometry) {
      const exhibit=node.name.startsWith('EX_');
      const room=node.name.startsWith('AM_conference');
      for(const {ps,light,part} of tris) {
        const shade=exhibit?mixed(.16+.84*light,[58,91,117],[218,240,248]):
          room?mixed(light,[108,70,23],[255,227,154]):mixed(light,[38,66,92],[149,184,199]);
        face(ps,shade,exhibit && part!==0?'#d6edf666':shade,exhibit?.39:.22);
      }
    }
    for(const path of paths){
      line(path,'#102b3bd9',5.2);
      line(path,'#ffcf69',2.8,[6,6]);
    }
    const view={canvas,point,w,h};
    cache.set(overhead,view);
    return view;
  }
  return {make};
})();

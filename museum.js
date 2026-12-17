// Orthographic projection of the supplied GLB. Render the mesh once per
// viewpoint, then move its canvas and the HTML pins with the same camera.
const MuseumView = (() => {
  const cache = new Map();
  const mesh = name => window.museumMeshes.find(m => m.name === name);

  function make(overhead) {
    if (cache.has(overhead)) return cache.get(overhead);
    const ground = 1.33;
    const turn = overhead ? 0 : 35 * Math.PI/180;
    const elevation = overhead ? Math.PI/2 : 36 * Math.PI/180;
    const c = Math.cos(turn), s = Math.sin(turn), a = Math.sin(elevation), b = Math.cos(elevation);
    const project = (x,z,y=ground) => [c*x + s*z, a*(c*z - s*x) - b*y, b*(c*z - s*x)+a*y];
    const corners = [];
    for(const f of ['lower','upper'])for(const {xyz} of mesh('Floor_'+f).parts){
      for (let i=0;i<xyz.length;i+=3) corners.push(project(xyz[i],xyz[i+2],xyz[i+1]));
    }
    // Reserve room on the chart for the test marker outside the halls.
    for(const slot of Object.values(quest.map.stops)){
      if(slot.temporary)corners.push(project(slot.x,slot.z));
    }
    const xs = corners.map(p=>p[0]), ys = corners.map(p=>p[1]);
    const left = Math.min(...xs)-4, top = Math.min(...ys)-6;
    const w = Math.max(...xs)+4-left, h = Math.max(...ys)+4-top;
    const point = (x,z,y) => {const p = project(x,z,y); return [p[0]-left,p[1]-top]};
    const canvas = document.createElement('canvas');
    const ratio = Math.min(32,2920/Math.max(w,h));
    canvas.width = Math.ceil(w*ratio);
    canvas.height = Math.ceil(h*ratio);
    const ctx = canvas.getContext('2d');
    ctx.scale(canvas.width/w,canvas.height/h);
    ctx.translate(-left,-top);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    function face(points,fill,edge,width=.1) {
      ctx.beginPath();
      points.forEach(([x,y],i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
      ctx.closePath();
      if (fill) {ctx.fillStyle=fill;ctx.fill()}
      if (edge) {ctx.strokeStyle=edge;ctx.lineWidth=width;ctx.stroke()}
    }
    // Extract the silhouettes and creases. Edges shared by two coplanar
    // triangles disappear, while the ribs of the supplied models remain.
    function edges(tris,stroke,line,angle=0) {
      const pairs=new Map(), limit=angle?Math.cos(angle*Math.PI/180):-2;
      for(const {ps,normal} of tris)for(let i=0;i<3;i++){
        const p=ps[i],q=ps[(i+1)%3];
        const key=p.tag<q.tag?p.tag+'/'+q.tag:q.tag+'/'+p.tag;
        const first=pairs.get(key);
        if(!first){pairs.set(key,{p,q,normal,visible:true});continue}
        const n=first.normal;
        first.visible=n[0]*normal[0]+n[1]*normal[1]+n[2]*normal[2]<limit;
      }
      ctx.beginPath();
      for(const {p,q,visible} of pairs.values()){
        if(!visible)continue;
        ctx.moveTo(p[0],p[1]);ctx.lineTo(q[0],q[1]);
      }
      ctx.strokeStyle=stroke;ctx.lineWidth=line;ctx.stroke();
    }
    function faces(node,dx=0) {
      const tris=[];
      // Use the two wings together, on one common datum.
      const lift=node.floor==='lower'?1:0;
      node.parts.forEach(({xyz,idx},part) => {
        const points=[];
        for(let i=0;i<xyz.length;i+=3){
          const p=project(xyz[i]+dx,xyz[i+2],xyz[i+1]+lift);
          p.tag=p.map(v=>Math.round(v*1000)).join(',');
          points.push(p);
        }
        for(let i=0;i<idx.length;i+=3){
          const p=points[idx[i]],q=points[idx[i+1]],r=points[idx[i+2]];
          const ux=q[0]-p[0],uy=q[1]-p[1],uz=q[2]-p[2];
          const vx=r[0]-p[0],vy=r[1]-p[1],vz=r[2]-p[2];
          const nz=ux*vy-uy*vx;
          if(nz>=-1e-8)continue;
          const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz;
          const len=Math.hypot(nx,ny,nz);
          const normal=[nx/len,ny/len,nz/len];
          const light=Math.max(0,(nx*.4+ny*.75-nz*.52)/len);
          tris.push({ps:[p,q,r],depth:(p[2]+q[2]+r[2])/3,part,light,normal});
        }
      });
      return tris.sort((m,n)=>m.depth-n.depth);
    }
    function surface(tris,fill,edge,width) {
      for(const {ps} of tris)face(ps,fill,fill,.055);
      edges(tris,edge,width);
    }
    const floorTriangles=[];
    function nearestFloor(x,y){
      let min=Infinity,dx=0,dy=0;
      for(const tri of floorTriangles){
        let inside=true;
        for(let i=0;i<3;i++){
          const [u,v]=tri[i],[p,q]=tri[(i+1)%3];
          const tx=p-u,ty=q-v;
          if(tx*(y-v)-ty*(x-u)>0)inside=false;
          const t=Math.max(0,Math.min(1,((x-u)*tx+(y-v)*ty)/(tx*tx+ty*ty||1)));
          const px=u+tx*t-x,py=v+ty*t-y,d=px*px+py*py;
          if(d<min){min=d;dx=px;dy=py}
        }
        if(inside)return [0,0];
      }
      return [dx,dy];
    }
    const objects=window.museumMeshes;
    for(const f of ['lower','upper']){
      const shell=faces(mesh('Floor_'+f));
      for(const {ps,part} of shell)if(!part)face(ps,'#08090d','#39414f',.045);
      const floors=shell.filter(t=>t.part===1);
      for(const {ps} of floors)floorTriangles.push(ps.map(([u,v])=>[u-left,v-top]));
      surface(floors,'#151a23','#bfc9d970',.12);
      for(const node of objects.filter(m=>m.floor===f&&m.name.startsWith('Zone_'))){
        const tris=faces(node).filter(t=>t.light>.7);
        surface(tris,'#222838','#bfc9d989',.12);
        edges(tris,'#bfc9d91f',.5);
      }
    }
    // The café and the realme space occupy the conference platform.
    function pad(x0,x1,z0,z1,fill,edge='#bfc9d982'){
      face([[x0,z0],[x1,z0],[x1,z1],[x0,z1]].map(([x,z])=>project(x,z)),fill,edge,.14);
    }
    pad(10.4,12.6,-57,-46.8,'#292f3e');
    pad(4,16,-64.3,-56.6,'#242b3a');
    pad(16,30.3,-64.3,-56.6,'#4e4029','#ffcf69');
    for(const stair of ['Stairs_L','Stairs_R']){
      const tris=faces(mesh(stair));
      for(const {ps} of tris)face(ps,'#242b3a');
      edges(tris,'#bfc9d973',.11,20);
    }

    // Only the order and intermediate walkways belong to the quest. The
    // museum geometry is unchanged. The two sets of anchors share a camera.
    const stops=quest.sectors.map(({id})=>quest.map.stops[id]);
    const line=new Path2D();
    line.moveTo(...project(stops[0].x,stops[0].z).slice(0,2));
    quest.map.via.forEach((via,i)=>{
      const next=stops[i+1];
      for(const [x,z] of [...via,[next.x,next.z]]){
        const [u,v]=project(x,z);line.lineTo(u,v);
      }
    });
    ctx.strokeStyle='#06080c9c';ctx.lineWidth=.47;ctx.stroke(line);
    ctx.strokeStyle='#ffcf69';ctx.lineWidth=.23;
    ctx.setLineDash([.68,.74]);ctx.stroke(line);ctx.setLineDash([]);

    const models=objects.filter(m=>/^(EX_|AM_)/.test(m.name)&&!m.name.startsWith('AM_vitr'));
    const geometry=models.map(node=>{
      const dx=node.name.startsWith('AM_cafe')?-12.2:node.name.startsWith('AM_conference')?13.7:node.name==='EX_14' ? .5 : 0;
      const tris=faces(node,dx);
      const bounds={l:Infinity,r:-Infinity,t:Infinity,b:-Infinity};
      for(const {xyz} of node.parts)for(let i=0;i<xyz.length;i+=3){
        bounds.l=Math.min(bounds.l,xyz[i]+dx);bounds.r=Math.max(bounds.r,xyz[i]+dx);
        bounds.t=Math.min(bounds.t,xyz[i+2]);bounds.b=Math.max(bounds.b,xyz[i+2]);
      }
      const x=(bounds.l+bounds.r)/2,z=(bounds.t+bounds.b)/2;
      return {node,tris,center:project(x,z),r:Math.max(bounds.r-bounds.l,bounds.b-bounds.t)*.55};
    }).sort((a,b)=>a.center[2]-b.center[2]);
    for(const {node,tris,center,r} of geometry){
      const exhibit=node.name.startsWith('EX_');
      if(exhibit&&r<4.2){
        ctx.beginPath();ctx.ellipse(center[0],center[1],r+.2,(r+.2)*a,0,0,Math.PI*2);
        ctx.strokeStyle='#bfe0ff72';ctx.lineWidth=.11;ctx.stroke();
      }
      for(const {ps,light} of tris){
        ctx.globalAlpha=exhibit ? .17+light*.23 : .16;
        face(ps,exhibit?'#8fc4ff':'#bfc9d9');
      }
      ctx.globalAlpha=1;
      edges(tris,exhibit?'#bfe0ffc9':'#bfc9d978',exhibit ? .095 : .08,exhibit?30:20);
    }
    const view={canvas,point,w,h,nearestFloor};
    cache.set(overhead,view);
    return view;
  }
  return {make};
})();

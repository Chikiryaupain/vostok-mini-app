// Keep projected geometry for each view. Only the camera's current window
// needs a bitmap, even at maximum zoom on a high-density phone.
const MuseumView = (() => {
  const cache = new Map();
  const schedule = fn => window.requestIdleCallback ? window.requestIdleCallback(fn) : setTimeout(fn,32);
  // Prepare the first view while the visitor reads the mission briefing.
  window.addEventListener?.('load',()=>{
    if(!cache.has(false) && document.querySelector('.app-shell:is([data-screen="welcome"],[data-screen="briefing"],[data-screen="instructions"])')){
      setTimeout(()=>schedule(()=>make(false)),750);
    }
  },{once:true});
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
    // The floor, route and individual exhibits are in painter's order.
    // Keep the paths so zooming never has to project or sort the GLB again.
    const layers=[{paths:[],x0:-Infinity,x1:Infinity,y0:-Infinity,y1:Infinity}];
    function add(path,fill,edge,width,alpha=1,dash=null) {
      layers[0].paths.push({path,fill,edge,width,alpha,dash});
    }
    function face(points,fill,edge,width=.1,alpha=1) {
      const path=new Path2D();
      points.forEach(([x,y],i) => i ? path.lineTo(x,y) : path.moveTo(x,y));
      path.closePath();
      add(path,fill,edge,width,alpha);
    }
    // Extract the silhouettes and creases. Edges shared by two coplanar
    // triangles disappear, while the ribs of the supplied models remain.
    function edges(tris,stroke,line,angle=0,clip=null,target=layers[0]) {
      const pairs=new Map(), limit=angle?Math.cos(angle*Math.PI/180):-2;
      for(const {ps,normal,material} of tris)for(let i=0;i<3;i++){
        const p=ps[i],q=ps[(i+1)%3];
        const key=p.tag<q.tag?p.tag+'/'+q.tag:q.tag+'/'+p.tag;
        const first=pairs.get(key);
        if(!first){pairs.set(key,{p,q,normal,material,visible:true});continue}
        const n=first.normal;
        first.visible=(clip && material!==first.material)||n[0]*normal[0]+n[1]*normal[1]+n[2]*normal[2]<limit;
      }
      const path=new Path2D();
      for(const {p,q,visible} of pairs.values()){
        if(!visible)continue;
        if(clip)clip(path,p,q);
        else {path.moveTo(p[0],p[1]);path.lineTo(q[0],q[1])}
      }
      target.paths.push({path,edge:stroke,width:line,alpha:1});
    }
    // The map has two fixed cameras. Clip the contour segments against the
    // projected mesh once per view, so a pinch only scales vector paths.
    function visibility(models) {
      const grid=new Map();
      const cell=(x,y)=>x*1024+y;
      function visit(x0,y0,x1,y1,fn){
        for(let x=Math.floor(x0);x<=x1;x++)for(let y=Math.floor(y0);y<=y1;y++)fn(cell(x,y));
      }
      let order=0;
      for(const {tris} of models)for(const tri of tris){
        tri.order=order++;
        const [p,q,r]=tri.ps;
        const x0=Math.min(p[0],q[0],r[0]),x1=Math.max(p[0],q[0],r[0]);
        const y0=Math.min(p[1],q[1],r[1]),y1=Math.max(p[1],q[1],r[1]);
        tri.x0=x0;tri.x1=x1;tri.y0=y0;tri.y1=y1;
        tri.maxDepth=Math.max(p[2],q[2],r[2]);
        visit(x0,y0,x1,y1,key=>{
          if(!grid.has(key))grid.set(key,[]);
          grid.get(key).push(tri);
        });
      }
      // Clip the parameter interval [0,1] to the triangle's three sides
      // and the half-space behind its plane. Ignore coplanar/same edges.
      function occlude(p,q,tri,spans) {
        const {ps,normal}=tri;
        const a=ps[0],nx=normal[0],ny=normal[1],nz=normal[2];
        const d0=nx*(p[0]-a[0])+ny*(p[1]-a[1])+nz*(p[2]-a[2])-.0001;
        const d1=nx*(q[0]-a[0])+ny*(q[1]-a[1])+nz*(q[2]-a[2])-.0001;
        if(d0<=0&&d1<=0)return;
        let lo=d0<0 ? d0/(d0-d1) : 0, hi=d1<0 ? d0/(d0-d1) : 1;
        for(let i=0;i<3;i++){
          const u=ps[i],v=ps[(i+1)%3],dx=v[0]-u[0],dy=v[1]-u[1];
          const s=(p[0]-u[0])*dy-(p[1]-u[1])*dx;
          const t=(q[0]-u[0])*dy-(q[1]-u[1])*dx;
          if(s<0&&t<0)return;
          if(s<0)lo=Math.max(lo,s/(s-t));
          if(t<0)hi=Math.min(hi,s/(s-t));
          if(hi<=lo)return;
        }
        for(let i=spans.length-2;i>=0;i-=2){
          const l=spans[i],r=spans[i+1];
          if(lo>=r||hi<=l)continue;
          if(lo<=l&&hi>=r)spans.splice(i,2);
          else if(lo<=l)spans[i]=hi;
          else if(hi>=r)spans[i+1]=lo;
          else spans.splice(i+1,0,lo,hi);
        }
      }
      let stamp=0;
      const spans=[];
      function segment(path,p,q){
        const x0=Math.min(p[0],q[0]),x1=Math.max(p[0],q[0]);
        const y0=Math.min(p[1],q[1]),y1=Math.max(p[1],q[1]);
        const z0=Math.min(p[2],q[2]);
        spans.length=0;spans.push(0,1);stamp++;
        visit(x0,y0,x1,y1,key=>{
          const bucket=grid.get(key);
          if(!bucket)return;
          for(const tri of bucket){
            if(!spans.length)return;
            if(tri.seen===stamp)continue;
            tri.seen=stamp;
            if(tri.maxDepth<z0||tri.x1<x0||tri.x0>x1||tri.y1<y0||tri.y0>y1)continue;
            occlude(p,q,tri,spans);
          }
        });
        const dx=q[0]-p[0],dy=q[1]-p[1];
        for(let i=0;i<spans.length;i+=2){
          const l=spans[i],r=spans[i+1];
          if((r-l)*(Math.abs(dx)+Math.abs(dy))<.003)continue;
          path.moveTo(p[0]+l*dx,p[1]+l*dy);
          path.lineTo(p[0]+r*dx,p[1]+r*dy);
        }
      }
      // A triangle's centre cannot tell which surface is in front near an
      // intersection (e.g. the mast passes through the reflector). Subtract
      // exactly the portions behind a nearer face, before grouping by colour.
      function hasArea(poly){
        let area=0,p=poly[poly.length-1];
        for(const q of poly){area+=q[0]*p[1]-p[0]*q[1];p=q}
        return area>1e-5;
      }
      function subtract(poly,mask,output) {
        const {ps,normal}=mask;
        const start=output.length;
        let inside=poly;
        for(let i=-1;i<3;i++){
          let x,y,z,c;
          if(i<0){
            [x,y,z]=normal;
            c=-(x*ps[0][0]+y*ps[0][1]+z*ps[0][2])-.0001;
          }else{
            const u=ps[i],v=ps[(i+1)%3];
            x=v[1]-u[1];y=u[0]-v[0];z=0;c=1e-9-x*u[0]-y*u[1];
          }
          let count=0;
          for(let j=0;j<inside.length;j++){
            const p=inside[j];
            if(x*p[0]+y*p[1]+z*p[2]+c>0)count++;
          }
          if(!count){
            // The whole subject was outside at least one plane.
            output.length=start;output.push(poly);return;
          }
          if(count===inside.length)continue;
          const keep=[],cut=[];
          let p=inside[inside.length-1],s=x*p[0]+y*p[1]+z*p[2]+c;
          for(const q of inside){
            const t=x*q[0]+y*q[1]+z*q[2]+c;
            if((s>0)!==(t>0)){
              const k=s/(s-t);
              const hit=[p[0]+k*(q[0]-p[0]),p[1]+k*(q[1]-p[1]),p[2]+k*(q[2]-p[2])];
              cut.push(hit);keep.push(hit);
            }
            (t>0 ? cut : keep).push(q);
            p=q;s=t;
          }
          if(hasArea(keep))output.push(keep);
          inside=cut;
        }
      }
      function polygons(tri){
        let parts=[tri.ps],next=[];
        const z0=Math.min(tri.ps[0][2],tri.ps[1][2],tri.ps[2][2]);
        stamp++;
        visit(tri.x0,tri.y0,tri.x1,tri.y1,key=>{
          for(const other of grid.get(key)){
            if(!parts.length)return;
            // Later faces will cover this one in normal painter's order.
            // Only already-painted geometry needs protection against overdraw.
            if(other.order>=tri.order||other.seen===stamp)continue;
            other.seen=stamp;
            if(other.maxDepth<=z0||other.x1<=tri.x0||other.x0>=tri.x1||other.y1<=tri.y0||other.y0>=tri.y1)continue;
            next.length=0;
            for(const part of parts)subtract(part,other,next);
            const tmp=parts;parts=next;next=tmp;
          }
        });
        return parts;
      }
      return {segment,polygons};
    }

    // Use the same light and blue range as the approved EX_16 study.
    function color({normal,material}){
      const [x,y,z]=normal;
      const level=Math.round(64*(material+.25*Math.max(0,.55*x+.78*y-.29*z)+.06*Math.max(0,-x)))/64;
      return 'rgb('+Math.round(34+109*level)+','+Math.round(40+156*level)+','+Math.round(56+199*level)+')';
    }
    function finish(node,part,index,top){
      if(node.name==='EX_16'){
        if(part===2)return .135;
        if(part===1)return index>=130 ? .55 : index>=98 ? .46 : top>5.7 ? .24 : .20;
        return index>=64 ? .5 : index>=48 ? .35 : top<1.51 ? .22 : .32;
      }
      return [.22,.29,.19,.27][part%4];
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
          const material=finish(node,part,idx[i],Math.max(xyz[idx[i]*3+1],xyz[idx[i+1]*3+1],xyz[idx[i+2]*3+1]));
          tris.push({ps:[p,q,r],material,depth:(p[2]+q[2]+r[2])/3,part,light,normal});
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
    add(line,null,'#06080c9c',.47);
    add(line,null,'#ffcf69',.23,1,[.68,.74]);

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
    // Rings live on the floor, underneath every object, including neighbours.
    const exhibits=geometry.filter(m=>m.node.name.startsWith('EX_'));
    for(const {center,r} of exhibits){
      if(r>=4.2)continue;
      const path=new Path2D();
      path.ellipse(center[0],center[1],r+.2,(r+.2)*a,0,0,Math.PI*2);
      add(path,null,'#bfe0ff72',.11);
    }
    // Amenities keep the subdued grey linework of the rooms.
    for(const {node,tris} of geometry){
      if(!node.name.startsWith('AM_'))continue;
      for(const tri of tris)face(tri.ps,'#bfc9d9',null,0,.16);
      edges(tris,'#bfc9d978',.08,20);
    }
    let clip=visibility(exhibits);
    function prepare(layer,tris){
      let lastFill,path;
      for(const tri of tris){
        const pieces=clip.polygons(tri);
        if(!pieces.length)continue;
        const fill=color(tri);
        if(lastFill!==fill){
          path=new Path2D();
          layer.paths.push({path,fill,edge:fill,width:.035,alpha:1});
          lastFill=fill;
        }
        for(const piece of pieces){
          path.moveTo(piece[0][0],piece[0][1]);
          for(let i=1;i<piece.length;i++)path.lineTo(piece[i][0],piece[i][1]);
          path.closePath();
        }
      }
      edges(tris,'#a6c3df',.078,35,clip.segment,layer);
      layer.prepare=null;
    }
    for(const {tris} of exhibits){
      const layer={paths:[],x0:Infinity,x1:-Infinity,y0:Infinity,y1:-Infinity};
      for(const t of tris){
        layer.x0=Math.min(layer.x0,t.x0);layer.x1=Math.max(layer.x1,t.x1);
        layer.y0=Math.min(layer.y0,t.y0);layer.y1=Math.max(layer.y1,t.y1);
      }
      layer.prepare=()=>prepare(layer,tris);
      layers.push(layer);
    }
    // Draw the current screen first. Cache offscreen exhibits individually
    // between frames so opening the map needn't wait for every hall.
    function warm(){
      const layer=layers.find(l=>l.prepare);
      if(!layer){clip=null;return}
      layer.prepare();
      schedule(warm);
    }
    schedule(warm);

    let firstDraw=true;
    function draw(ctx,scale,x,y) {
      if(firstDraw){
        firstDraw=false;
        if(!overhead && !cache.has(true))setTimeout(()=>schedule(()=>make(true)),700);
      }
      const {width,height}=ctx.canvas;
      ctx.resetTransform();
      ctx.clearRect(0,0,width,height);
      ctx.setTransform(scale,0,0,scale,x-left*scale,y-top*scale);
      ctx.lineJoin='round';
      ctx.lineCap='round';
      // Cull entire exhibits, allowing for the outer half of their stroke.
      const x0=left-x/scale-.25,y0=top-y/scale-.25;
      const x1=left+(width-x)/scale+.25,y1=top+(height-y)/scale+.25;
      for(const layer of layers){
        if(layer.x1<x0||layer.x0>x1||layer.y1<y0||layer.y0>y1)continue;
        if(layer.prepare)layer.prepare();
        for(const {path,fill,edge,width,alpha,dash} of layer.paths){
          ctx.globalAlpha=alpha;
          if(fill){ctx.fillStyle=fill;ctx.fill(path)}
          if(edge){
            ctx.strokeStyle=edge;
            // Keep fine contours legible in the overview as well.
            ctx.lineWidth=fill ? width : Math.max(width,.85/scale);
            if(dash)ctx.setLineDash(dash);
            ctx.stroke(path);
            if(dash)ctx.setLineDash([]);
          }
        }
      }
      ctx.globalAlpha=1;
    }
    const view={draw,point,w,h,nearestFloor};
    cache.set(overhead,view);
    return view;
  }
  return {make};
})();

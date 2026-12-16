(() => {
  'use strict';
  const canvas = document.querySelector('.map-world .floor-model');
  if (!canvas) return;

  // The coordinate system matches the 1868 × 2560 survey used by the DOM pins.
  // Build once, in local coordinates. Zoom and pan move the entire map as a unit.
  const width = 1868, height = 2560;
  // Self-contained so the exact same geometry runs in the worker and fallback.
  function drawFloor(c, highlight) {
    // Orthographic camera, facing north, 76° above the horizontal. Compensate
    // for the foreshortening of the surveyed XY floor so all markers stay exact.
    const tilt = 14 * Math.PI / 180;
    const rise = Math.sin(tilt), depth = Math.cos(tilt);
    const project = ([x,y,z]) => [x,y * depth - z * rise];
    const vertex = (x,y,z) => [x,y/depth,z];
    const tau = 2 * Math.PI;
    const paper = '#edf2f6', panel = '#929eaa', graphite = '#3e4853', steel = '#677580';
    const black = '#252d36', white = '#ffffff';

    // Flat and faceted shading. Mesh sides are lit from the upper left.
    function lit(col, factor) {
      const n = parseInt(col.slice(1),16);
      const channel = shift => Math.min(255,Math.round(((n >> shift) & 255) * factor));
      return 'rgb('+channel(16)+','+channel(8)+','+channel(0)+')';
    }
    function contour(points,closed=true) {
      const p = new Path2D();
      p.moveTo(...points[0]);
      for (let i=1;i<points.length;i++) p.lineTo(...points[i]);
      if (closed) p.closePath();
      return p;
    }
    function flat(p, fill, stroke, weight=1) {
      if (fill) { c.fillStyle = fill; c.fill(p); }
      if (stroke) { c.strokeStyle = stroke; c.lineWidth = weight; c.stroke(p); }
    }
    function slab(points,z) {
      return contour(points.map(([x,y])=>project(vertex(x,y,z))));
    }
    function polygon(points,fill,edge,weight) {
      flat(contour(points),fill,edge,weight);
    }
    function line(points,weight,col) {
      flat(contour(points,false),null,col,weight);
    }
    function rect(x,y,w,h,angle=0) {
      const s = Math.sin(angle), k = Math.cos(angle);
      return [[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]].map(
        ([u,v])=>[x+u*k-v*s,y+u*s+v*k]);
    }
    function ring(x,y,r,n=20,angle=0) {
      return Array.from({length:n},(_,i)=>{
        const a = i*tau/n+angle;
        return [x+Math.cos(a)*r,y+Math.sin(a)*r];
      });
    }
    function extrude(points,base,top,col,edge,weight=1) {
      const bottom = points.map(([x,y])=>project(vertex(x,y,base)));
      const cap = points.map(([x,y])=>project(vertex(x,y,top)));
      for (let i=0;i<points.length;i++) {
        const j = (i+1)%points.length;
        const dx = bottom[j][0]-bottom[i][0], dy = bottom[j][1]-bottom[i][1];
        if (dx>=0) continue; // Hidden faces, clockwise winding in screen space.
        const tone = lit(col,.62 - .2*dy/Math.hypot(dx,dy));
        polygon([bottom[i],bottom[j],cap[j],cap[i]],tone,tone,.8);
      }
      flat(contour(cap),col,edge,weight);
    }
    function box(x,y,w,h,z,col,angle=0,base=0) {
      extrude(rect(x,y,w,h,angle),base,z,col,lit(col,1.14),1.2);
    }
    function drum(x,y,r,z,col,base=0,n=r<10?10:20) {
      extrude(ring(x,y,r,n),base,z,col,lit(col,1.17),1);
    }
    function gradient(x,y,u,v,stops) {
      const g = c.createLinearGradient(x,y,u,v);
      stops.forEach((v,i)=>g.addColorStop(i/(stops.length-1),v));
      return g;
    }
    // Orthographic contact shadows, plus a separate soft cast from high parts.
    function cast(path,dx,dy,blur,color) {
      c.save();
      c.shadowColor=color; c.shadowOffsetX=dx; c.shadowOffsetY=dy;
      c.shadowBlur=blur;
      flat(path,color);
      c.restore();
    }
    function contact(x,y,w,h,angle=0) {
      c.save();
      c.translate(x+5,y+7);
      c.rotate(angle); c.scale(w*.88,h*.87);
      const a = c.createRadialGradient(0,0,.03,0,0,1);
      a.addColorStop(0,'#1c2633b0'); a.addColorStop(.4,'#1c263379');
      a.addColorStop(.72,'#1c26332d'); a.addColorStop(1,'#1c263300');
      c.fillStyle=a;c.fillRect(-1,-1,2,2);
      c.restore();
    }

    // Architectural footprint. The two interior courtyards are transparent.
    const back = [[488,358],[722,358],[731,309],[1467,309],[1478,457],[1267,457],
      [1345,922],[1509,922],[1522,1075],[1247,1075],[1153,466],[711,466],[595,1075],
      [347,1075],[358,924],[521,924],[579,588],[488,588]];
    const school = [[348,1074],[597,1074],[528,1445],[697,1445],[676,1567],[310,1567]];
    const wing = [[1248,1075],[1523,1075],[1559,1567],[1379,1567],[1379,1252],[1276,1252]];
    const service = [[1092,1563],[1211,1563],[1301,2083],[1194,2083]];
    const cinema = [[830,1181],[1038,1181],[1086,1445],[782,1445]];
    const cafe = [[1000,164],[1456,164],[1468,308],[1000,308]];
    const annex = [[1462,200],[1733,200],[1733,407],[1462,407]];
    const corridor = [[484,2083],[1386,2083],[1399,2163],[470,2163]];
    const lobby = [[658,2162],[1212,2162],[1255,2406],[614,2406]];
    const leftStair = [[517,769],[648,769],[648,927],[517,927]];
    const rightStair = [[1349,1002],[1467,1002],[1467,1075],[1349,1075]];
    const gallery = [[700,461],[1162,461],[1297,1250],[1380,1250],[1380,1567],
      [1104,1567],[1195,2083],[565,2083],[678,1444],[1191,1444],[1040,590],
      [824,590],[708,1250],[561,1250]];
    const deck = [
      [back, '#404853','#515a64','#303842'],
      [school,'#9aa5b1','#c4ccd6','#a3acb8'],
      [wing,'#9da8b4','#c6ced7','#a1acb9'],
      [service,'#98a5b2','#c0cbd5','#9ba7b3'],
      [corridor,'#b4bdc8','#d1d9e3','#a9b5c2'],
      [cinema,'#bec9d5','#eef3f8','#c7d0db'],
      [cafe,'#a4afbb','#d8e1e9','#bfc9d3'],
      [annex,'#c4b391','#ead7ab','#beaa82'],
      [lobby,'#c3cdd8','#eaf0f6','#ced7e1'],
      [gallery,'#cbd7e3','#f1f5fa','#d5dfe9'],
      [leftStair,'#b7c1cd','#e6edf3','#bac4d0'],
      [rightStair,'#b7c1cd','#e6edf3','#bac4d0']
    ];
    const footprint = new Path2D();
    for(const [floor] of deck) footprint.addPath(contour(floor));
    cast(footprint,0,0,88,'#d7e8f74d');
    cast(footprint,6,25,30,'#020812e0');
    for (const [floor,shade,middle,light] of deck) {
      const xs=floor.map(p=>p[0]), ys=floor.map(p=>p[1]);
      const x=Math.min(...xs), y=Math.min(...ys), w=Math.max(...xs)-x, h=Math.max(...ys)-y;
      extrude(floor,-54,0,shade,'#586b8166',2);
      const p = contour(floor);
      const surface=gradient(x,y,x+w*.52,y+h,[shade,middle,light]);
      flat(p,surface);
      c.save();
      c.clip(p);
      c.lineWidth=1.5;
      c.strokeStyle='#27384915';
      c.beginPath();
      for(let i=0; i<x+w; i+=68) {c.moveTo(i,y);c.lineTo(i,y+h);}
      for(let i=0; i<y+h; i+=68) {c.moveTo(x,i);c.lineTo(x+w,i);}
      c.stroke();
      // Recessed floor edge.
      flat(p,null,'#3241531b',18);
      c.restore();
    }

    // Door gaps are explicit; no wall occludes the walkway between stops.
    const darkWalls = [
      [[547,768],[579,588],[488,588],[488,358],[722,358],[731,309],[1467,309],[1477,457],[1267,457],[1345,920],[1510,920],[1522,1075]],
      [[347,1075],[358,924],[516,924]],[[1134,310],[1159,458]],
      [[718,365],[706,455]],[[1270,460],[1262,460]],[[1172,460],[1164,460]],
      [[595,1008],[608,931]],[[1346,927],[1347,1001]]
    ];
    const walls = [
      [[1461,225],[1456,164],[1000,164],[1000,308],[1190,308]],
      [[1266,308],[1468,308],[1465,274]],[[1177,164],[1177,215]],[[1177,267],[1177,308]],
      [[647,768],[700,461],[1162,461],[1274,1112]],
      [[1284,1171],[1297,1250],[1480,1250]],[[1380,1250],[1380,1469]],[[1380,1504],[1380,1567]],
      [[1310,1074],[1523,1074],[1559,1567],[1215,1567]],[[1191,1445],[1040,590],
        [824,590],[708,1250],[561,1250],[618,927]],
      [[1160,1250],[1174,1250]],[[1262,1250],[1297,1250]],
      [[348,1074],[596,1074]],[[561,1250],[526,1445],[834,1445]],
      [[782,1445],[830,1181],[1038,1181],[1086,1445]],[[1031,1445],[1191,1445]],
      [[348,1074],[310,1567],[659,1567],[566,2083]],
      [[1105,1566],[1194,2083]],[[1105,1566],[1213,1566],[1301,2083]],
      [[731,2083],[484,2083],[470,2163],[883,2163]],[[832,2083],[885,2083]],
      [[980,2163],[1399,2163],[1386,2083],[1131,2083]],[[983,2083],[1039,2083]],
      [[658,2163],[614,2406],[881,2406]],[[981,2406],[1255,2406],[1212,2163]],
      [[517,927],[517,769],[648,769]],[[1349,1075],[1349,1002],[1467,1002],[1467,1075]]
    ];
    const partnerWall=[[[1462,229],[1462,200],[1733,200],[1733,407],[1462,407],[1462,272]]];
    function rails(lines,thickness) {
      return lines.flatMap(path=>path.slice(1).map(([x,y],i)=>{
        const [u,v]=path[i];
        return rect((x+u)/2,(y+v)/2,Math.hypot(x-u,y-v)+thickness*.78,thickness,Math.atan2(y-v,x-u));
      }));
    }
    const partitions=[
      [rails(darkWalls,9),38,'#768392'],
      [rails(walls,12),48,'#f8fbff'],
      [rails(partnerWall,11),48,'#f5da99']
    ];
    const allWalls = new Path2D();
    for (const [parts] of partitions) for(const points of parts) allWalls.addPath(contour(points));
    c.save(); c.clip(footprint);
    cast(allWalls,11,17,21,'#29394891');
    cast(allWalls,2,4,8,'#20293899');
    c.restore();

    // Tiny turned models: the profile is swept around a horizontal local
    // axis. Each illuminated quadrilateral is projected and back-face culled.
    function lathe(x,y,z,angle,profile,col,sides=16) {
      const sa=Math.sin(angle), ca=Math.cos(angle);
      function at(u,r,t) {
        const v=r*Math.cos(t);
        return project(vertex(x+u*ca-v*sa,y+u*sa+v*ca,z+r*Math.sin(t)));
      }
      for(let j=1; j<profile.length; j++){
        const [u,r]=profile[j-1], [v,s]=profile[j];
        const slope = (s-r)/(v-u);
        const length = Math.hypot(1,slope);
        for(let i=0;i<sides;i++){
          const a=tau*i/sides,b=tau*(i+1)/sides,t=(a+b)/2;
          const nx=(-slope*ca-Math.cos(t)*sa)/length;
          const ny=(-slope*sa+Math.cos(t)*ca)/length;
          const nz=Math.sin(t)/length;
          if (ny*rise+nz*depth<=0) continue;
          const diffuse=Math.max(0,-nx*.38-ny*.6+nz*.7);
          const specular=Math.pow(Math.max(0,-nx*.22-ny*.34+nz*.91),12);
          const tone=lit(col,.56+diffuse*.56+specular*.31);
          polygon([at(u,r,a),at(v,s,a),at(v,s,b),at(u,r,b)],tone,tone,.7);
        }
      }
    }
    function sphere(x,y,r,z,col) {
      const profile=[];
      const n = r<16 ? 7 : 12;
      for(let i=0;i<=n;i++) profile.push([-r*Math.cos(i*Math.PI/n),r*Math.sin(i*Math.PI/n)]);
      lathe(x,y,z,0,profile,col,n*2);
    }

    function benches(x,y,count,angle=0,col=panel) {
      for(let i=0;i<count;i++){
        const X=x-43*i*Math.sin(angle), Y=y+43*i*Math.cos(angle);
        contact(X,Y,35,27,angle);
        box(X,Y,17,29,22,steel,angle);
        box(X,Y,20,30,27,col,angle,22);
      }
    }
    function steps(x,y,w,n) {
      for(let i=0;i<n;i++) {
        const h=4+i*3, t=y+i*15;
        box(x,t,w,15,h,'#cad3dd',0,h-4);
        line([[x-w/2,t+6-h*rise],[x+w/2,t+6-h*rise]],2,white);
      }
    }
    function panelArray(x,y,w,h,ang,z,col) {
      box(x,y,w,h,z,col,ang,z-6);
      const n = Math.round(w/14);
      for(let i=1;i<n;i++){
        const offset=(i/n-.5)*w;
        box(x+offset*Math.cos(ang),y+offset*Math.sin(ang),1,h,z+1,panel,ang,z);
      }
    }
    function satellite(x,y,s,angle,dark=false) {
      const col=dark ? steel : '#ced7df', body=dark ? '#596471' : panel;
      const at=(u,v)=>[x+s*(u*Math.cos(angle)-v*Math.sin(angle)),y+s*(u*Math.sin(angle)+v*Math.cos(angle))];
      contact(x,y,152*s,157*s,angle);
      for(const v of [-58,58]) {
        box(...at(0,v),108*s,5*s,s*19,body,angle,11*s);
        for(const u of [-34,34]) {
          panelArray(...at(u,v),42*s,14*s,angle,s*22,dark ? black : graphite);
        }
      }
      lathe(x,y,21*s,angle+Math.PI/2,
        [[-71,0],[-69,9],[-46,12],[-42,9],[-19,8],[-15,12],[13,12],[19,8],[42,8],[53,12],[69,10],[71,0]]
          .map(pair=>pair.map(value=>s*value)),col);
      for(const v of [-49,-27,25,48]) box(...at(0,v),20*s,4*s,29*s,body,angle,25*s);
      sphere(...at(0,-11),15*s,24*s,body);
      sphere(...at(0,15),11*s,24*s,col);
    }
    function lander(x,y,r,dark=false) {
      const col=dark ? steel : '#cad4dd';
      contact(x,y,2.4*r,2.4*r);
      drum(x,y,r,14,dark ? black : steel);
      drum(x,y,r*.79,16,dark ? graphite : panel,14);
      for(const [u,v] of ring(x,y,r*.65,4,.79)) {
        const a=Math.atan2(v-y,u-x);
        box((x+u)/2,(y+v)/2,r*.76,r*.13,24,col,a,18);
        drum(u,v,r*.13,23,col,16,10);
      }
      drum(x,y,r*.49,30,col,16,8);
      sphere(x,y,r*.4,33,dark ? panel : paper);
    }
    function antenna(x,y,r,dark=false) {
      const col=dark ? steel : '#b4c0cb';
      contact(x+5,y+6,3*r,2.55*r);
      drum(x,y,r*.7,15,graphite);
      drum(x,y,r*.22,67,panel,15);
      const outer=ring(x,y,r,16).map(([u,v])=>project(vertex(u,v,78)));
      const center=project(vertex(x,y,42));
      for(let j=0;j<outer.length;j++) {
        const tone=lit(col,1.04+Math.cos(j*tau/outer.length-.8)*.28);
        polygon([center,outer[j],outer[(j+1)%outer.length]],tone,tone,1);
      }
      flat(contour(outer),null,lit(col,1.18),2);
      for (let j=0;j<16;j+=4) line([outer[j],[x,y-26]],2,steel);
      sphere(x,y,5,111,col);
    }
    function rover(x,y,r) {
      contact(x,y,2.4*r,2.4*r);
      drum(x,y,r,12,black);
      drum(x,y,r*.84,15,graphite,12);
      for (let i=-1;i<=1;i++) {
        const axle=y+i*r*.38;
        box(x,axle,r*1.12,3,20,steel,0,15);
        for (const sign of [-1,1]) {
          box(x+sign*r*.56,axle,r*.23,r*.32,26,black,0,15);
        }
      }
      box(x,y,.8*r,1.08*r,32,steel,0,17);
      panelArray(x,y-r*.17,r*.72,r*.56,0,35,graphite);
      box(x+r*.16,y+r*.25,5,5,60,graphite,0,32);
      box(x+r*.16,y+r*.25,15,8,66,panel,0,60);
    }

    // Lower relief and less reflective material distinguish the peripheral halls.
    benches(591,435,3,0,steel);
    antenna(607,682,42,true);
    lander(626,747,22,true);
    for(const [x,y,r] of [[443,1018,49],[567,949,22],
      [913,418,34],[1240,582,34],[1269,746,31],[1311,976,42]]) {
      lander(x,y,r,true);
    }
    rover(542,1017,52);
    rover(1254,661,35);
    antenna(827,424,28,true);
    antenna(1282,822,29,true);
    rover(1298,887,37);
    satellite(1033,386,1.12,-Math.PI/2,true);
    satellite(1214,427,1.06,0,true);
    satellite(1373,399,.98,Math.PI/2,true);
    satellite(1420,964,.51,Math.PI/2,true);
    contact(833,364,182,55);
    lathe(836,365,31,0,[[-81,1],[-69,11],[-42,10],[-33,18],[5,18],[17,22],[69,22],[76,12],[82,12],[85,0]],steel);
    box(863,365,4,43,51,graphite,0,36);
    steps(581,783,114,10);
    steps(1408,1014,101,4);

    // Café, classroom, cinema and foyer models.
    function table(x,y,w,h,col=steel) {
      contact(x,y,w*1.17,h*1.6);
      box(x,y,w-9,h-7,18,graphite);
      box(x,y,w,h,26,col,0,18);
    }
    for (let i=0;i<6;i++) {
      const x=1230+(i%3)*63, y=243+44*Math.floor(i/3);
      contact(x,y,34,32);
      for(const [u,v] of ring(x,y,17,3,.5)) drum(u,v,5,16,paper,0,12);
      drum(x,y,12,25,steel);
    }
    table(1086,257,115,29);
    table(1597,240,217,22,'#ac956c');
    for(let i=0;i<3;i++) table(1528+i*69,375,49,21,'#ac956c');
    for (let i=0;i<6;i++) for (const y of [236,278]) box(1036+i*20,y,10,9,13,paper);
    for(let i=0;i<6;i++) {
      const x=393+43*(i%3), y=1342+49*Math.floor(i/3);
      table(x,y,31,16);
      box(x,y+17,18,10,14,paper);
    }
    table(445,1167,105,19,graphite);
    box(934,1261,155,8,66,steel);
    for(let row=0; row<6; row++) {
      const y=1306+22*row, count=6+Math.floor(row/2);
      contact(935,y,count*20,23);
      for(let i=0;i<count;i++) {
        const x=934+19*(i-(count-1)/2);
        box(x,y,16,15,10,steel);
        box(x,y+6,16,5,22,panel,0,10);
      }
    }
    table(807,2255,78,26); table(1051,2235,64,23);
    for(let i=0;i<4;i++) box(902+i*23,2193,8,26,34,steel);
    for(let i=0;i<3;i++) box(1002+i*38,2337,36,13,19,panel);
    drum(874,2365,23,15,steel);
    drum(874,2365,15,25,graphite,15);
    for (let i=0;i<3;i++) table(862+i*42,1626,33,15,panel);

    // The three silhouettes below follow the exhibits in the information panel.
    function organPrinter(x,y) {
      const shell = r => Array.from({length:31},(_,i)=>{
        const a = Math.PI-.49+(Math.PI+.98)*i/30;
        return [x+r*Math.cos(a),y+r*Math.sin(a)];
      });
      contact(x,y,104,89);
      drum(x,y+3,33,10,steel);
      drum(x,y+3,28,12,panel,10);
      drum(x,y+12,6,40,paper,12);
      extrude(shell(47),25,41,steel,graphite,1.5);
      extrude(shell(46),41,52,'#f8f6ed',white,1.5);
      for (const [u,v,a] of [[-30,6,0],[-8,-17,-.28],[25,-4,-.64]]) {
        drum(x+u,y+v,14,54,panel,52);
        box(x+u,y+v,25,20,60,black,a,54);
        box(x+u,y+v,20,15,62,'#11161c',a,60);
        box(x+u-7*Math.sin(a),y+v+7*Math.cos(a),14,1.6,63,steel,a,62);
      }
      drum(x+19,y+17,4,54,graphite,52);
      box(x,y+17,8,11,56,steel,0,52);
    }
    function marsProbe(x,y) {
      contact(x,y,91,94);
      drum(x,y,28,12,steel);
      for(let i=0;i<4;i++) {
        const angle=i*Math.PI/2+.63;
        const at=(u,v)=>[x+u*Math.cos(angle)-v*Math.sin(angle),y+u*Math.sin(angle)+v*Math.cos(angle)];
        const petal=[at(11,-12),at(22,-12),at(50,0),at(22,12),at(11,12)];
        extrude(petal,18,31,'#ebe5d7',steel,1.6);
        box(...at(31,0),22,2,34,panel,angle,31);
        const lead=project(vertex(...at(52,0),58));
        line([project(vertex(x,y,58)),lead],2,black);
      }
      drum(x,y,21,34,graphite,21);
      sphere(x,y,20,36,'#cec6b6');
      box(x,y,16,19,58,black,-.17,51);
    }
    function rocket(x,y) {
      contact(x,y,78,142);
      for(const sign of [-1,1]) {
        box(x+sign*10,y+50,8,17,13,graphite,0,6);
        const fin=[[x,y+21],[x+sign*23,y+49],[x+sign*24,y+59],[x,y+48]];
        extrude(sign<0?fin.reverse():fin,11,21,steel,graphite);
      }
      lathe(x,y,30,Math.PI/2,[[-66,0],[-61,9],[-52,15],[-38,19],[-14,21],
        [-9,24],[25,15],[50,8],[56,8],[57,0]],'#c5ced5');
      lathe(x,y-33,30,Math.PI/2,[[-6,20],[6,21]],graphite);
      lathe(x,y-9,30,Math.PI/2,[[-3,24],[3,24]],steel);
      lathe(x,y+32,30,Math.PI/2,[[-3,15],[3,13]],graphite);
      box(x,y+12,4,21,51,panel,0,45);
    }

    // Main displays. Preserve the two open walking lanes.
    contact(906,532,328,108);
    lathe(907,535,51,0,[[-137,0],[-134,24],[-109,24],[-102,32],[-8,32],[18,46],[139,46],[157,28],[164,24],[165,0]],'#b2bcc8',20);
    for(const x of [813,849,889,931,962,1000,1036]) {
      const r=x<910?33:47;
      lathe(x,535,51,0,[[-3,r],[3,r]],x===931?steel:panel);
    }
    for(const x of [765,791]) box(x,531,10,66,56,paper,0,25);
    drum(779,535,27,62,steel,24);
    drum(779,535,20,76,graphite,62);
    drum(779,535,12,80,paper,76);
    drum(895,535,10,91,paper,69);
    contact(732,731,72,82);
    lathe(732,731,36,-1.72,[[-37,0],[-34,21],[0,30],[33,26],[37,0]],'#bcc8d2');
    lathe(732,731,36,-1.72,[[-3,31],[3,31]],steel);
    benches(669,928,4,-.17);
    benches(1171,785,4,.17);
    lander(1128,677,30);
    marsProbe(1176,958);
    satellite(1228,1168,.91,-.16);
    organPrinter(1308,1335);
    table(1330,1494,75,60,panel);
    box(1330,1494,40,35,48,steel,0,26);
    box(1330,1494,23,19,56,paper,0,48);

    lander(743,1589,28); lander(1037,1587,27);
    rocket(705,1731);
    antenna(1057,1783,39);
    lander(1093,1930,21);
    table(695,1904,102,72,steel);
    lathe(694,1904,48,0,[[-40,0],[-36,19],[15,19],[30,11],[39,6],[41,0]],'#c5ced5');
    for (const x of [671,699]) lathe(x,1904,48,0,[[-2,20],[2,20]],panel);

    // Sputnik, with four elevated antenna rods and a low circular mounting.
    contact(922,1861,53,43);
    drum(918,1855,18,12,graphite);
    drum(918,1855,6,56,panel,12);
    for(const [x,y] of [[815,1797],[831,1752],[900,1728],[939,1740]]) {
      const p=project(vertex(x,y,85)), q=project(vertex(918,1855,56));
      line([p,q],3,steel); line([p,q],1,'#fafcff');
    }
    sphere(918,1855,17,60,'#adb9c6');

    // Raised parapets and continuous top caps.
    for(const [parts,z,col] of partitions) {
      for(const path of parts) extrude(path,0,z,col);
      const caps=new Path2D();
      for(const path of parts) caps.addPath(slab(path,z));
      flat(caps,col);
    }
    const walk = [[934,1989],[761,1989],[807,1712],[813,1540],[1103,1522],
      [1225,1522],[1213,1302],[1141,1038],[1070,670],[1118,519]];
    c.save();
    c.lineJoin='round';
    c.globalAlpha=.18;
    line(walk,25,highlight);
    c.globalAlpha=1;
    c.setLineDash([19,10]);
    line(walk,12,'#201915ed');
    line(walk,7,highlight);
    c.restore();
  }

  // Keep the labels in the document so they can use the site's Golos font.
  function drawLabels(c) {
    function label(text,x,y,size) {
      c.font='700 '+size+'px Golos, Arial, sans-serif';
      c.textBaseline='middle'; c.textAlign='center';
      c.fillStyle='#37404b'; c.fillText(text,x,y);
    }
    label('КАФЕ',1310,200,30);
    label('КЛАСС',451,1276,30);
    label('КИНОЗАЛ',934,1214,29);
    label('ВЕСТИБЮЛЬ',935,2300,35);
  }

  function render() {
    const highlight = getComputedStyle(canvas).getPropertyValue('--highlight').trim() || '#FFF000';
    canvas.width = width;
    canvas.height = height;
    const c = canvas.getContext('2d');
    if (!c) return;
    function fallback() {
      drawFloor(c,highlight);
      drawLabels(c);
    }
    if (!window.Worker || !window.OffscreenCanvas) return fallback();

    // Inline source also works when the standalone HTML is opened via file://.
    // Keep ownership of the visible canvas in case a worker is unsupported.
    // Rasterise the large shadows in CPU memory, off the scrolling compositor.
    const code = `self.onmessage = ({ data: { width, height, highlight } }) => {
      const floor = new OffscreenCanvas(width, height);
      (${drawFloor})(floor.getContext('2d', {willReadFrequently:true}), highlight);
      const bitmap = floor.transferToImageBitmap();
      self.postMessage(bitmap, [bitmap]);
    };`;
    let url, worker;
    function release() {
      if (worker) worker.terminate();
      if (url) URL.revokeObjectURL(url);
    }
    try {
      url = URL.createObjectURL(new Blob([code], {type:'text/javascript'}));
      worker = new Worker(url);
      worker.onmessage = ({ data: bitmap }) => {
        c.drawImage(bitmap,0,0);
        bitmap.close();
        drawLabels(c);
        // Let the browser present the transferred texture before worker teardown.
        requestAnimationFrame(() => requestAnimationFrame(release));
      };
      worker.onerror = worker.onmessageerror = e => {
        e.preventDefault();
        release();
        fallback();
      };
      worker.postMessage({width,height,highlight});
    } catch {
      release();
      fallback();
    }
  }

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries=>{
      if (!entries.some(entry=>entry.isIntersecting)) return;
      observer.disconnect();
      render();
    },{rootMargin:'680px'});
    observer.observe(canvas);
  } else render();
})();

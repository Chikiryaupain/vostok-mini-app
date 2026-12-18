// Assembly study. The ring stations come from the supplied museum models
// (baikonur.js and vostok_v1.js), in the local coordinates of the launch pad.
// The fairing is shown in cutaway. The four boosters are installed independently.
window.VostokModel = (() => {
  'use strict';
  const PI = Math.PI;
  const gold = '#ffbe3e', cream = '#fff9ee', ice = '#e0edf1', ink = '#14354a';
  const palettes = {
    enamel: ['#536c79', ice, cream, '#c6dce6', '#8ca2ac', '#385467', '#a8c3d1'],
    dark: ['#112d40', '#385467', '#8da1ab', '#385467', ink, '#112d40', '#536c79'],
    brass: ['#845016', gold, '#fff4c5', gold, '#eda92d', '#845016', gold],
    alloy: ['#385467', '#a8c3d1', ice, '#8ca2ac', '#536c79', ink, '#8da1ab']
  };
  const clamp = t => Math.max(0, Math.min(1, t));
  const smooth = t => clamp(t) ** 2 * (3 - 2 * clamp(t));
  // Orthographic projection with the camera slightly above the engine deck.
  const rise = .245, lift = Math.sqrt(1 - rise ** 2);
  const Y = (z, depth = 0) => depth * rise - z * lift;
  const anchors = [[0, 1], [-2.5, 11], [0, 14], [0, 30], [0, 41],
    [0, 39], [0, 36], [2.5, 11], [1, 11], [-1, 11]];
  const directions = [1, -1, 1, -1, 1, -1, 1, 1, 1, -1];
  const explodedScale = [1.82, 1.1, 1.09, 1.38, 1.15, 2.45, 2.3, 1.1, 1.1, 1.1];
  const layers = new WeakMap();

  function model(ctx, index, state) {
    const ghost = state === 'empty';
    const active = state === 'ready';
    const line = ghost ? ice + 'a0' : active ? '#fff4c5' : ink + 'bb';
    const trace = ghost ? ice + '7a' : ink + 'a0';
    const stroke = (p, color, width = .103) => {
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.stroke(p);
    };
    const segment = (x1, y1, x2, y2, color = trace, width) => {
      const p = new Path2D();
      p.moveTo(x1, y1); p.lineTo(x2, y2);
      stroke(p, color, width);
    };
    const metal = (x, r, texture) => {
      const ramp = ctx.createLinearGradient(x - r, 0, x + r, 0);
      const colors = palettes[active && texture !== 'dark' ? 'brass' : texture];
      [0, .13, .30, .51, .65, .9, 1].forEach((value,i) => ramp.addColorStop(value, colors[i]));
      return ramp;
    };
    // Each station is [height, radius, horizontal offset, depth]. Project
    // both arcs of its rim, keeping the near half for the visible seams.
    const ring = ([z,r,x=0,d=0], full = false, inset = 0) => {
      const p = new Path2D(), radius = r - inset;
      p.ellipse(x, Y(z,d), radius, radius * rise, 0, 0, full ? 2 * PI : PI);
      return p;
    };
    function shell(stations, texture = 'enamel', outline = true) {
      const bottom = stations[0], top = stations.at(-1);
      const p = ring(bottom);
      for (let i=1; i<stations.length; i++) {
        const [z,r,x=0,d] = stations[i];
        p.lineTo(x-r, Y(z,d));
      }
      const [z,r,x=0,d] = top;
      p.ellipse(x, Y(z,d), r, r*rise, 0, PI, 2*PI);
      for (let i=stations.length-2; i>=0; i--) {
        const [h,radius,offset=0,depth] = stations[i];
        p.lineTo(offset+radius,Y(h,depth));
      }
      p.closePath();
      const wide = stations.reduce((a,b) => a[1] > b[1] ? a : b);
      ctx.fillStyle = ghost ? ice + '18' : metal(wide[2] || 0,wide[1],texture);
      ctx.fill(p);
      if (outline) stroke(p,line,ghost ? .155 : .125);
      if (outline && !ghost) stroke(ring(top),cream+'70',.075);
    }
    function band(station, h, texture) {
      const [z,...rest] = station;
      shell([station,[z+h,...rest]],texture,false);
    }
    function ball(x, y, r) {
      const p = new Path2D();
      p.arc(x,y,r,0,2*PI);
      const ramp = ctx.createRadialGradient(x-.42*r,y-.38*r,0,x,y,r);
      ramp.addColorStop(0,cream);
      ramp.addColorStop(.52,active ? gold : '#8ca2ac');
      ramp.addColorStop(.93,active ? '#845016' : ink);
      ramp.addColorStop(1,ice);
      ctx.fillStyle = ghost ? ice+'25' : ramp;
      ctx.fill(p);
      stroke(p,line,.08);
    }
    const axes = [[.43,-.903],[-.903,-.43],[.903,.43],[-.43,.903]];
    function booster([dx,dy]) {
      const station = (z,r,offset) => [z,r,dx*offset,dy*offset];
      const section = z => {
        const t=clamp((z-5)/16);
        return station(z,1.5-1.25*t,2.85-.15*clamp((z-1.4)/3.6)-1.05*t);
      };
      shell([section(1.4),section(5),section(21)]);
      for (const z of [2.2,5,12,16,19]) stroke(ring(section(z)),trace);
      if (ghost) return;
      band(section(1.4),.87,'dark');
      band(section(2.4),.73,'brass');
      band(section(4.6),.32,'alloy');
      band(section(11.9),.48,'brass');
      band(section(18.9),.65,'dark');
      const [,r,x,d] = section(5);
      const [,rt,xt,dt] = section(19);
      for (const k of [-.7,.45,.57]) {
        const n = Math.sqrt(1-k*k);
        segment(x+k*r,Y(5,d+r*n),xt+k*rt,Y(19,dt+rt*n),k===.57 ? cream+'95' : trace,.08);
      }
      for (const k of [-.74,-.4,0,.4,.74]) {
        const [,r,x,d] = section(3.35);
        segment(x+k*r,Y(3.35,d+r),x+k*r,Y(4.4,d+r),ink+'70',.09);
      }
    }
    switch(index) {
      case 0:
        for (const [dx,dy] of [axes[0],axes[1],[0,0],axes[2],axes[3]]) {
          const x=dx*2.85,d=dy*2.85;
          shell([[.2,.9,x,d],[1.4,.6,x,d]],'alloy');
          if (!ghost) {
            band([.2,.91,x,d],.22,'dark');
            band([1,.73,x,d],.18,'brass');
          }
        }
        break;
      case 1: booster(axes[1]); break;
      case 2:
        shell([[1.4,1.25],[6,1.15],[26,1.5]]);
        for (const z of [6,14,20,24]) stroke(ring([z,1.15+.35*(z-6)/20]),trace);
        if (!ghost) {
          band([1.4,1.25],1.7,'dark');
          band([20.1,1.41],1.18,'brass');
          band([24.2,1.5],1.8,'alloy');
          segment(.65,Y(7,1),.85,Y(24,1),trace,.16);
          segment(-.96,Y(7,.5),-1.11,Y(24,.5),cream+'9a',.10);
        }
        break;
      case 3:
        shell([[26,1.5],[27.5,1.38]],'dark');
        shell([[27.5,1.38],[34,1.38]]);
        if (!ghost) {
          for(let i=0;i<6;i++) segment(-1.4+i*.46,Y(i%2?27.5:26.15,.85),
            -.94+i*.46,Y(i%2?26.15:27.5,.85),ice,.11);
          band([27.5,1.39],.3,'brass');
          band([32.9,1.39],1.1,'dark');
          segment(.65,Y(27.5,1.2),.65,Y(33,1.2),trace,.15);
        }
        stroke(ring([30.6,1.38]),trace);
        break;
      case 4:
        shell([[34,1.38],[35,1.6],[41.5,1.6],[45,.5]]);
        shell([[45,.25],[49,.12]],'alloy');
        if(!ghost) {
          band([34,1.42],.55,'brass');
          band([41.3,1.62],.4,'brass');
          band([44.6,.62],.4,'dark');
          // Cutaway seat for the two components from the Vostok figure.
          shell([[34.7,1.18],[35.5,1.37],[40.6,1.37],[41.18,1.13]],'dark',false);
        }
        break;
      case 5: {
        const h = Y(39.35);
        ball(0,h,1.20);
        const hatch = new Path2D();
        hatch.ellipse(.27,h-.23,.48,.51,0,0,PI*2);
        if (!ghost) {
          ctx.fillStyle = ink;
          ctx.fill(hatch);
        }
        stroke(hatch,ghost?trace:gold,.17);
        break;
      }
      case 6:
        shell([[34.77,.18],[35.5,.34]],'dark');
        shell([[35.5,.75],[36.95,1.22],[37.65,.55]],'alloy');
        stroke(ring([36.95,1.22]),trace);
        if(!ghost) {
          band([37.7,.65],.56,'brass');
          for(let i=0;i<7;i++) {
            const a = i*PI/7+.2;
            ball(1.24*Math.cos(a),Y(36.95,1.24*Math.sin(a)),.154);
          }
        }
        break;
      case 7: booster(axes[2]); break;
      case 8: booster(axes[0]); break;
      case 9: booster(axes[3]); break;
    }
  }

  function deck(ctx) {
    ctx.save();
    ctx.scale(1,rise);
    for (const r of [6,9,10]) {
      ctx.beginPath();
      ctx.arc(0,0,r,0,2*PI);
      ctx.lineWidth=.16;
      ctx.strokeStyle=ice+(r===9?'86':'4a');
      ctx.setLineDash(r===10?[.34,.4]:[]);
      ctx.stroke();
    }
    ctx.restore();
  }

  // A separate orthographic detail stays visible even when the main stage
  // hides the part, for example the booster at the far side of the rocket.
  function inspectModel(ctx,width,height,scale,originX,originY,index) {
    const [x,z]=anchors[index];
    const y=Y(z),tx=width*.81;
    const ty=height*(.5+(22-z)*.007);
    const targetX=originX+x*scale,targetY=originY+y*scale;
    const pixel=width/365;
    ctx.save();
    ctx.strokeStyle=gold+'cc';
    ctx.lineWidth=pixel;
    ctx.beginPath();ctx.arc(targetX,targetY,4*pixel,0,PI*2);ctx.stroke();
    ctx.beginPath();ctx.arc(targetX,targetY,1.7*pixel,0,PI*2);
    ctx.fillStyle=gold;ctx.fill();
    ctx.beginPath();ctx.moveTo(targetX+4*pixel,targetY);
    const elbow=Math.max(originX + width*.11,targetX+9*pixel);
    ctx.lineTo(elbow,targetY);ctx.lineTo(tx-34*pixel,ty);
    ctx.lineTo(tx,ty);
    ctx.setLineDash([3.5*pixel,3*pixel]);ctx.stroke();ctx.setLineDash([]);
    const size=[2.5,1.32,1.2,1.8,1.8,2.85,2.7,1.32,1.32,1.32][index];
    const unit=Math.min(scale*size,width*.33/(index===0 ? 8.5 : 3.8));
    const halo=ctx.createRadialGradient(tx,ty,0,tx,ty,54*pixel);
    halo.addColorStop(0,gold+'38');halo.addColorStop(1,gold+'00');
    ctx.fillStyle=halo;ctx.fillRect(tx-54*pixel,ty-54*pixel,108*pixel,108*pixel);
    ctx.translate(tx,ty);ctx.scale(unit,unit);ctx.translate(-x,-y);
    model(ctx,index,'ready');
    ctx.restore();
  }

  const order=[0,8,1,2,7,9,3,4,6,5];
  function draw(canvas, installed, phase=null, inspection=null) {
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if (!w || !h) return;
    const pixelRatio=Math.min(3,Math.max(2,window.devicePixelRatio || 1));
    const width=Math.round(w*pixelRatio),height=Math.round(h*pixelRatio);
    if(canvas.width!==width) canvas.width=width;
    if(canvas.height!==height) canvas.height=height;
    const ctx=canvas.getContext('2d');
    const scale=Math.min(height/53,width/23);
    // Leave room for the label in the upper left of the blueprint.
    const originX=width*(inspection===null ? .5 : .515),originY=height/2+22.5*scale;
    const active=phase!==null && installed<order.length && phase<1;
    const count=active || phase===null ? installed : Math.min(installed+1,order.length);
    const key=[width,height,count,active,inspection===null].join('/');
    let cache=layers.get(canvas);
    if (cache?.key!==key) {
      const renderLayer=(indices, floor) => {
        const layer=document.createElement('canvas');
        layer.width=width; layer.height=height;
        const c=layer.getContext('2d');
        c.setTransform(scale,0,0,scale,originX,originY);
        if(floor) deck(c);
        for(const i of indices) model(c,i,i<count?'fitted':'empty');
        return layer;
      };
      const stop=active?order.indexOf(installed):order.length;
      cache={key, below:renderLayer(order.slice(0,stop+1),true),
        above:active?renderLayer(order.slice(stop+1),false):null};
      layers.set(canvas,cache);
    }
    ctx.clearRect(0,0,width,height);
    ctx.drawImage(cache.below,0,0);
    if(inspection!==null){
      inspectModel(ctx,width,height,scale,originX,originY,inspection);
      return;
    }
    if(!active)return;
    const t=smooth(phase/.78), dist=1-t;
    const [x,z]=anchors[installed], y=Y(z);
    // Reserve room for the entire exploded part, including all five bells.
    const halfWidth=width/(2*scale);
    const clearance=installed===0 ? 7.7 : 4.1;
    const target=directions[installed]*Math.min(15, .74*halfWidth, halfWidth-clearance);
    const dx=(target-x)*dist,dy=(z-22)*.42*dist;
    const size=1+(explodedScale[installed]-1)*dist;
    ctx.save();
    ctx.setTransform(scale,0,0,scale,originX,originY);
    if(dist>.05) {
      ctx.beginPath();
      ctx.moveTo(x,y);ctx.lineTo(x+dx,y+dy);
      ctx.lineWidth=.16;
      ctx.strokeStyle=gold+'cc';
      ctx.setLineDash([.48,.5]);ctx.stroke();ctx.setLineDash([]);
    }
    ctx.translate(x+dx,y+dy);
    const halo=ctx.createRadialGradient(0,0,0,0,0,Math.min(8,halfWidth-Math.abs(x+dx)));
    halo.addColorStop(0,gold+'48');halo.addColorStop(1,gold+'00');
    ctx.globalAlpha=clamp(dist*5);
    ctx.fillStyle=halo;ctx.fillRect(-8,-8,16,16);
    ctx.globalAlpha=1;
    ctx.scale(size,size);
    ctx.translate(-x,-y);
    model(ctx,installed,'ready');
    if(phase>.78) {
      ctx.globalAlpha=smooth((phase-.78)/.22);
      model(ctx,installed,'fitted');
      ctx.globalAlpha=1;
    }
    ctx.restore();
    ctx.drawImage(cache.above,0,0);
  }
  return {draw};
})();

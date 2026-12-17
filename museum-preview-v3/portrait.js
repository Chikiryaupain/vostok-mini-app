// A shared skeleton for the museum PSB. Bind coordinates are pixels on the 2400 × 1350 poster.
// The paint stays in its original transparent layers. Neighbouring pieces use the same
// world grid and weights wherever they meet, including the curled tips over Perlica's shoulder.
const portraitRig = (() => {
  const rad = Math.PI / 180;
  const smooth = (a,b,value) => {
    const t = Math.max(0, Math.min(1, (value-a)/(b-a)));
    return t*t*(3-2*t);
  };
  const tracks = {
    perlica: {breath:{
      height:2.65, release:0.59, follow:0.2, band:[471,520,561,830],
      peaks:[1.84,9.32,16.58,24.45,31.76,39.12,47.02,54.39]
    }, neck:[1446,482], keys:[
      [0,0],[1.8,0],[3.65,2.34],[4.3,2.28],[6.85,-0.81],[8.95,0],
      [15.1,0],[17.8,-1.68],[19.9,-1.62],[21.6,0.57],[23.8,0],
      [30,0],[32.2,1.97],[35,1.2],[38.5,-1.22],[41,0],[48.9,0],[51.8,-2.07],[54.8,0.21],[57,0],[60,0]
    ]},
    guard: {breath:{
      height:2.55, release:0.61, follow:0, band:[269,338,385,716],
      peaks:[5.47,13.87,22.64,30.77,39.97,48.32,56.98]
    }, neck:[1018,283], keys:[
      [0,0],[4.4,0],[7.15,-2.32],[8.3,-2.22],[10.45,0.65],[13,0],
      [21,0],[24.8,1.91],[27.2,1.44],[30,0],[35.8,0],[38.8,-2.22],[42.8,0.36],
      [45.4,0],[52,0],[55.2,1.56],[58,0],[60,0]
    ]},
    warfarin: {breath:{
      height:2.7, release:0.6, follow:0.19, band:[474,522,564,748],
      peaks:[3.64,11.38,18.55,26.24,33.85,41.26,49.34,56.02]
    }, neck:[1825,487], keys:[
      [0,0],[7.1,0],[9.55,-2.79],[10.7,-2.73],[13.75,0.81],[16,0.05],
      [21.2,0],[23,1.71],[26.5,-1.08],[29.6,0],[32.8,0],[36.3,-2.43],[37.4,-2.4],
      [40.6,0.85],[43,0],[50,0],[52,1.58],[54,-0.33],[56.5,0],[60,0]
    ]},
    yvonne: {breath:{
      height:2.45, release:0.57, follow:0.18, band:[511,554,623,855],
      peaks:[0.84,7.52,14.68,21.14,27.78,34.92,41.97,48.7,55.25]
    }, neck:[616,522], keys:[
      [0,0],[.8,0],[2.98,-1.87],[3.65,-1.78],[5.3,.57],[7,0],
      [12.4,0],[14.5,1.56],[16.65,-.53],[19.2,0],[26.7,0],[29.8,-1.55],
      [31,-1.46],[33.9,.55],[36,0],[43.9,0],[46.3,1.55],[48.8,-.25],[51,0],[60,0]
    ]}
  };

  function tilt(name, t) {
    const {keys} = tracks[name];
    for (let i=1;i<keys.length;i++) {
      const [to,end] = keys[i];
      if (t <= to) {
        const [from,start] = keys[i-1];
        return start+(end-start)*smooth(from,to,t);
      }
    }
    return 0;
  }

  // Peak times are staggered on a circular track. A longer exhale leaves
  // room for the collar to settle before the next inhalation.
  function breathAt({breath}, t) {
    const {peaks,height,release} = breath;
    const i = peaks.findIndex(peak=>peak>t);
    const end = i<0 ? peaks[0]+60 : peaks[i];
    const start = i===0 ? peaks[peaks.length-1]-60 : peaks[i<0 ? peaks.length-1 : i-1];
    const phase = (t-start)/(end-start);
    const rest = phase<release ? phase/release : (1-phase)/(1-release);
    return height*.5*(1+Math.cos(Math.PI*rest));
  }

  // The same bind-space field carries every layer across each seam. Faces
  // follow as a rigid unit. Hands can pivot at the elbow without pulling on a cheek.
  function shoulderWeight(name,x,y) {
    const {neck,breath:{band,follow}}=tracks[name];
    const [rise,shoulder,chest,waist]=band;
    const arm = name==='yvonne' ? 152*(1-smooth(382,491,x)) :
                name==='warfarin' ? 114*smooth(1914,1951,x) : 0;
    const side = .76+.24*smooth(24,103,Math.abs(x-neck[0]));
    const lift = smooth(rise-arm,shoulder-arm,y);
    return (follow+(side-follow)*lift)*(1-smooth(chest,waist,y));
  }

  // Local joint weights are evaluated once, at bind time. First channel: head.
  // Second: wind on this part. Third: Warfarin's bag and linked shoulder strap.
  function weights(name, part, x, y) {
    let head=0, wind=1, bag=0;
    if (name==='perlica') {
      const edge = Math.max(1281, Math.min(1344,1414-.28*(y-217)));
      const free = 1-smooth(edge-50,edge-5,x);
      head = 1-smooth(445,492+free*55,y);
      wind = free*smooth(441,632,y);
      if (part==='blouse') wind = smooth(642,936,y);
    }
    if (name==='guard') {
      // The left horn lives on the coat layer, and two pieces of the locks are
      // painted on the lapel. Drive them by position, never by the layer name.
      head = 1-smooth(238,297,y);
      if (part==='drape') wind=smooth(347,503,y);
      // The epaulet is a painted patch over the coat, not loose fringe.
      if (part==='epaulet') wind=0;
      if (part==='coat-edge') wind=smooth(630,791,y);
    }
    if (name==='warfarin') {
      if (['head','eyes','star','earring-l','earring-r','silver-lock','bodice'].includes(part)) {
        head = 1-smooth(452,515,y);
      }
      if (part.startsWith('earring-') || part==='star') head=1;
      if (part==='strap' || part==='clasp') bag=1;
      if (part==='skirt') {
        bag = (1-smooth(1807,1900,x))*smooth(717,829,y);
        wind = (1-bag)*smooth(715,804,y);
      }
      if (part==='silver-lock') wind=smooth(493,570,y);
      if (part==='hand') wind=1-smooth(457,508,y);
      if (part==='back-hair') wind=smooth(659,781,y);
      if (part==='lace') wind=smooth(548,703,y);
    }
    if (name==='yvonne') {
      // Her V-sign follows the temple. Let the elbow absorb the small displacement.
      head = smooth(379,512,x)*(1-smooth(493,562,y));
      if (part==='sleeve-hand') head=smooth(379,512,x);
      if (part==='ponytail-right') wind=smooth(487,667,y);
      if (part==='ponytail-left') wind=smooth(519,710,y);
      if (part==='fringe') wind=smooth(449,542,y);
      if (part==='jacket') wind=smooth(598,787,y);
    }
    return [head,wind,bag,shoulderWeight(name,x,y)];
  }

  // Uniform spacing in poster space means both sides of every cut share vertices.
  function grid(name, part, x0, y0, w, h, cut) {
    const vertices=[], indices=[];
    const axis=(a,b)=>{
      const values=[a];
      for(let n=(Math.floor(a/6)+1)*6;n<b;n+=6) values.push(n);
      values.push(b);
      return values;
    };
    const xs=axis(x0,x0+w), ys=axis(cut==='bottom'?732:y0,cut==='top'?732:y0+h);
    const stride=xs.length;
    for (const [j,y] of ys.entries()) {
      for (const [i,x] of xs.entries()) {
        vertices.push(x,y,(x-x0)/w,(y-y0)/h,...weights(name,part,x,y));
        if (i && j) {
          const n=j*stride+i;
          indices.push(n-stride-1,n-stride,n, n-stride-1,n,n-1);
        }
      }
    }
    return {vertices:new Float32Array(vertices),indices:new Uint16Array(indices)};
  }
  const vertexSource = `
    attribute vec2 position, texcoord;
    attribute vec4 weight;
    uniform vec4 joint, neck;
    uniform vec3 stretch;
    uniform vec2 carry, frame;
    uniform float lift, breath;
    varying vec2 uv;
    vec2 swing(vec2 p, vec4 bone) {
      vec2 d=p-bone.xy;
      return vec2(bone.z*d.x-bone.w*d.y,bone.w*d.x+bone.z*d.y);
    }
    void main() {
      uv=vec2(texcoord.x,texcoord.y*frame.x+frame.y);
      vec2 d=position-joint.xy;
      vec2 bend=vec2(stretch.x*d.y+stretch.z*d.x,stretch.y*d.x);
      vec2 p=position+weight.y*(swing(position,joint)+bend);
      p+=weight.z*swing(position,vec4(1880.,565.,carry));
      p+=weight.x*swing(p,neck);
      p.y+=lift-weight.w*breath;
      gl_Position=vec4(p.x/1200.-1.,1.-p.y/675.,0.,1.);
    }`;
  const fragmentSource = `
    precision mediump float;
    uniform sampler2D paint;
    uniform float glint;
    uniform vec2 tap;
    varying vec2 uv;
    void main() {
      // Average the footprint of fine hairlines as they cross phone pixels.
      vec4 c;
      if(tap.x>0.) {
        vec2 crossTap=vec2(tap.x,-tap.y);
        c=.25*(texture2D(paint,uv+tap)+texture2D(paint,uv-tap)
             +texture2D(paint,uv+crossTap)+texture2D(paint,uv-crossTap));
      } else c=texture2D(paint,uv);
      if (glint>=0.) {
        // Only the original opaque facets catch light. No separate star sprite.
        vec2 delta=uv*vec2(127.,167.)-vec2(61.,82.);
        float sweep=abs(delta.x+delta.y*.38-(glint-.5)*158.);
        float ray=1.-smoothstep(.0,10.,sweep);
        float core=(1.-smoothstep(.0,18.,length(delta)))*(1.-smoothstep(.0,.18,abs(glint-.5)));
        float strength=(ray*.93+core*.52)*smoothstep(.0,.13,glint)*(1.-smoothstep(.87,1.,glint));
        c.rgb=mix(c.rgb,c.a*vec3(1.,.98,.85),min(1.,strength));
      }
      gl_FragColor=c;
    }`;

  // Signed angle impulses. Hair has a phase lag, and earrings settle after the tilt.
  const shineCues = [9.18,23.05,35.88,51.57];
  const lids = [0,.08,.14,.19,.23,.28,.34,.41,.54,.61,.68,.75,.83,.91,1];
  function blink(track,time) {
    for(let i=0;i<track.cues.length;i++) {
      const t=(time-track.cues[i]) / (track.duration*[1,.92,1.06,.98][i]);
      if(t<0 || t>=1) continue;
      const n=lids.findIndex(cue=>cue>t)-1;
      return Math.min(n,14-n);
    }
    return 0;
  }

  function build(art,eyeMotion,windAt) {
    const canvas=document.createElement('canvas');
    canvas.className='portrait-stage';
    canvas.setAttribute('aria-hidden','true');
    const gl=canvas.getContext('webgl',{alpha:true,antialias:false,premultipliedAlpha:true,depth:false,stencil:false});
    if(!gl) return null;
    const program=gl.createProgram();
    function attach(type,source) {
      const shader=gl.createShader(type);
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);
      gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER,vertexSource);
    attach(gl.FRAGMENT_SHADER,fragmentSource);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
    const uniforms={};
    for (const n of ['joint','neck','stretch','carry','frame','glint','lift','breath','tap']) uniforms[n]=gl.getUniformLocation(program,n);
    const attributes=['position','texcoord','weight'].map(n=>gl.getAttribLocation(program,n));
    attributes.forEach(loc=>gl.enableVertexAttribArray(loc));

    const textures=new Map();
    function texture(img) {
      if(textures.has(img.src))return textures.get(img.src);
      const handle=gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D,handle);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
      textures.set(img.src,handle);
      return handle;
    }
    function buffer(type,values) {
      const handle=gl.createBuffer();
      gl.bindBuffer(type,handle);
      gl.bufferData(type,values,gl.STATIC_DRAW);
      return handle;
    }
    const actors=Array.from(art.querySelectorAll('.person'),person=>{
      const name=Object.keys(tracks).find(n=>person.classList.contains(n));
      const pieces=Array.from(person.querySelectorAll('.rig img'),img=>{
        const part=img.dataset.part||'eyes';
        const style=part==='eyes'?img.parentElement.style:img.style;
        const x=Math.round(parseFloat(style.left)*24), y=Math.round(parseFloat(style.top)*13.5);
        // Full-resolution layer dimensions are in the markup even during download.
        const w=part==='eyes'?182:Number(img.getAttribute('width'));
        const h=part==='eyes'?88:Number(img.getAttribute('height'));
        const [px,py]=style.transformOrigin.split(' ').map(parseFloat);
        const mesh=grid(name,part,x,y,w,h,img.dataset.cut);
        return {part,img,tex:null,count:mesh.indices.length,
          vbo:buffer(gl.ARRAY_BUFFER,mesh.vertices),ibo:buffer(gl.ELEMENT_ARRAY_BUFFER,mesh.indices),
          wind:(img.dataset.wind||img.dataset.fabric)?.split(' ').map(Number),
          pivot:part==='eyes'?[x,y]:[x+Math.round(px*w/100),y+Math.round(py*h/100)],
          x};
      });
      return {name,person,pieces};
    });
    // The program and geometry can be prepared before the art is decoded.
    function upload() {
      for (const actor of actors) {
        for (const piece of actor.pieces) piece.tex=texture(piece.img);
      }
    }
    function resize(){
      const pixels=Math.round(art.clientWidth*devicePixelRatio);
      const width=Math.max(16,Math.min(2400,pixels<=640 ? pixels*2 : pixels));
      if(canvas.width!==width) {
        canvas.width=width;
        canvas.height=Math.round(width*9/16);
        gl.viewport(0,0,width,canvas.height);
      }
    }
    resize();
    const observer=new ResizeObserver(resize);
    observer.observe(art);
    art.insertBefore(canvas,art.querySelector('.paper'));

    function render(seconds,entrance=false) {
      const t=seconds%60;
      const windTime=seconds%18;
      const cue=shineCues.find(c=>t>=c && t<=c+.62);
      const glint=cue===undefined?-1:(t-cue)/.62;
      const carryAngle=rad*windAt([.49,1.58,0,0,0],1623,windTime)[0];
      const tap=canvas.width<1280 ? 600/canvas.width : 0;
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(uniforms.carry, Math.cos(carryAngle)-1,Math.sin(carryAngle));
      for(const {name,person,pieces} of actors){
        let lift=0;
        if(entrance) {
          const style=getComputedStyle(person);
          if(style.visibility==='hidden')continue;
          if(style.transform!=='none')lift=new DOMMatrixReadOnly(style.transform).m42*1350/art.getBoundingClientRect().height;
        }
        const roll=tilt(name,t)*rad;
        const row=blink(eyeMotion[name],t*1000);
        const neck=tracks[name].neck;
        gl.uniform1f(uniforms.lift,lift);
        gl.uniform1f(uniforms.breath,breathAt(tracks[name],t));
        gl.uniform4f(uniforms.neck,neck[0],neck[1],Math.cos(roll)-1,Math.sin(roll));
        for(const piece of pieces) {
          const {part,pivot,img,wind}=piece;
          if((part==='eyes' && !row) || img.hidden)continue;
          let turn=0, shear=0, rise=0, stretch=0;
          if(name==='perlica' && part!=='blouse') {
            // The hair, fringe and head share the same root and the same motion field.
            shear=windAt([.37,0,-4.7,0,0],1190,windTime)[1];
          } else if(wind && part!=='clasp' && part!=='strap') {
            [turn,shear,rise,stretch]=windAt(wind,piece.x,windTime);
          }
          if(part.startsWith('earring-')) {
            turn+=1.3*(tilt(name,(t+59.78)%60)-tilt(name,t))-.8*tilt(name,t);
          }
          const angle=turn*rad;
          const root=name==='perlica' && part!=='blouse'?[1332,421]:pivot;
          gl.uniform4f(uniforms.joint,root[0],root[1],Math.cos(angle)-1,Math.sin(angle));
          gl.uniform3f(uniforms.stretch,Math.tan(shear*rad),Math.tan(rise*rad),stretch/100);
          gl.uniform2f(uniforms.frame,part==='eyes' ? .125 : 1,part==='eyes'?row/8:0);
          gl.uniform1f(uniforms.glint,part==='star'?glint:-1);
          const radius=part==='eyes' ? 2*tap : tap;
          gl.uniform2f(uniforms.tap,radius/img.naturalWidth,radius/img.naturalHeight);
          gl.bindTexture(gl.TEXTURE_2D,piece.tex);
          gl.bindBuffer(gl.ARRAY_BUFFER,piece.vbo);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,piece.ibo);
          gl.vertexAttribPointer(attributes[0],2,gl.FLOAT,false,32,0);
          gl.vertexAttribPointer(attributes[1],2,gl.FLOAT,false,32,8);
          gl.vertexAttribPointer(attributes[2],4,gl.FLOAT,false,32,16);
          gl.drawElements(gl.TRIANGLES,piece.count,gl.UNSIGNED_SHORT,0);
        }
      }
    }

    // The entrance still uses the original CSS clock. Once settled, run a shared
    // timeline for the neck joints, shoulders, wind, eyelids and specular highlight.
    let raf=0, elapsed=0, last=null, arriving=false, visible=true, enabled=false;
    function frame(now) {
      if(!enabled || !visible)return;
      if(last!==null && !arriving)elapsed+=(now-last)/1000;
      last=now;
      render(elapsed,arriving);
      raf=requestAnimationFrame(frame);
    }
    function sync(running) {
      visible=running;
      cancelAnimationFrame(raf);
      last=null;
      if(visible && enabled)raf=requestAnimationFrame(frame);
    }
    function play(entering) {
      arriving=entering;
      elapsed=0;
      enabled=true;
      art.classList.add('joint-motion');
      render(0,arriving);
      sync(visible);
    }
    function stop() {
      enabled=false;
      cancelAnimationFrame(raf);
      art.classList.remove('joint-motion');
    }
    function seek(seconds) {
      sync(false);
      elapsed=seconds;
      render(elapsed);
    }
    return {upload,play,sync,stop,seek,canvas};
  }

  return {build,tracks,shineCues,breathAt};
})();

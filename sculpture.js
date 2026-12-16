// Curved edge subdivision. Project the chord onto the two tangent planes
// before interpolating its midpoint. Keep the flat cap out of the smoothing.
function midpoint(a,b){
  const direction=[b[0]-a[0],b[1]-a[1],b[2]-a[2]];
  const length=Math.hypot(...direction);
  const normal=p=>{
    const n=p.slice(3,6);
    const magnitude=Math.hypot(...n)||1;
    return n.map(x=>x/magnitude);
  };
  const u=normal(a),v=normal(b);
  const dot=(x,y)=>x[0]*y[0]+x[1]*y[1]+x[2]*y[2];
  const result=a.map((x,i)=>(x+b[i])*.5);
  if(length>.00001 && dot(u,v)>.25 && !(a[1]===b[1]&&a[1]>1.5)){
    const du=dot(direction,u),dv=dot(direction,v);
    const normalOffset=(du+dv)/(length*length);
    for(let i=0;i<3;i++){
      result[i]+=(dv*v[i]-du*u[i])*.125;
      result[i+3]=(u[i]+v[i])*.5-direction[i]*normalOffset*.25;
    }
  }
  return result;
}
// The site's orbit mesh uses the CC0 MakeHuman hm08 base (see e97177b).
// Isolate one foot, articulate the ankle and close the cut with a planar cap.
function sculpture(bytes) {
  const [count, faces] = new Uint32Array(bytes, 0, 2);
  const data = new DataView(bytes);
  const indices = new Uint16Array(bytes, 8 + count * 12);
  const vertices = [], triangles = [];
  const limit = 2.18;
  const rotate = (y,z,a) => [y*Math.cos(a)-z*Math.sin(a), y*Math.sin(a)+z*Math.cos(a)];
  for (let i=0; i<count; i++) {
    const start = 8 + 12*i;
    const [x,y,z] = [0,2,4].map(k => data.getInt16(start+k,true)/4096);
    if (x<=0 || y>2.55 || data.getUint8(start+11)) continue;
    const [nx,ny,nz] = [6,7,8].map(k=>data.getInt8(start+k)/127);
    const bend = .59 * Math.max(0,Math.min(1,(1.26-y)/.66));
    vertices[i] = [x-.78+.11*y,...rotate(y-.64,z-.19,bend),nx,...rotate(ny,nz,bend),data.getUint8(start+9)/255];
    vertices[i].id=i;
  }
  const top = limit-.64;
  const edges=new Map();
  function split(a,b){
    if(a.id===undefined||b.id===undefined)return midpoint(a,b);
    const key=Math.min(a.id,b.id)*count+Math.max(a.id,b.id);
    if(!edges.has(key))edges.set(key,midpoint(a,b));
    return edges.get(key);
  }
  function patch(a,b,c){
    const ab=split(a,b),bc=split(b,c),ca=split(c,a);
    triangles.push(...a,...ab,...ca, ...ab,...b,...bc, ...ca,...bc,...c, ...ab,...bc,...ca);
  }
  const cap = p => [...p.slice(0,3),0,1,0,1];
  for(let i=0;i<faces*3;i+=3) {
    const points = [0,1,2].map(k=>vertices[indices[i+k]]);
    if (points.includes(undefined)) continue;
    const poly=[], edge=[];
    points.forEach((a,j)=>{
      const b=points[(j+1)%3];
      if(a[1]<=top) poly.push(a);
      if((a[1]<=top)!==(b[1]<=top)){
        const t=(top-a[1])/(b[1]-a[1]);
        const p=a.map((v,k)=>v+(b[k]-v)*t);
        poly.push(p);
        edge.push(cap(p));
      }
    });
    for(let k=2;k<poly.length;k++) patch(poly[0],poly[k-1],poly[k]);
    if(edge.length===2) triangles.push(0,top,0,0,1,0,1,...edge[0],...edge[1]);
  }
  return new Float32Array(triangles);
}

const vertex = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in float occlusion;
uniform vec3 angles;
uniform bool mirror;
uniform vec2 scale, center;
out vec3 local, N, eye;
out float ao;
mat2 turn(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
vec3 pose(vec3 p){
  p.xz=turn(angles.x)*p.xz;
  p.yz=turn(angles.y)*p.yz;
  p.xy=turn(angles.z)*p.xy;
  return p;
}
void main(){
  local=position;
  vec3 p=pose(position-vec3(0,-.09,.3));
  N=pose(normal);
  eye=vec3(0,0,9)-p;
  ao=occlusion;
  float w=1.-p.z/9.;
  gl_Position=vec4(p.xy*scale+center*w,-p.z*.18,w);
  if(mirror) gl_Position.y=-1.48*w-gl_Position.y;
}`;

const fragment = `#version 300 es
precision highp float;
in vec3 local, N, eye;
in float ao;
out vec4 result;
uniform float time;
uniform bool mirror;
uniform vec2 resolution;
float hash(vec3 p){
  p=fract(p*.1031);
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
float noise(vec3 p){
  vec3 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  vec4 a=vec4(hash(i),hash(i+vec3(1,0,0)),hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)));
  i.z++;
  vec4 b=vec4(hash(i),hash(i+vec3(1,0,0)),hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)));
  vec4 h=mix(a,b,f.z);
  return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);
}
void main(){
  vec3 n=normalize(N), v=normalize(eye);
  vec3 key=normalize(vec3(-.85+.18*sin(time*.55),.94,.68));
  float diffuse=max(0.,dot(n,key));
  float rim=pow(1.-clamp(dot(v,n),0.,1.),3.);
  float gloss=max(0.,dot(normalize(key+v),n));
  vec3 p=local*3.;
  float cloud=noise(p)+.35*noise(p*3.4)+.12*noise(p*12.);
  // Layer mineral seams in object space, so they follow the model through a turn.
  float strata=dot(local,vec3(.83,.51,.46))+.52*cloud+.025*noise(p*24.);
  float seam=abs(fract(strata)-.5);
  float veins=(1.-smoothstep(.001,.019+fwidth(strata),seam))*.8+
              (1.-smoothstep(.008,.090,seam))*.35;
  float flecks=noise(local*118.);
  float glaze=pow(max(0.,dot(reflect(-v,n),normalize(vec3(.7,.1,-.6)))),12.);
  vec3 stone=vec3(.99,.975,.942)-.051*cloud-vec3(.15,.115,.08)*veins+.038*(flecks-.5);
  vec3 light=vec3(.26,.36,.52)+vec3(.68,.64,.58)*diffuse+.08*n.y;
  float water=sin(local.y*31.+sin(local.x*14.+time)+time*1.4+cloud*4.);
  light+=vec3(.18,.33,.48)*max(0.,-n.y)*(.6+.4*smoothstep(.78,1.,water));
  vec3 color=stone*light*(.67+.33*ao)+vec3(.48,.64,.8)*rim*.62;
  color+=.24*pow(gloss,86.)+.08*pow(gloss,8.)+glaze*vec3(.16,.24,.29);
  color+=vec3(.13,.085,.045)*pow(max(0.,dot(n,normalize(vec3(.4,.9,-.3)))),6.);
  color-=.16*max(color-.68,vec3(0.));
  if(mirror){
    vec2 uv=gl_FragCoord.xy/resolution;
    float wave=sin(uv.y*580.+sin(uv.x*90.+time)+time*2.);
    if(uv.y>.115 || wave<-.65) discard;
    float alpha=(.42+.21*wave)*smoothstep(.0,.115,uv.y);
    result=vec4(alpha*color*vec3(.68,.85,1.),alpha);
  }else result=vec4(color,1.);
}`;

// Render the sea in the same projection as the cover. Only the strip below
// the horizon is shaded. The reflection uses a second, mirrored mesh pass.
function ocean(gl,image) {
  const program=gl.createProgram();
  const vs=`#version 300 es
    out vec2 uv;
    void main(){
      uv=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);
      gl_Position=vec4(uv*2.-1.,0.,1.);
    }`;
  const fs=`#version 300 es
    precision highp float;
    in vec2 uv;
    uniform sampler2D sea;
    uniform float clock, aspect, crop, strength, opacity;
    uniform vec2 touchPoint;
    out vec4 result;
    void main(){
      float depth=1.-smoothstep(.0,.18,uv.y);
      vec2 d=(uv-touchPoint)*vec2(aspect,4.6);
      float r=length(d);
      float phase=r*109.-clock*4.;
      float rings=strength*sin(phase+sin(phase*.44)+sin(uv.x*81.)*.35) * exp(-r*8.);
      vec2 q=uv*vec2(aspect*43.,400.);
      float wave=sin(q.y+clock+sin(q.x+clock*.42))+
                 .38*sin(q.y*2.3-clock*1.6+sin(q.x*2.2));
      vec2 offset=vec2(.001*wave,.002*wave+.009*rings)*depth;
      vec3 col=texture(sea,vec2(.5+(uv.x-.5)*crop,uv.y)+offset).rgb;
      float shadow=strength*exp(-r*r*27.);
      col*=1.-.34*shadow;
      col+=vec3(.52,.74,1.)*(.7*max(rings,0.)+.19*pow(max(wave*.72,0.),10.)*depth);
      result=vec4(col*opacity,opacity);
    }`;
  for (const [type,source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]) {
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  const [clock,aspect,touch,crop,strength]=["clock","aspect","touchPoint","crop","strength"].map(k=>gl.getUniformLocation(program,k));
  const opacity=gl.getUniformLocation(program,"opacity");
  return (t,x,w,h,mix)=>{
    gl.useProgram(program);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0,0,gl.canvas.width,Math.floor(gl.canvas.height*.18));
    gl.uniform1f(clock,t);
    gl.uniform1f(opacity,1-mix);
    gl.uniform1f(aspect,gl.canvas.width/gl.canvas.height);
    gl.uniform2f(touch,x,.115);
    gl.uniform1f(crop,w<=700?.625:w<=950?w/h*image.height/image.width:1);
    gl.uniform1f(strength,w<=950?0:1);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.disable(gl.SCISSOR_TEST);
    gl.enable(gl.DEPTH_TEST);
  };
}

function renderer(canvas, mesh, image) {
  const gl=canvas.getContext("webgl2",{alpha:true,antialias:true});
  if(!gl) throw Error("WebGL2 unavailable");
  const program=gl.createProgram();
  for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,mesh,gl.STATIC_DRAW);
  [0,1,2].forEach(i=>{
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i,i===2?1:3,gl.FLOAT,false,28,i*12);
  });
  gl.enable(gl.DEPTH_TEST);
  const loc=name=>gl.getUniformLocation(program,name);
  const angles=loc("angles"),center=loc("center"),scale=loc("scale"),time=loc("time");
  const water=image && ocean(gl,image);
  const mirror=loc("mirror"),resolution=loc("resolution");
  return (t,rotation,x,y,size,mix)=>{
    const w=canvas.clientWidth,h=canvas.clientHeight;
    const dpr=Math.min(devicePixelRatio,w<=760?1.45:1.65,1850/Math.max(w,h));
    const width=Math.round(w*dpr),height=Math.round(h*dpr);
    if(canvas.width!==width||canvas.height!==height){
      canvas.width=width;canvas.height=height;
      gl.viewport(0,0,width,height);
    }
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const wet=water && w>950 && mix<.05;
    if(water && mix<1){
      const toeX=x-size*h/w*.67*Math.sin(rotation[0]);
      water(t,toeX,w,h,mix);
    }
    gl.useProgram(program);
    gl.uniform2f(resolution,width,height);
    gl.uniform3fv(angles,rotation);
    gl.uniform2f(center,x*2-1,1-y*2);
    gl.uniform2f(scale,size*h/w,size);
    gl.uniform1f(time,t);
    if(wet){
      gl.uniform1i(mirror,1);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArrays(gl.TRIANGLES,0,mesh.length/7);
      gl.disable(gl.BLEND);
      gl.clear(gl.DEPTH_BUFFER_BIT);
    }
    gl.uniform1i(mirror,0);
    gl.drawArrays(gl.TRIANGLES,0,mesh.length/7);
  };
}

const reduce=matchMedia("(prefers-reduced-motion: reduce)");
const clamp=n=>Math.max(0,Math.min(1,n));
const smooth=n=>clamp(n)**2*(3-2*clamp(n));
const hero=document.querySelector(".hero");
const journey=hero.closest(".journey");
const pause=document.querySelector(".motion-switch");
let paused=false, pointerX=0, pointerY=0, spin=0, drag=null;
const grip=document.querySelector(".spin");
grip.addEventListener("pointerdown",event=>{
  if(!event.isPrimary || event.button!==0)return;
  grip.setPointerCapture(event.pointerId);
  drag={x:event.clientX,angle:spin};
});
grip.addEventListener("pointermove",event=>{
  if(!drag||!grip.hasPointerCapture(event.pointerId))return;
  spin=drag.angle-(event.clientX-drag.x)*5/grip.clientWidth;
  grip.dispatchEvent(new Event("rotate"));
});
grip.addEventListener("lostpointercapture",()=>{drag=null;});
grip.addEventListener("keydown",event=>{
  if(!["ArrowLeft","ArrowRight","Home"].includes(event.key))return;
  event.preventDefault();
  spin=event.key==="Home"?0:spin+(event.key==="ArrowLeft"?.3:-.3);
  grip.dispatchEvent(new Event("rotate"));
});
hero.addEventListener("pointermove",e=>{
  if(e.pointerType==="touch") return;
  pointerX=e.clientX/innerWidth-.5;
  pointerY=e.clientY/innerHeight-.5;
});
hero.addEventListener("pointerleave",()=>{pointerX=pointerY=0;});

function mount(host,mesh,image){
  const canvas=document.createElement("canvas");
  canvas.setAttribute("aria-hidden","true");
  canvas.className="sculpture";

  let draw=renderer(canvas,mesh,image);
  host.append(canvas);
  const touch=matchMedia("(pointer: coarse)");
  let frame=0,visible=false,clock=0,last=0,yaw=0,pitch=0;
  const schedule=()=>{
    if(!frame && visible && !document.hidden && !reduce.matches && draw)
      frame=requestAnimationFrame(render);
  };
  function render(now){
    frame=0;
    if(!visible||document.hidden||reduce.matches||!draw) return;
    // Limit continuous rendering on high-refresh displays.
    if(!paused && now-last<(touch.matches && !drag ? 31 : 15)){schedule();return;}
    const dt=Math.min(.1,(now-last)/1000);
    last=now;
    if(!paused) clock+=dt;
    const rect=host.getBoundingClientRect();
    // One continuous camera path from the cover through all three steps.
    const phase=Number(journey.style.getPropertyValue("--phase"));
    const blend=smooth(phase);
    const mix=(a,b)=>a+(b-a)*blend;
    const intro=smooth(clock/1.1);
    const narrow=rect.width<=760;
    const k=1-Math.exp(-dt*6);
    if(!paused)yaw+=(pointerX*.75-yaw)*k;
    if(!paused)pitch+=(pointerY*.33-pitch)*k;
    const turn=smooth(phase-1)+smooth(phase-2);
    const focus=Math.sin(turn*Math.PI/2);
    const base=Math.min(narrow?.32:rect.width<=950?.36:.445,rect.width/rect.height*.56);
    const size=narrow?Math.min(.185,rect.width/rect.height*.38):Math.min(.385,rect.width/rect.height*.233);
    const tilt=1.21+(spin%(2*Math.PI))+yaw+.1*Math.sin(clock*.68)-1.25*(1-intro);
    const startAngle=1.21+Math.atan2(Math.sin(tilt-1.21),Math.cos(tilt-1.21));
    draw(clock,[
      mix(startAngle,1.75+turn*3.13),
      mix(.17+pitch,.23+.19*focus),
      mix(-.31+.04*Math.sin(clock*.75),-.39+.28*focus)
    ],mix(.53,narrow?.51:.277),
      mix((narrow?.47:.595)+.012*Math.sin(clock*1.3),narrow?.286:.54),
      mix(base*(.74+.26*intro),size*(1+.08*focus)),blend);
    host.classList.add("rendered");
    if(!paused && phase<1 && rect.bottom>0) schedule();
  }
  new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    schedule();
  }).observe(host);
  new ResizeObserver(schedule).observe(host);
  addEventListener("scroll",schedule,{passive:true});
  document.addEventListener("visibilitychange",schedule);
  reduce.addEventListener("change",()=>{
    if(reduce.matches)host.classList.remove("rendered");
    schedule();
  });
  pause.addEventListener("click",schedule);
  host.addEventListener("phasechange",schedule);
  grip.addEventListener("rotate",schedule);
  canvas.addEventListener("webglcontextlost",e=>{
    e.preventDefault();draw=null;host.classList.remove("rendered");
  });
  canvas.addEventListener("webglcontextrestored",()=>{draw=renderer(canvas,mesh,image);schedule();});
}
pause.addEventListener("click",()=>{
  paused=!paused;
  pause.setAttribute("aria-label",paused?"Продолжить анимацию":"Приостановить анимацию");
  pause.classList.toggle("paused",paused);
});
async function start(){
  if(reduce.matches) return;

  const response=await fetch("images/orbit/sculpture.bin");
  if(!response.ok) throw Error("Mesh unavailable");
  const mesh=sculpture(await response.arrayBuffer());
  const sky=new Image();
  sky.src="images/sea.webp";
  await sky.decode();
  mount(hero,mesh,sky);

}
const launch=()=>start().catch(error=>console.warn("Using illustration",error));
if(reduce.matches) reduce.addEventListener("change",launch,{once:true});
else launch();

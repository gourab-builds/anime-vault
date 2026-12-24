// A vertically winding poster helix. One 3D camera projects tangent-aligned
// planes; planes retain actual perspective instead of simulating a flat list.
const TAU=2*Math.PI;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const helixPhase=(x,y,px,py)=>-(x/Math.max(1,px)+y/Math.max(1,py))*1.45;
export function helixGeometry(w,h,phase=0){
 const radius=Math.max(1,Math.min(w*.255,h*.46)),distance=radius*4.6;
 const frontH=Math.max(70,Math.min(h*.32,w*.36)),frontW=frontH/1.50;
 const halfW=frontW*(1-radius/distance)/2,halfH=frontH*(1-radius/distance)/2;
 const pitch=frontH*.275*(1-radius/distance),delta=TAU/12;
 const bound=Math.ceil((h*.72+frontH)*1.24/Math.max(1,pitch)),center=w*.5,cy=h*.5;
 const result=[];
 for(let id=Math.floor(phase)-bound;id<=Math.ceil(phase)+bound;id++){
   const rel=id-phase,a=rel*delta,s=Math.sin(a),c=Math.cos(a),x=radius*s,y=rel*pitch,z=radius*c;
   const front=c>radius/distance,face=front?1:-1;
   const points=[[-halfW,-halfH],[halfW,-halfH],[halfW,halfH],[-halfW,halfH]].map(([u,v])=>{
     const X=x+c*u*face,Z=z-s*u*face,q=1-Z/distance;
     return {x:center+X/q,y:cy+(y+v)/q,q};
   });
   if(points.every(p=>p.x<0)||points.every(p=>p.x>w)||points.every(p=>p.y<0)||points.every(p=>p.y>h))continue;
   // A common center spotlight with considerably darker rear turns. It
   // follows the camera rather than the individual poster identities.
   const light=.22+.78*Math.pow(Math.max(0,c),.6);
   const vertical=Math.exp(-Math.pow(Math.abs(y)/(Math.max(1,h)*.34),1.6)*.30);
   result.push({id,depth:z,front,brightness:clamp(light*vertical,.075,1),points});
 }
 return result.sort((a,b)=>a.depth-b.depth||a.id-b.id);
}
export function hitHelix(x,y,planes){
 for(let i=planes.length-1;i>=0;i--){
   const p=planes[i];if(!p.front||p.brightness<.20)continue;
   let sign=0,hit=true;
   for(let k=0;k<4;k++){
     const a=p.points[k],b=p.points[(k+1)%4],cross=(b.x-a.x)*(y-a.y)-(b.y-a.y)*(x-a.x);
     if(Math.abs(cross)<1e-4)continue;
     const next=Math.sign(cross);if(sign&&next!==sign){hit=false;break}sign=next;
   }
   if(hit&&sign)return p;
 }
 return null;
}
function makeCanvas(doc){const c=doc.createElement('canvas');c.className='gallery-canvas';c.setAttribute('aria-hidden','true');return c}
function roundedQuad(ctx,p,r=.035){
 ctx.beginPath();
 for(let i=0;i<4;i++){
   const a=p[i],b=p[(i+1)%4],prev=p[(i+3)%4];
   const start={x:a.x+(prev.x-a.x)*r,y:a.y+(prev.y-a.y)*r},end={x:a.x+(b.x-a.x)*r,y:a.y+(b.y-a.y)*r};
   if(i===0)ctx.moveTo(start.x,start.y);else ctx.lineTo(start.x,start.y);
   ctx.quadraticCurveTo(a.x,a.y,end.x,end.y);
 }
 ctx.closePath();
}
function triangle(ctx,img,p,q,r,u0,v0,u1,v1,u2,v2,dpr){
 const du1=u1-u0,dv1=v1-v0,du2=u2-u0,dv2=v2-v0,det=du1*dv2-du2*dv1;
 const a=((q.x-p.x)*dv2-(r.x-p.x)*dv1)/det,c=((r.x-p.x)*du1-(q.x-p.x)*du2)/det;
 const b=((q.y-p.y)*dv2-(r.y-p.y)*dv1)/det,d=((r.y-p.y)*du1-(q.y-p.y)*du2)/det;
 ctx.save();ctx.setTransform(dpr,0,0,dpr,0,0);ctx.beginPath();
 const cx=(p.x+q.x+r.x)/3,cy=(p.y+q.y+r.y)/3;
 for(const [i,v] of [p,q,r].entries()){const k=.9/(Math.hypot(v.x-cx,v.y-cy)||1),xx=v.x+(v.x-cx)*k,yy=v.y+(v.y-cy)*k;if(i===0)ctx.moveTo(xx,yy);else ctx.lineTo(xx,yy)}
 ctx.closePath();ctx.clip();
 ctx.setTransform(dpr*a,dpr*b,dpr*c,dpr*d,dpr*(p.x-a*u0-c*v0),dpr*(p.y-b*u0-d*v0));
 ctx.drawImage(img,0,0,1,1);ctx.restore();
}
function canvasSurface(canvas){
 const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)return null;
 let w=0,h=0,dpr=1;
 function clear(){ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle='#08090c';ctx.fillRect(0,0,w,h)}
 return {mode:'canvas-helix',resize(W,H,D){w=W;h=H;dpr=D;canvas.width=Math.max(1,Math.round(w*dpr));canvas.height=Math.max(1,Math.round(h*dpr))},clear,
 render(planes){clear();for(const p of planes){
   const [a,b,c,d]=p.points;
   ctx.save();roundedQuad(ctx,p.points);ctx.clip();
   triangle(ctx,p.entry.canvas,a,b,c,0,0,1,0,1,1,dpr);
   triangle(ctx,p.entry.canvas,a,c,d,0,0,1,1,0,1,dpr);
   if(p.brightness<.999){ctx.fillStyle='rgba(0,0,0,'+(1-p.brightness)+')';ctx.fillRect(0,0,w,h)}
   ctx.restore();
 }},release(){}};
}
function webglSurface(canvas){
 const gl=canvas.getContext('webgl',{alpha:false,antialias:true,depth:false,stencil:false,powerPreference:'low-power'});if(!gl)return null;
 function shader(type,src){const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error('Helix shader compile failed');return sh}
 const vert=shader(gl.VERTEX_SHADER,`
 attribute vec3 point;attribute vec2 uv;uniform vec2 viewport;varying vec2 vUV;
 void main(){float q=point.z;vec2 ndc=vec2(2.*point.x/viewport.x-1.,1.-2.*point.y/viewport.y);gl_Position=vec4(ndc*q,0.,q);vUV=uv;}`);
 const frag=shader(gl.FRAGMENT_SHADER,`
 precision mediump float;uniform sampler2D poster;uniform float light;varying vec2 vUV;
 void main(){vec2 d=max(abs(vUV-.5)-vec2(.465,.476),0.)/vec2(.035,.024);float mask=1.-smoothstep(.85,1.,length(d));if(mask<.01)discard;gl_FragColor=vec4(texture2D(poster,vUV).rgb*light,mask);}`);
 const program=gl.createProgram();gl.attachShader(program,vert);gl.attachShader(program,frag);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Helix link failed');
 gl.useProgram(program);const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
 const point=gl.getAttribLocation(program,'point'),uv=gl.getAttribLocation(program,'uv');
 gl.enableVertexAttribArray(point);gl.vertexAttribPointer(point,3,gl.FLOAT,false,20,0);gl.enableVertexAttribArray(uv);gl.vertexAttribPointer(uv,2,gl.FLOAT,false,20,12);
 const viewport=gl.getUniformLocation(program,'viewport'),light=gl.getUniformLocation(program,'light');
 gl.uniform1i(gl.getUniformLocation(program,'poster'),0);gl.activeTexture(gl.TEXTURE0);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
 const textures=new Map();let w=1,h=1;
 function clear(){gl.clearColor(.031,.035,.047,1);gl.clear(gl.COLOR_BUFFER_BIT)}
 function release(){for(const t of textures.values())gl.deleteTexture(t.tex);textures.clear()}
 function bind(entry){
   let tex=textures.get(entry.canvas);
   if(!tex){tex={tex:gl.createTexture(),revision:-1};textures.set(entry.canvas,tex);if(textures.size>72){const k=textures.keys().next().value;gl.deleteTexture(textures.get(k).tex);textures.delete(k)}}
   else {textures.delete(entry.canvas);textures.set(entry.canvas,tex)}
   gl.bindTexture(gl.TEXTURE_2D,tex.tex);
   if(tex.revision!==entry.revision){
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
     gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,entry.canvas);tex.revision=entry.revision
   }
 }
 let vertices=new Float32Array(30*96);
 const order=[0,1,2,0,2,3],uvs=[[0,0],[1,0],[1,1],[0,1]];
 return {mode:'webgl-helix',resize(W,H,D){w=W;h=H;canvas.width=Math.max(1,Math.round(w*D));canvas.height=Math.max(1,Math.round(h*D));gl.viewport(0,0,canvas.width,canvas.height);gl.uniform2f(viewport,w,h)},clear,release,
 render(planes){if(gl.isContextLost())throw Error('Helix graphics context lost');clear();
   const count=planes.length*30;if(count>vertices.length)vertices=new Float32Array(count*2);let i=0;
   for(const p of planes)for(const k of order){const v=p.points[k];vertices[i++]=v.x;vertices[i++]=v.y;vertices[i++]=v.q;vertices[i++]=uvs[k][0];vertices[i++]=uvs[k][1]}
   gl.bufferData(gl.ARRAY_BUFFER,vertices.subarray(0,count),gl.DYNAMIC_DRAW);
   for(let k=0;k<planes.length;k++){const p=planes[k];bind(p.entry);gl.uniform1f(light,p.brightness);gl.drawArrays(gl.TRIANGLES,k*6,6)}
 }};
}
export function mountHelix(world,doc){
 let canvas=makeCanvas(doc),renderer;try{renderer=webglSurface(canvas)}catch{}
 if(!renderer){canvas=makeCanvas(doc);renderer=canvasSurface(canvas)}
 world.replaceChildren(canvas);world.dataset.surface=renderer?.mode||'unavailable';let w=1,h=1,dpr=1;
 return {resize(W,H,D){w=W;h=H;dpr=D;renderer?.resize(w,h,dpr)},clear(){renderer?.clear();renderer?.release()},
 render(planes){if(!renderer)return;try{renderer.render(planes)}catch(e){
   if(renderer.mode!=='webgl-helix')throw e;renderer.release();canvas=makeCanvas(doc);renderer=canvasSurface(canvas);world.replaceChildren(canvas);world.dataset.surface=renderer?.mode||'unavailable';renderer?.resize(w,h,dpr);renderer?.render(planes)
 }}};
}

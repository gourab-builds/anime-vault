// One continuous radial mapping for all poster vertices. Unlike per-poster
// affine transforms, this never generates overlapping or stepped row edges.
export const SPHERE_STRENGTH=.17;
export function projectSphere(x,y,w,h,k=SPHERE_STRENGTH){
 const cx=w*.5,cy=h*.5,rx=Math.max(1,cx),ry=Math.max(1,cy);
 const u=(x-cx)/rx,v=(y-cy)/ry,f=1+k*(u*u+v*v);
 return {x:cx+(x-cx)*f,y:cy+(y-cy)*f,a:f+2*k*u*u,b:2*k*u*v*ry/rx,c:2*k*u*v*rx/ry,d:f+2*k*v*v};
}
export function unprojectSphere(x,y,w,h,k=SPHERE_STRENGTH){
 const cx=w*.5,cy=h*.5,rx=Math.max(1,cx),ry=Math.max(1,cy);
 const u=(x-cx)/rx,v=(y-cy)/ry,R=Math.hypot(u,v);
 if(!R)return {x:cx,y:cy};
 // Monotone inverse of r + k r^3, converges quickly.
 let r=R/(1+k*R*R);
 for(let i=0;i<6;i++)r-=(r+k*r*r*r-R)/(1+3*k*r*r);
 const f=r/R;return {x:cx+(x-cx)*f,y:cy+(y-cy)*f};
}
export function meshPoints(x,y,tw,th,w,h,n=3){
 const grid=[];
 for(let j=0;j<=n;j++)for(let i=0;i<=n;i++)grid.push(projectSphere(x+tw*i/n,y+th*j/n,w,h));
 return grid;
}
function makeCanvas(doc){const c=doc.createElement('canvas');c.className='gallery-canvas';c.setAttribute('aria-hidden','true');return c}
function expandedPath(ctx,p,q,r,bleed){
 const cx=(p.x+q.x+r.x)/3,cy=(p.y+q.y+r.y)/3;
 ctx.beginPath();
 [p,q,r].forEach((v,i)=>{const dx=v.x-cx,dy=v.y-cy,k=bleed/(Math.hypot(dx,dy)||1);const x=v.x+dx*k,y=v.y+dy*k;if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y)});
 ctx.closePath();
}
function triangle(ctx,sprite,p,q,r,u0,v0,u1,v1,u2,v2,dpr){
 const du1=u1-u0,dv1=v1-v0,du2=u2-u0,dv2=v2-v0,det=du1*dv2-du2*dv1;
 const dx1=q.x-p.x,dy1=q.y-p.y,dx2=r.x-p.x,dy2=r.y-p.y;
 const a=(dx1*dv2-dx2*dv1)/det,c=(dx2*du1-dx1*du2)/det;
 const b=(dy1*dv2-dy2*dv1)/det,d=(dy2*du1-dy1*du2)/det;
 ctx.save();ctx.setTransform(dpr,0,0,dpr,0,0);
 // A subpixel bleed prevents diagonal antialias hairlines. The poster gutters
 // remain wider than the bleed, so adjacent posters cannot occlude one another.
 expandedPath(ctx,p,q,r,1.1);ctx.clip();
 ctx.setTransform(dpr*a,dpr*b,dpr*c,dpr*d,dpr*(p.x-a*u0-c*v0),dpr*(p.y-b*u0-d*v0));
 ctx.drawImage(sprite,0,0,1,1);ctx.restore();
}
function canvasSurface(canvas){
 const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)return null;
 let w=0,h=0,dpr=1;
 return {mode:'canvas-mesh',resize(W,H,D){w=W;h=H;dpr=D;canvas.width=Math.max(1,Math.round(w*dpr));canvas.height=Math.max(1,Math.round(h*dpr))},
 begin(){ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle='#060a10';ctx.fillRect(0,0,w,h)},
 draw(entry,x,y,tw,th){const n=3,p=meshPoints(x,y,tw,th,w,h,n),s=n+1;
   for(let j=0;j<n;j++)for(let i=0;i<n;i++){const tl=p[j*s+i],tr=p[j*s+i+1],bl=p[(j+1)*s+i],br=p[(j+1)*s+i+1],u=i/n,v=j/n,U=(i+1)/n,V=(j+1)/n;
     triangle(ctx,entry.canvas,tl,tr,br,u,v,U,v,U,V,dpr);
     triangle(ctx,entry.canvas,tl,br,bl,u,v,U,V,u,V,dpr);
   }
 },clear(){ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle='#060a10';ctx.fillRect(0,0,w,h)},release(){}}
}
function gpuSurface(canvas){
 const gl=canvas.getContext('webgl',{alpha:false,antialias:true,depth:false,stencil:false,powerPreference:'low-power'});if(!gl)return null;
 function shader(type,src){const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error('Sphere shader failed');return sh}
 const vert=shader(gl.VERTEX_SHADER,`
 attribute vec2 uv; uniform vec4 tile; uniform vec2 viewport; varying vec2 vUV;
 void main(){vUV=uv;vec2 p=tile.xy+uv*tile.zw;
 vec2 n=(p-viewport*.5)/(viewport*.5);n*=1.0+${SPHERE_STRENGTH.toFixed(4)}*dot(n,n);
 gl_Position=vec4(n.x,-n.y,0.,1.);}
 `);
 const frag=shader(gl.FRAGMENT_SHADER,`precision mediump float;uniform sampler2D poster;varying vec2 vUV;
 void main(){gl_FragColor=texture2D(poster,vUV);}`);
 const program=gl.createProgram();gl.attachShader(program,vert);gl.attachShader(program,frag);gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Sphere program failed');
 gl.useProgram(program);const vertex=gl.createBuffer(),uvs=[],n=10;
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const u=x/n,v=y/n,U=(x+1)/n,V=(y+1)/n;uvs.push(u,v,U,v,U,V,u,v,U,V,u,V)}
 gl.bindBuffer(gl.ARRAY_BUFFER,vertex);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(uvs),gl.STATIC_DRAW);
 const loc=gl.getAttribLocation(program,'uv');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
 const tile=gl.getUniformLocation(program,'tile'),view=gl.getUniformLocation(program,'viewport');
 gl.uniform1i(gl.getUniformLocation(program,'poster'),0);gl.activeTexture(gl.TEXTURE0);
 const textures=new Map();let w=1,h=1;
 function release(){for(const t of textures.values())gl.deleteTexture(t.tex);textures.clear()}
 return {mode:'webgl-sphere',resize(W,H,D){w=W;h=H;canvas.width=Math.max(1,Math.round(w*D));canvas.height=Math.max(1,Math.round(h*D));gl.viewport(0,0,canvas.width,canvas.height);gl.uniform2f(view,w,h)},
 begin(){if(gl.isContextLost())throw Error('Graphics context lost');gl.clearColor(.024,.039,.063,1);gl.clear(gl.COLOR_BUFFER_BIT)},
 draw(entry,x,y,tw,th){let t=textures.get(entry.canvas);if(!t){t={tex:gl.createTexture(),revision:-1};textures.set(entry.canvas,t);if(textures.size>72){const k=textures.keys().next().value;gl.deleteTexture(textures.get(k).tex);textures.delete(k)}}else{textures.delete(entry.canvas);textures.set(entry.canvas,t)}
   gl.bindTexture(gl.TEXTURE_2D,t.tex);
   if(t.revision!==entry.revision){gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
     gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,entry.canvas);t.revision=entry.revision}
   gl.uniform4f(tile,x,y,tw,th);gl.drawArrays(gl.TRIANGLES,0,uvs.length/2)
 },clear(){gl.clearColor(.024,.039,.063,1);gl.clear(gl.COLOR_BUFFER_BIT)},release}
}
export function mountSurface(world,doc){
 let canvas=makeCanvas(doc),renderer=null;
 try{renderer=gpuSurface(canvas)}catch{}
 if(!renderer){canvas=makeCanvas(doc);renderer=canvasSurface(canvas)}
 world.replaceChildren(canvas);world.dataset.surface=renderer?.mode||'unavailable';
 let w=0,h=0,dpr=1;
 return {get mode(){return renderer?.mode},resize(W,H,D){w=W;h=H;dpr=D;renderer?.resize(w,h,dpr)},
 render(tiles){if(!renderer)return;try{renderer.begin();for(const t of tiles)renderer.draw(t.entry,t.x,t.y,t.tw,t.th)}
  catch(e){if(renderer.mode!=='webgl-sphere')throw e;renderer.release();canvas=makeCanvas(doc);renderer=canvasSurface(canvas);world.replaceChildren(canvas);world.dataset.surface=renderer?.mode||'unavailable';renderer?.resize(w,h,dpr);renderer?.begin();for(const t of tiles)renderer?.draw(t.entry,t.x,t.y,t.tw,t.th)}
 },clear(){renderer?.clear();renderer?.release()}}
}

// A real-time, self-contained product model. Distances are in model space.
// The mount is rigid. The head pitches and yaws about its spherical joint.
const TAU = Math.PI * 2;

// Normalized screen position of the glass center, for the light leaving the lens.
export function cameraLensPosition(yaw,pitch,aspect=1) {
  function rotate([x,y,z],a,b) {
    const s=Math.sin(b),c=Math.cos(b),zz=-s*y+c*z;
    return [Math.cos(a)*x+Math.sin(a)*zz,c*y+s*z,-Math.sin(a)*x+Math.cos(a)*zz];
  }
  const local=rotate([0,.137,1.959],yaw*.12,pitch*.2);
  const [x,y,z]=rotate([local[0],local[1]-.12,local[2]-.92],yaw*.88,pitch*.8-.045);
  const focal=2.35/(7.4-z);
  return {x:.5+x*focal*Math.min(1,1/aspect),y:.5-y*focal*Math.min(1,aspect)};
}
const vertexShader = `
  attribute vec3 aPosition, aNormal, aColor;
  attribute vec3 aFinish;
  attribute vec2 aUV;
  uniform vec2 uAngles;
  uniform vec2 uScale;
  varying vec3 vNormal, vView, vLocal, vColor;
  varying vec2 vUV;
  varying vec2 vFinish;
  mat3 yaw(float a) {
    float c=cos(a), s=sin(a);
    return mat3(c,0.,-s, 0.,1.,0., s,0.,c);
  }
  mat3 pitch(float a) {
    float c=cos(a), s=sin(a);
    return mat3(1.,0.,0., 0.,c,-s, 0.,s,c);
  }
  void main() {
    vec3 pivot=vec3(0.,-.12,-.92);
    mat3 rig=yaw(uAngles.x*.88)*pitch(uAngles.y*.80-.045);
    mat3 joint=yaw(uAngles.x*.12*aFinish.z)*pitch(uAngles.y*.20*aFinish.z);
    vec3 p=rig*(joint*(aPosition-pivot)+pivot);
    vNormal=rig*joint*aNormal;
    vView=vec3(0.,.12,7.4)-p;
    vLocal=aPosition; vUV=aUV; vFinish=aFinish.xy; vColor=aColor;
    float distance=7.4-p.z;
    gl_Position=vec4(p.x*uScale.x,p.y*uScale.y,(distance-4.)*.8,distance);
  }`;

const fragmentShader = `
  precision highp float;
  varying vec3 vNormal,vView,vLocal,vColor;
  varying vec2 vFinish,vUV;
  uniform sampler2D uDecal;
  uniform float uTick;
  float gaussian(vec3 d,vec3 axis,float k){return exp((dot(d,normalize(axis))-1.)*k);}
  float band(float v,float lo,float hi,float feather) {
    return smoothstep(lo-feather,lo+feather,v)*(1.-smoothstep(hi-feather,hi+feather,v));
  }
  void main(){
    vec3 n=normalize(vNormal), v=normalize(vView), r=reflect(-v,n);
    float material=vFinish.x,m=vFinish.y;
    float nv=max(dot(n,v),0.);
    vec3 key=normalize(vec3(-.7,.93,1.2));
    float ndl=max(dot(n,key),0.);
    float fill=max(dot(n,normalize(vec3(1.,.35,.05))),0.);
    float under=max(dot(n,normalize(vec3(-.18,-.62,.54))),0.);
    float occlusion=.91+.09*clamp(vLocal.y+.6,0.,1.);
    vec3 base=vColor;
    vec3 light=vec3(.22,.225,.24)+vec3(.74,.73,.70)*ndl+
      vec3(.18,.195,.235)*fill+vec3(.09,.083,.083)*under;
    float rough=m;
    float rim=pow(1.-nv,3.);
    float strip=band(r.y,.48,.94,.065+rough*.18)*band(r.x,-.96,.25,.09+rough*.18);
    float sideStrip=band(r.x,.70,.91,.055+rough*.12)*band(r.y,-.42,.77,.13);
    float back=gaussian(r,vec3(-.86,.18,-.45),16.);
    float red=gaussian(r,vec3(.85,-.30,-.75),12.);
    vec3 reflection=vec3(.98,.98,.96)*strip*.57+
      vec3(.61,.72,.83)*sideStrip*.52+vec3(.55,.55,.58)*back*.65+
      vec3(.80,.075,.063)*red*.60;
    vec3 outColor=base*light*occlusion+reflection*(.25+(.52-.4*rough)+.23*rim)+rim*.022;
    if(material>1.5 && material<2.5){
      // Optical glass: bowed normals bend the three studio lights across the lens.
      vec2 uv=vUV*2.-1.;
      float d=length(uv);
      float pupil=1.-smoothstep(.34,.50,d);
      float rings=.5+.5*cos(d*100.);
      vec3 coating=mix(vec3(.025,.053,.058),vec3(.065,.088,.126),smoothstep(.23,.99,d));
      coating+=vec3(.036,.047,.050)*rings*smoothstep(.42,.58,d);
      coating*=1.-.83*pupil;
      float irisEdge=exp(-abs(d-.49)*95.);
      coating+=vec3(.095,.121,.130)*irisEdge;
      float cyan=gaussian(r,vec3(-.35,.43,1.),43.);
      float purple=gaussian(r,vec3(.44,-.5,1.),22.);
      float glint=gaussian(r,vec3(-.32,.37,.96),260.);
      vec2 reflectionCenter=vec2(-.24+.12*n.x,.31+.09*n.y);
      vec2 streak=(uv-reflectionCenter)*vec2(2.7,6.8);
      vec2 smallStreak=(uv-reflectionCenter-vec2(.19,.095))*vec2(13.,19.);
      float windowLight=exp(-dot(streak,streak)*2.);
      float secondLight=exp(-dot(smallStreak,smallStreak));
      float innerArc=exp(-abs(d-.68)*40.)*smoothstep(.08,.86,uv.y-.55*uv.x);
      outColor=coating+vec3(.15,.31,.32)*cyan+vec3(.08,.026,.17)*purple+
        vec3(.53,.67,.70)*glint+reflection*.46+vec3(.13,.17,.18)*rim+
        vec3(.18,.30,.34)*windowLight+vec3(.42,.51,.48)*secondLight+vec3(.11,.18,.21)*innerArc;
    } else if(material>2.5 && material<3.5) {
      outColor=vec3(.86,.047,.042)*(.91+.09*sin(uTick*.9))+base*ndl*.08;
    } else if(material>3.5 && material<4.5) {
      vec4 stamp=texture2D(uDecal,vUV);
      if(stamp.a<.08) discard;
      outColor=mix(outColor,vec3(.105,.119,.122)*(.75+ndl*.4),stamp.a);
    }
    gl_FragColor=vec4(clamp(outColor,0.,1.),1.);
  }`;

const metal = (rgb, roughness=.46, kind=1) => [rgb.map(value => value / 255),kind,roughness];
const finishes = {
  alloy: metal([162,163,160],.55), lip: metal([190,190,181],.31),
  side: metal([140,144,143],.50), titanium: metal([105,110,110],.41),
  graphite: metal([49,52,54],.62), rubber: metal([20,23,25],.96),
  black: metal([13,16,18],.81), baffle: metal([26,32,33],.54),
  satin: metal([83,88,87],.30), lens: metal([14,30,35],.08,2),
  indicator: metal([217,20,21],.23,3), ink: metal([165,166,163],.62,4),
};

function makeGeometry() {
  const vertices=[];
  let articulated=1;
  const normalize = a => {const len=Math.hypot(...a)||1; return a.map(v=>v/len);};
  const subtract = (a,b) => a.map((v,i)=>v-b[i]);
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const vertex=(p,n,f,uv=[0,0])=>vertices.push(...p,...n,...f[0],f[1],f[2],articulated,...uv);
  function surface(getPoint,nu,nv,finish,reverse=false,smooth=true) {
    const rows=[];
    for(let j=0;j<=nv;j++){
      const row=[];
      for(let i=0;i<=nu;i++){
        const u=i/nu,v=j/nv;
        const point=getPoint(u,v);
        const du=subtract(getPoint(u+.0002,v),getPoint(u-.0002,v));
        const dv=subtract(getPoint(u,Math.min(1,v+.0002)),getPoint(u,Math.max(0,v-.0002)));
        let normal=normalize(cross(du,dv));
        if(reverse)normal=normal.map(x=>-x);
        row.push([point,normal,[u,v]]);
      }
      rows.push(row);
    }
    for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){
      const a=rows[j][i],b=rows[j][i+1],c=rows[j+1][i+1],d=rows[j+1][i];
      const panel=smooth ? null : normalize(cross(subtract(b[0],a[0]),subtract(d[0],a[0])));
      for(const pt of [a,b,c,a,c,d]) vertex(pt[0],panel||pt[1],finish,pt[2]);
    }
  }
  const powSign=(x,e)=>Math.sign(x)*Math.pow(Math.abs(x),e);
  const profile=(rings,finish,options={})=>{
    const {exp=1,offset=[0,0,0],axis='z',segments=64,reverse=false}=options;
    for(let j=1;j<rings.length;j++){
      const [w0,h0,z0]=rings[j-1], [w1,h1,z1]=rings[j];
      surface((u,v)=>{
        const a=u*TAU;
        const x=powSign(Math.cos(a),exp)*(w0+(w1-w0)*v);
        const y=powSign(Math.sin(a),exp)*(h0+(h1-h0)*v);
        const z=z0+(z1-z0)*v;
        const p=axis==='x' ? [z,y,-x] : axis==='y' ? [x,z,-y] : [x,y,z];
        return p.map((n,k)=>n+offset[k]);
      },segments,1,finish,reverse);
    }
  };
  const turned=(rz,finish,opts)=>profile(rz.map(([r,z])=>[r,r,z]),finish,opts);
  const optics=(cx,cy,z,radius,depth,finish)=>{
    // A radial glass element uses Cartesian UV for a continuous optical coating.
    const point=(u,v)=>{
      const a=u*TAU, rr=.0001+v*.9999;
      return [cx+radius*rr*Math.cos(a),cy+radius*rr*Math.sin(a),z+depth*(1-rr*rr)];
    };
    const start=vertices.length;
    surface(point,72,10,finish,true);
    for(let i=start;i<vertices.length;i+=14){
      vertices[i+12]=(vertices[i]-cx)/(2*radius)+.5;
      vertices[i+13]=(vertices[i+1]-cy)/(2*radius)+.5;
    }
  };
  // Rounded, die-cast enclosure with a separate rear hatch and front gasket.
  profile([[.02,.02,-.89],[.47,.42,-.89],[.56,.48,-.86],[.61,.51,-.76],[.626,.52,-.60],[.637,.526,.71],[.626,.517,.81]],finishes.alloy,{exp:.59});
  profile([[.565,.481,-.883],[.574,.49,-.868]],finishes.rubber,{exp:.60});
  profile([[.623,.515,.77],[.640,.526,.798],[.640,.526,.826],[.624,.51,.846]],finishes.titanium,{exp:.59});
  profile([[.623,.511,.83],[.625,.51,.87],[.611,.494,.90],[.575,.466,.918],[.0001,.0001,.918]],finishes.black,{exp:.59});
  profile([[.623,.514,.842],[.626,.516,.851],[.625,.515,.863]],finishes.rubber,{exp:.59});
  // Distinct extruded visor with a warm rolled metal edge and shadowed underside.
  const hood=(u,v,inner=false)=>{
    const a=-.22+u*(Math.PI+.44);
    const w=.680-(inner?.022:0),h=.570-(inner?.030:0);
    const top=Math.max(0,Math.sin(a));
    const front=.907+.241*top;
    const rear=-.79+.17*(1-top);
    return [powSign(Math.cos(a),.73)*w,.018+powSign(Math.sin(a),.72)*h,rear+(front-rear)*v];
  };
  surface((u,v)=>hood(u,v),66,2,finishes.side);
  surface((u,v)=>hood(u,v,true),66,2,finishes.graphite,true);
  for(const z of [0,1]){
    surface((u,v)=>hood(u,z).map((x,i)=>x+(hood(u,z,true)[i]-x)*v),66,1,finishes.lip,z===0);
  }
  for(const side of [0,1]){
    surface((u,v)=>hood(side,u).map((x,i)=>x+(hood(side,u,true)[i]-x)*v),8,1,finishes.lip,side===0);
  }
  // A nested machined barrel, retaining ring, baffle and recessed coated lens.
  const lensOffset={offset:[0,.017,0],segments:88};
  turned([[.001,.910],[.408,.910],[.442,.923],[.454,.949],[.451,.968],[.434,.982],[.423,.984]],finishes.graphite,lensOffset);
  turned([[.424,.976],[.426,.987],[.419,.993],[.404,.993],[.401,.982]],finishes.satin,lensOffset);
  turned([[.405,.988],[.387,.99],[.370,.976],[.352,.969],[.333,.963],[.309,.963]],finishes.black,lensOffset);
  for(let i=0;i<3;i++){
    const r=.324+i*.023;
    turned([[r+.006,.964+i*.004],[r,.970+i*.004],[r-.003,.966+i*.004]],finishes.baffle,lensOffset);
  }
  optics(0,.017,.962,.309,.077,finishes.lens);
  for(const [x,y] of [[-.47,-.22],[.47,-.22],[-.47,.246],[.47,.246]]){
    const o={offset:[x,y,0],segments:22};
    turned([[.037,.917],[.039,.926],[.033,.933],[.026,.934],[.001,.932]],finishes.titanium,o);
    turned([[.014,.934],[.014,.936],[.001,.936]],finishes.black,{...o,segments:6});
  }
  // Small status light is separate from the optics so it keeps physical parallax.
  turned([[.039,.922],[.038,.929],[.027,.933],[.001,.934]],finishes.rubber,{offset:[.395,-.323,0],segments:26});
  optics(.395,-.323,.934,.019,.006,finishes.indicator);
  // Enclosure brand plate sits flush on the planar portion of the side.
  for(const sign of [-1,1]){
    surface((u,v)=>[sign*.682,-.078+v*.16,.26+(.5-u)*.65*sign],1,1,finishes.ink,sign<0);
  }
  // Friction joint, turning neck, wall flange and countersunk mounting holes.
  articulated=0;
  const arm={offset:[0,-.12,0],segments:52};
  turned([[.185,-1.20],[.23,-1.17],[.27,-1.11],[.29,-1.00],[.31,-.91]],finishes.graphite,arm);
  turned([[.178,-1.34],[.225,-1.30],[.261,-1.24],[.280,-1.17],[.280,-1.12],[.263,-1.065],[.231,-1.02]],finishes.satin,arm);
  turned([[.198,-1.42],[.22,-1.40],[.23,-1.36],[.218,-1.32],[.175,-1.31]],finishes.graphite,arm);
  turned([[.259,-1.69],[.224,-1.65],[.179,-1.59],[.177,-1.43],[.185,-1.40]],finishes.side,arm);
  turned([[.001,-1.81],[.402,-1.81],[.447,-1.798],[.466,-1.775],[.468,-1.72],[.459,-1.69],[.428,-1.663],[.378,-1.65],[.249,-1.64]],finishes.alloy,arm);
  turned([[.469,-1.766],[.470,-1.753],[.468,-1.745]],finishes.graphite,arm);
  for(let i=0;i<3;i++){
    const a=i*TAU/3+.42;
    const o={offset:[.365*Math.cos(a),-.12+.365*Math.sin(a),0],segments:20};
    turned([[.047,-1.657],[.041,-1.650],[.026,-1.646],[.001,-1.646]],finishes.satin,o);
    turned([[.018,-1.645],[.001,-1.645]],finishes.black,{...o,segments:6});
  }
  return new Float32Array(vertices);
}

function labelTexture(){
  const image=document.createElement('canvas');
  image.width=512;image.height=144;
  const c=image.getContext('2d');
  c.fillStyle='#1d2528';
  c.font='bold 100px Arial, sans-serif';
  c.fillText('JJ',10,112);
  c.fillRect(135,32,3,79);
  c.font='bold 37px Arial, sans-serif';
  c.fillText('SEGURANÇA',156,67);
  c.font='25px Arial, sans-serif';
  c.fillText('ELETRÔNICA',158,108);
  return image;
}

// Devices without WebGL use pre-rendered views of this exact mesh, loaded on demand.
function drawFallback(canvas) {
  const ctx=canvas.getContext('2d');
  const atlas=new Image();
  let lastYaw=-.62, lastPitch=-.11, disposed=false;
  function draw(yaw=lastYaw,pitch=lastPitch) {
    lastYaw=yaw;lastPitch=pitch;
    if(disposed || !ctx || !atlas.complete || !atlas.naturalWidth)return;
    const ratio=Math.min(window.devicePixelRatio||1,2);
    const w=Math.max(1,Math.min(1000,Math.round(canvas.clientWidth*ratio)));
    const h=Math.max(1,Math.min(1000,Math.round(canvas.clientHeight*ratio)));
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    const size=Math.min(w,h);
    const index=Math.min(12,Math.max(0,Math.round((yaw+1.2)/.2)));
    const frame=atlas.naturalWidth/5;
    const tilt=(pitch+.11)*Math.sin(yaw)*.65;
    ctx.clearRect(0,0,w,h);ctx.save();ctx.translate(w/2,h/2);
    const residual=Math.max(-.1,Math.min(.1,yaw-(index*.2-1.2)));
    ctx.translate(residual*size*.055,0);
    ctx.transform(1+residual*Math.sin(yaw)*.18,0,residual*.10,1,0,0);
    ctx.rotate(tilt);ctx.translate(0,-Math.max(-.25,Math.min(.25,pitch+.11))*size*.09);
    ctx.drawImage(atlas,(index%5)*frame,Math.floor(index/5)*frame,frame,frame,-size/2,-size/2,size,size);
    ctx.restore();
  }
  atlas.onload=()=>draw();
  atlas.src=new URL('./camera-angles.webp',import.meta.url).href;
  return {draw,destroy(){disposed=true;atlas.onload=null;}};
}

function webGLModel(canvas,gl) {
  const shaders=[];
  const compile=(type,source)=>{
    const s=gl.createShader(type);
    gl.shaderSource(s,source);gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
    shaders.push(s);return s;
  };
  const program=gl.createProgram();
  gl.attachShader(program,compile(gl.VERTEX_SHADER,vertexShader));
  gl.attachShader(program,compile(gl.FRAGMENT_SHADER,fragmentShader));
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const model=makeGeometry(), buffer=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,model,gl.STATIC_DRAW);
  let offset=0;
  for(const [name,count] of [['aPosition',3],['aNormal',3],['aColor',3],['aFinish',3],['aUV',2]]){
    const attr=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(attr);
    gl.vertexAttribPointer(attr,count,gl.FLOAT,false,56,offset*4);offset+=count;
  }
  const decal=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,decal);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,labelTexture());
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  const angles=gl.getUniformLocation(program,'uAngles'), scale=gl.getUniformLocation(program,'uScale'), tick=gl.getUniformLocation(program,'uTick');
  gl.uniform1i(gl.getUniformLocation(program,'uDecal'),0);
  gl.enable(gl.DEPTH_TEST);gl.clearColor(0,0,0,0);
  const count=model.length/14;
  let disposed=false;
  return {
    draw(yaw=-.62,pitch=-.06,time=0){
      if(disposed||gl.isContextLost())return;
      const ratio=Math.min(window.devicePixelRatio||1,2);
      const width=Math.max(1,Math.min(1300,Math.round(canvas.clientWidth*ratio)));
      const height=Math.max(1,Math.min(1300,Math.round(canvas.clientHeight*ratio)));
      if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
      gl.viewport(0,0,width,height);
      gl.uniform2f(scale,4.7*Math.min(1,height/width),4.7*Math.min(1,width/height));
      gl.uniform2f(angles,yaw,pitch);gl.uniform1f(tick,(time||0)*.001);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.drawArrays(gl.TRIANGLES,0,count);
    },
    destroy(){
      disposed=true;gl.deleteBuffer(buffer);gl.deleteTexture(decal);gl.deleteProgram(program);
      shaders.forEach(shader=>gl.deleteShader(shader));
    }
  };
}

export function createCamera(canvas) {
  const options={alpha:true,antialias:true,premultipliedAlpha:false,depth:true,powerPreference:'low-power'};
  const gl=canvas.getContext('webgl',options);
  if(!gl)return drawFallback(canvas);
  let renderer, lastYaw=-.62, lastPitch=-.06, lastTime=0;
  function showPoster() {
    const index=Math.min(12,Math.max(0,Math.round((lastYaw+1.2)/.2)));
    canvas.style.backgroundImage=`url("${new URL('./camera-angles.webp',import.meta.url).href}")`;
    canvas.style.backgroundSize='500% 300%';
    canvas.style.backgroundRepeat='no-repeat';
    canvas.style.backgroundPosition=`${(index%5)*25}% ${Math.floor(index/5)*50}%`;
  }
  function restore() {
    try {
      renderer=webGLModel(canvas,gl);
      renderer.draw(lastYaw,lastPitch,lastTime);
      canvas.style.removeProperty('background-image');
    } catch {
      renderer=null;
      showPoster();
    }
  }
  function lost(event) {
    event.preventDefault();
    renderer=null;showPoster();
  }
  canvas.addEventListener('webglcontextlost',lost);
  canvas.addEventListener('webglcontextrestored',restore);
  restore();
  return {
    draw(yaw=lastYaw,pitch=lastPitch,time=lastTime){
      lastYaw=yaw;lastPitch=pitch;lastTime=time;
      if(renderer)renderer.draw(yaw,pitch,time);
      else showPoster();
    },
    destroy(){
      canvas.removeEventListener('webglcontextlost',lost);
      canvas.removeEventListener('webglcontextrestored',restore);
      renderer?.destroy();
      canvas.style.removeProperty('background-image');
    }
  };
}

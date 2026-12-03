// A real-time, self-contained product model. Distances are in model space.
// The mount is rigid. The head pitches and yaws about its spherical joint.
const TAU = Math.PI * 2;

// The wall plate has a fixed orientation. The ball and the enclosure turn around
// their common mechanical center, in front of the fixed mounting stem.
const vertexShader = `
  attribute vec3 aPosition, aNormal, aColor, aFinish;
  attribute vec2 aUV;
  uniform vec2 uAngles, uScale;
  varying vec3 vNormal, vView, vLocal, vLocalView, vColor;
  varying vec2 vUV, vFinish;
  mat3 yaw(float a) {
    float c=cos(a), s=sin(a);
    return mat3(c,0.,-s, 0.,1.,0., s,0.,c);
  }
  mat3 pitch(float a) {
    float c=cos(a), s=sin(a);
    return mat3(1.,0.,0., 0.,c,-s, 0.,s,c);
  }
  void main() {
    vec3 pivot=vec3(0.,-.59,-.34);
    mat3 mount=yaw(-.65)*pitch(-.065);
    mat3 rotation=mount;
    if(aFinish.z>.5) rotation=yaw(uAngles.x)*pitch(uAngles.y-.045);
    vec3 p=rotation*(aPosition-pivot)+mount*pivot-vec3(.22,0.,0.);
    vec3 eye=vec3(0.,.075,7.35)-p;
    vNormal=rotation*aNormal; vView=eye;
    vLocalView=vec3(dot(eye,rotation[0]),dot(eye,rotation[1]),dot(eye,rotation[2]));
    vLocal=aPosition; vUV=aUV; vFinish=aFinish.xy; vColor=aColor;
    float distance=7.35-p.z;
    gl_Position=vec4(p.x*uScale.x,p.y*uScale.y,(distance-4.)*.8,distance);
  }`;

const fragmentShader = `
  precision highp float;
  varying vec3 vNormal,vView,vLocal,vLocalView,vColor;
  varying vec2 vFinish,vUV;
  uniform sampler2D uDecal,uPowder,uFacade;
  uniform float uFocus;
  float glowLobe(vec3 r,vec3 axis,float falloff) {
    return exp((dot(r,normalize(axis))-1.)*falloff);
  }
  float band(float t,float low,float high,float feather) {
    return smoothstep(low-feather,low+feather,t)*(1.-smoothstep(high-feather,high+feather,t));
  }
  vec3 environment(vec3 r,float rough) {
    // Broad sky above the building, warm glazing on the right, stone bounce below.
    float sky=band(r.y,.42,.92,.13+rough*.20)*band(r.x,-.95,.28,.16+rough*.14);
    float glazing=band(r.x,.47,.92,.07+rough*.15)*band(r.y,-.26,.67,.10+rough*.13);
    float edge=glowLobe(r,vec3(-.90,.36,-.44),12.);
    return vec3(.54,.58,.61)*sky+vec3(.64,.49,.31)*glazing+vec3(.33,.30,.25)*edge;
  }
  vec3 facadeReflection(vec3 direction,float blur) {
    vec3 d=normalize(direction);
    vec2 uv=vec2(.5+atan(d.x,d.z)*.15915494,.5+asin(clamp(d.y,-1.,1.))*.31830989);
    return texture2D(uFacade,uv,blur).rgb;
  }
  vec3 glass(vec3 n,vec3 v,vec3 r) {
    vec2 uv=vUV*2.-1.;
    vec3 localEye=normalize(vLocalView);
    vec2 slope=localEye.xy/max(.39,localEye.z);
    // The stop and the second group sit under the convex front element.
    // Focusing translates the inner group slightly along its actual optical axis.
    vec2 group=(uv-slope*(.102-.013*uFocus))*(1.0+.031*uFocus);
    float radius=length(group);
    float angle=atan(group.y,group.x);
    float sector=6.2831853/8.;
    float phase=mod(angle+.18+.28*(radius-.34),sector)-sector*.5;
    float stop=radius*cos(phase);
    float opening=smoothstep(.315,.365,stop);
    float blades=band(stop,.345,.574,.046);
    float bladeSide=smoothstep(-.35,.36,phase);
    float overlap=exp(-abs(phase-(radius-.36)*.9)*46.);
    vec3 glassColor=mix(vec3(.007,.010,.013),vec3(.017,.028,.033),smoothstep(.08,.34,radius));
    glassColor+=opening*vec3(.007,.009,.011);
    glassColor+=blades*(vec3(.012,.015,.016)*bladeSide-vec3(.006)*overlap);
    float innerRim=exp(-abs(radius-.605)*72.);
    float outerRim=exp(-abs(radius-.82)*44.);
    glassColor+=innerRim*vec3(.024,.040,.042)+outerRim*vec3(.017,.031,.032);
    vec2 rear=group-slope*.075;
    float phosphate=exp(-dot((rear-vec2(-.17,.34))*vec2(2.2,3.5),(rear-vec2(-.17,.34))*vec2(2.2,3.5)));
    glassColor+=vec3(.019,.040,.052)*phosphate;
    // Each glass surface reflects the actual hero facade with a different curvature.
    // Leaf silhouettes and the roofline drift relative to the pupil under parallax.
    vec3 frontScene=facadeReflection(r,0.);
    vec3 innerReflection=reflect(-v,normalize(n+vec3(.082,-.122,.090)));
    vec3 innerScene=facadeReflection(innerReflection,1.4);
    float opticalEdge=smoothstep(.37,.94,length(uv));
    float edge=pow(1.-max(dot(n,v),0.),3.);
    float frontAmount=.29+.74*smoothstep(.22,.96,length(uv))+.58*edge;
    vec3 reflected=frontScene*vec3(.23,.26,.25)*frontAmount+
      innerScene*vec3(.012,.028,.032);
    vec3 petrol=vec3(.010,.033,.036)*opticalEdge*(.65+.35*frontScene.g);
    return (glassColor+reflected+petrol)*(1.-.42*smoothstep(.94,1.,length(uv)));
  }
  void main() {
    vec3 n=normalize(vNormal),v=normalize(vView),r=reflect(-v,n);
    float material=vFinish.x, rough=vFinish.y;
    float nv=max(dot(n,v),0.);
    float softKey=max(dot(n,normalize(vec3(-.67,1.00,.79))),0.);
    float facade=max(dot(n,normalize(vec3(1.,.16,.51))),0.);
    float heel=max(dot(n,normalize(vec3(-.64,.26,-.75))),0.);
    float sky=.5+.5*n.y;
    vec3 irradiance=vec3(.23,.23,.23)+vec3(.15,.17,.20)*sky+
       vec3(.65,.645,.61)*softKey+vec3(.255,.190,.117)*facade+
       vec3(.11,.095,.075)*heel;
    vec2 grainUV=vec2(vLocal.z+.37*vLocal.y,vLocal.y+.61*vLocal.x);
    vec2 grain=texture2D(uPowder,grainUV*1.45).rg;
    vec3 base=vColor*(1.+(grain.r-.5)*.055);
    float progress=clamp((vLocal.z+.75)/1.68,0.,1.);
    float hem=sin(.18-.43*progress);
    float hemHeight=.018+sign(hem)*pow(abs(hem),.66)*.576;
    float hoodShade=band(hemHeight-vLocal.y,-.006,.13,.026)*
      smoothstep(.45,.62,abs(vLocal.x))*band(vLocal.z,-.75,.90,.045);
    float browShade=smoothstep(.86,.94,vLocal.z)*smoothstep(.08,.52,vLocal.y);
    float socketShade=exp(-abs(vLocal.y+.702)*11.-abs(vLocal.z+.34)*5.);
    float ambientOcclusion=(.84+.16*smoothstep(-.47,.4,vLocal.y))*
      (1.-.23*hoodShade)*(1.-.25*browShade)*(1.-.29*socketShade);
    float rim=pow(1.-nv,3.);
    float specMix=mix(.31,.085,rough);
    vec3 radiance=base*irradiance*ambientOcclusion+
      (environment(r,rough)*(specMix+.18*rim)+facadeReflection(r,5.)*.043*(1.-rough*.48))*
      (.95+.10*grain.g)*ambientOcclusion;
    if(material>1.5 && material<2.5)radiance=glass(n,v,r);
    else if(material>2.5 && material<3.5) {
      radiance=vec3(.53,.069,.046)*(.79+.21*softKey);
    } else if(material>3.5 && material<4.5) {
      vec4 ink=texture2D(uDecal,vUV);
      if(ink.a<.09)discard;
      radiance=mix(radiance,ink.rgb*(.65+.29*softKey+.11*facade),ink.a);
    } else if(material>4.5) {
      // Smoked infrared windows, dormant in daylight. The contacts are behind glass.
      vec2 q=vUV*2.-1.;float d=length(q);
      vec2 die=abs(q+normalize(vLocalView).xy*.115);
      float chip=(1.-smoothstep(.27,.34,max(die.x,die.y)))*smoothstep(.08,.30,d);
      float glazing=glowLobe(r,vec3(-.45,.65,.8),22.);
      radiance=vec3(.060,.059,.061)+vec3(.12,.074,.064)*chip+
        vec3(.055,.060,.069)*glazing+vec3(.033)*exp(-abs(d-.81)*42.);
    }
    gl_FragColor=vec4(clamp(radiance,0.,1.),1.);
  }`;
const metal = (rgb, roughness=.46, kind=1) => [rgb.map(value => value / 255),kind,roughness];
const finishes = {
  alloy: metal([143,147,143],.73), lip: metal([193,195,181],.37),
  side: metal([173,178,170],.78), titanium: metal([107,112,110],.56),
  graphite: metal([49,53,53],.70), rubber: metal([17,20,21],.98),
  black: metal([25,29,30],.83), baffle: metal([36,39,39],.65),
  satin: metal([92,97,94],.39), lens: metal([14,30,35],.08,2),
  indicator: metal([137,20,14],.55,3), ink: metal([165,166,163],.62,4),
  smoked: metal([24,23,24],.13,5), ceramic: metal([62,65,63],.72),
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
  const optics=(cx,cy,z,radius,depth,finish,segments=76,bands=9)=>{
    // A radial glass element uses Cartesian UV for a continuous optical coating.
    const point=(u,v)=>{
      const a=u*TAU, rr=.0001+v*.9999;
      return [cx+radius*rr*Math.cos(a),cy+radius*rr*Math.sin(a),z+depth*(1-rr*rr)];
    };
    const start=vertices.length;
    surface(point,segments,bands,finish,true);
    for(let i=start;i<vertices.length;i+=14){
      vertices[i+12]=(vertices[i]-cx)/(2*radius)+.5;
      vertices[i+13]=(vertices[i+1]-cy)/(2*radius)+.5;
    }
  };
  // The lobed socket and its recessed washer are actual intersecting surfaces.
  function fastener(cx,cy,z,r,axis='z') {
    const o={offset:[cx,cy,z],axis,segments:24};
    turned([[r*1.25,-.006],[r*1.25,0],[r,.002]],finishes.rubber,o);
    turned([[r,0],[r,.004],[r*.88,.008],[r*.34,.008],[r*.31,.0055]],finishes.satin,o);
    surface((u,v)=>{
      const a=u*TAU,s=r*(.33+.073*Math.cos(6*a))*v;
      const x=s*Math.cos(a),y=s*Math.sin(a);
      return axis==='x' ? [cx+.0085,cy+y,z-x] : [cx+x,cy+y,z+.0085];
    },36,1,finishes.rubber,true);
  }
  // Rounded, die-cast enclosure with a separate rear hatch and front gasket.
  profile([[.02,.02,-.89],[.44,.38,-.89],[.52,.44,-.852],[.580,.48,-.78],[.618,.511,-.64],[.628,.517,.58],[.639,.525,.70],[.626,.517,.81]],finishes.alloy,{exp:.59});
  profile([[.565,.481,-.883],[.574,.49,-.868]],finishes.rubber,{exp:.60});
  profile([[.623,.515,.77],[.640,.526,.798],[.640,.526,.826],[.624,.51,.846]],finishes.titanium,{exp:.59});
  profile([[.623,.511,.83],[.625,.51,.87],[.611,.494,.90],[.575,.466,.918],[.0001,.0001,.918]],finishes.black,{exp:.59});
  profile([[.623,.514,.842],[.626,.516,.851],[.625,.515,.863]],finishes.rubber,{exp:.59});
  // Distinct extruded visor with a warm rolled metal edge and shadowed underside.
  const hood=(u,v,inner=false)=>{
    const hem=.18-.43*v;
    const a=hem+u*(Math.PI-2*hem);
    const shoulder=Math.min(1,Math.max(0,(v-.035)/.15));
    const aft=1-shoulder*shoulder*(3-2*shoulder);
    const w=.680-(inner?.018:0)-.041*aft,h=.576-(inner?.024:0)-.027*aft;
    const top=Math.max(0,Math.sin(a));
    const front=.862+.215*top+.043*top*top;
    const rear=-.805+.13*(1-top);
    const fold=.012*Math.exp(-Math.pow((top-.68)/.063,2))*Math.sin(Math.PI*v);
    return [powSign(Math.cos(a),.66)*(w-fold),.018+powSign(Math.sin(a),.66)*(h-fold),rear+(front-rear)*v];
  };
  surface((u,v)=>hood(u,v),66,9,finishes.side);
  surface((u,v)=>hood(u,v,true),66,9,finishes.graphite,true);
  for(const z of [0,1]){
    surface((u,v)=>hood(u,z).map((x,i)=>x+(hood(u,z,true)[i]-x)*v),66,1,finishes.lip,z===0);
  }
  for(const side of [0,1]){
    surface((u,v)=>hood(side,u).map((x,i)=>x+(hood(side,u,true)[i]-x)*v),8,1,finishes.lip,side===0);
  }
  // A nested machined barrel, retaining ring, baffle and recessed coated lens.
  const lensOffset={offset:[0,.017,0],segments:88};
  // A continuous section avoids overlapping circular surfaces at oblique angles.
  turned([[.432,.916],[.434,.922],[.431,.928],[.424,.934]],finishes.rubber,lensOffset);
  turned([[.424,.934],[.423,.971],[.415,.988],[.402,.997],[.398,.997]],finishes.graphite,lensOffset);
  turned([[.398,.997],[.392,1.000],[.387,.999],[.384,.996]],finishes.satin,lensOffset);
  turned([[.384,.996],[.376,.993],[.371,.987],[.366,.980],[.362,.981],[.358,.976],[.354,.966],[.350,.966],[.345,.958],[.340,.949],[.332,.942],[.319,.938]],finishes.baffle,lensOffset);
  optics(0,.017,.938,.319,.064,finishes.lens);
  for(const sign of [-1,1]){
    for(const y of [-.105,.038,.181]){
      const x=sign*(.483-.022*Math.abs(y));
      const o={offset:[x,y,.918],segments:26};
      turned([[.065,0],[.067,.006],[.063,.012],[.053,.015],[.048,.011]],finishes.graphite,o);
      optics(x,y,.930,.050,.008,finishes.smoked,28,3);
    }
    for(const y of [-.312,.334])fastener(sign*.452,y,.919,.022);
    // Weather-sealed service door, cast into each flank below the visor.
    const shellAt=(y)=>.629*Math.pow(Math.max(0,1-Math.pow(Math.abs(y)/.520,3.39)),1/3.39);
    const door=(u,size,height)=>{
      const a=u*TAU,y=-.251+powSign(Math.sin(a),.45)*.128*size;
      return [sign*(shellAt(y)+height),y,.19+sign*powSign(Math.cos(a),.32)*.51*size];
    };
    const doorBand=(s0,s1,h0,h1,finish)=>{
      surface((u,v)=>door(u,s0+(s1-s0)*v,h0+(h1-h0)*v),44,1,finish,true);
    };
    doorBand(1.0,.965,.005,.011,finishes.rubber);
    doorBand(.965,.925,.011,.019,finishes.titanium);
    doorBand(.925,.0001,.019,.019,finishes.alloy);
    for(const z of [-.209,.586]){
      const y=-.262,x=shellAt(y)+.021;
      surface((u,v)=>{
        const a=u*TAU,r=.019*v;
        return [sign*(x+.002*(1-v)),y+r*Math.sin(a),z+sign*r*Math.cos(a)];
      },22,1,finishes.graphite,true);
      surface((u,v)=>{
        const a=u*TAU,r=(.007+.0025*Math.cos(6*a))*v;
        return [sign*(x+.004),y+r*Math.sin(a),z+sign*r*Math.cos(a)];
      },24,1,finishes.rubber,true);
    }
    // Recessed transverse cooling ribs under the overhanging sunshield.
    for(let j=0;j<5;j++){
      const z=-.60+j*.090;
      surface((u,v)=>{
        const a=-.78+u*.78, y=Math.sin(a)*.520, x=shellAt(y)+.009;
        return [sign*x,y,z+v*.038];
      },12,1,finishes.graphite,sign<0);
      surface((u,v)=>{
        const a=-.78+u*.78,y=Math.sin(a)*.520;
        return [sign*(shellAt(y)+.009-.008*v),y,z+.038+.017*v];
      },12,1,finishes.titanium,sign<0);
    }
  }
  // Small status light is separate from the optics so it keeps physical parallax.
  turned([[.039,.922],[.038,.929],[.027,.933],[.001,.934]],finishes.rubber,{offset:[.395,-.323,0],segments:26});
  optics(.395,-.323,.934,.015,.004,finishes.indicator,20,3);
  // Enclosure brand plate sits flush on the planar portion of the side.
  for(const sign of [-1,1]){
    surface((u,v)=>{
      const y=.095+v*.115;
      const x=.680*Math.pow(1-Math.pow((y-.018)/.576,2/.66),.66/2)+.0014;
      return [sign*x,y,.31+(.5-u)*.55*sign];
    },2,6,finishes.ink,sign<0);
  }
  // Rear body gasket and the stem that connects the body to its under-slung ball.
  profile([[.59,.495,-.770],[.601,.503,-.75],[.601,.503,-.724]],finishes.graphite,{exp:.59});
  const socket={offset:[0,0,-.34],axis:'y',segments:56};
  turned([[.045,-.736],[.104,-.704],[.140,-.657],[.155,-.610],[.154,-.574],[.143,-.531],[.119,-.490],[.082,-.456]],finishes.satin,socket);
  turned([[.119,-.523],[.161,-.501],[.168,-.475],[.150,-.452]],finishes.graphite,socket);
  // The weatherproof plate, rigid cast arm and lower socket all stay still.
  articulated=0;
  const arm={offset:[0,-.750,0],segments:58};
  profile([[.24,.239,-1.63],[.232,.210,-1.569],[.185,.164,-1.48],[.148,.130,-1.28],[.136,.109,-.57],[.155,.121,-.38],[.144,.108,-.274],[.102,.078,-.228],[.001,.001,-.213]],finishes.alloy,{...arm,exp:.68});
  profile([[.142,.110,-1.2],[.140,.109,-1.185]],finishes.titanium,{...arm,exp:.68});
  turned([[.001,-.812],[.128,-.811],[.181,-.788],[.195,-.764],[.194,-.720],[.176,-.685],[.157,-.663]],finishes.graphite,socket);
  turned([[.180,-.733],[.199,-.726],[.201,-.699],[.194,-.680],[.168,-.666]],finishes.titanium,socket);
  for(let i=0;i<20;i++){
    surface((u,v)=>{
      const a=(i+.12+u*.57)*TAU/20,r=.201+.005*Math.sin(u*Math.PI);
      return [r*Math.cos(a),-.726+.027*v,-.34-r*Math.sin(a)];
    },3,1,finishes.satin);
  }
  turned([[.001,-1.79],[.361,-1.79],[.393,-1.782],[.414,-1.766],[.417,-1.710],[.411,-1.688],[.391,-1.668],[.347,-1.653],[.219,-1.640]],finishes.side,arm);
  turned([[.417,-1.754],[.418,-1.741],[.417,-1.735]],finishes.graphite,arm);
  for(let i=0;i<3;i++){
    const a=i*TAU/3+.42;
    fastener(.328*Math.cos(a),-.750+.328*Math.sin(a),-1.648,.028);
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

function powderTexture(gl) {
  // A repeatable, mipmapped powder coat remains attached to the housing as it turns.
  const size=128, pixels=new Uint8Array(size*size*4);
  let seed=90869;
  for(let p=0;p<pixels.length;p+=4){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    pixels[p]=seed>>>24;pixels[p+1]=(seed>>>12)&255;
    pixels[p+2]=128;pixels[p+3]=255;
  }
  const tex=gl.createTexture();gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  return tex;
}

// Orthographic interpolation alone makes small direction changes jump between stills.
// Project landmarks of the actual 3D enclosure and register adjacent fallback views
// before blending them. The fixed mount is its own, stationary image layer.
const atlasColumns=9, yawSamples=25, pitchSamples=3, mountFrame=75;
const atlasSource=new URL('./camera-angles.webp',import.meta.url).href;
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));

function fallbackPose(yaw,pitch){
  return {column:clamp((yaw+1.2)/.1,0,yawSamples-1),row:clamp((pitch+.42)/.35,0,pitchSamples-1)};
}

function enclosureLandmarks(yaw,pitch) {
  const sy=Math.sin(yaw),cy=Math.cos(yaw);
  const sp=Math.sin(pitch-.045),cp=Math.cos(pitch-.045);
  const mountY=-.59*Math.cos(-.065)-.34*Math.sin(-.065);
  const pivotZ=.59*Math.sin(-.065)-.34*Math.cos(-.065);
  const mountX=Math.sin(-.65)*pivotZ-.22,mountZ=Math.cos(-.65)*pivotZ;
  const marks=[];
  for(const z of [-.68,.93])for(const y of [-.37,.42])for(const x of [-.51,.51]){
    const pz=-sp*(y+.59)+cp*(z+.34);
    const f=1.89/(7.35-(-sy*x+cy*pz+mountZ));
    marks.push([.5+f*(cy*x+sy*pz+mountX),.5-f*(cp*(y+.59)+sp*(z+.34)+mountY)]);
  }
  return marks;
}

function poseTransform(from,to) {
  let sx=0,sy=0,tx=0,ty=0;
  for(let i=0;i<from.length;i++){
    sx+=from[i][0];sy+=from[i][1];tx+=to[i][0];ty+=to[i][1];
  }
  sx/=from.length;sy/=from.length;tx/=from.length;ty/=from.length;
  let xx=0,xy=0,yy=0,ax=0,ay=0,bx=0,by=0;
  for(let i=0;i<from.length;i++){
    const x=from[i][0]-sx,y=from[i][1]-sy,u=to[i][0]-tx,v=to[i][1]-ty;
    xx+=x*x;xy+=x*y;yy+=y*y;ax+=x*u;ay+=y*u;bx+=x*v;by+=y*v;
  }
  const det=xx*yy-xy*xy;
  const a=(ax*yy-ay*xy)/det,c=(ay*xx-ax*xy)/det;
  const b=(bx*yy-by*xy)/det,d=(by*xx-bx*xy)/det;
  return [a,b,c,d,tx-a*sx-c*sy,ty-b*sx-d*sy];
}

function drawFallback(canvas) {
  const ctx=canvas.getContext('2d');
  const atlas=new Image(),sampleMarks=new Map();
  let lastYaw=-.62,lastPitch=-.11,disposed=false;
  function draw(yaw=lastYaw,pitch=lastPitch) {
    lastYaw=yaw;lastPitch=pitch;
    if(disposed||!ctx||!atlas.complete||!atlas.naturalWidth)return;
    const ratio=Math.min(window.devicePixelRatio||1,2);
    const w=Math.max(1,Math.min(1000,Math.round(canvas.clientWidth*ratio)));
    const h=Math.max(1,Math.min(1000,Math.round(canvas.clientHeight*ratio)));
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    const size=Math.min(w,h),left=(w-size)/2,top=(h-size)/2,tile=atlas.naturalWidth/atlasColumns;
    const{column,row}=fallbackPose(yaw,pitch),x0=Math.floor(column),y0=Math.floor(row);
    const x1=Math.min(x0+1,yawSamples-1),y1=Math.min(y0+1,pitchSamples-1),fx=column-x0,fy=row-y0;
    const samples=[[x0,y0,(1-fx)*(1-fy)],[x1,y0,fx*(1-fy)],[x0,y1,(1-fx)*fy],[x1,y1,fx*fy]];
    const target=enclosureLandmarks(clamp(yaw,-1.26,1.26),clamp(pitch,-.48,.38));
    const paintFrame=index=>ctx.drawImage(atlas,(index%atlasColumns)*tile,Math.floor(index/atlasColumns)*tile,tile,tile,0,0,1,1);
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,w,h);
    ctx.globalCompositeOperation='lighter';
    for(const [x,y,weight] of samples){
      if(weight<.0001)continue;
      const index=y*yawSamples+x;
      if(!sampleMarks.has(index))sampleMarks.set(index,enclosureLandmarks(-1.2+x*.1,-.42+y*.35));
      const[a,b,c,d,e,f]=poseTransform(sampleMarks.get(index),target);
      ctx.setTransform(a*size,b*size,c*size,d*size,left+e*size,top+f*size);
      ctx.globalAlpha=weight;paintFrame(index);
    }
    ctx.globalCompositeOperation='destination-over';ctx.globalAlpha=1;
    ctx.setTransform(size,0,0,size,left,top);paintFrame(mountFrame);
    ctx.restore();
  }
  atlas.onload=()=>draw();atlas.src=atlasSource;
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
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D,decal);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,labelTexture());
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  const powder=powderTexture(gl);
  const environment=gl.createTexture(),photo=new Image();
  gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,environment);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,1,1,0,gl.RGB,gl.UNSIGNED_BYTE,new Uint8Array([49,52,51]));
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  const angles=gl.getUniformLocation(program,'uAngles'), scale=gl.getUniformLocation(program,'uScale'), focusUniform=gl.getUniformLocation(program,'uFocus');
  gl.uniform1i(gl.getUniformLocation(program,'uDecal'),0);
  gl.uniform1i(gl.getUniformLocation(program,'uPowder'),1);
  gl.uniform1i(gl.getUniformLocation(program,'uFacade'),2);
  gl.enable(gl.DEPTH_TEST);gl.clearColor(0,0,0,0);
  const count=model.length/14;
  let disposed=false,pose=[-.62,-.06,0,0];
  const renderer={
    draw(yaw=-.62,pitch=-.06,time=0,focus=0){
      if(disposed||gl.isContextLost())return;
      pose[0]=yaw;pose[1]=pitch;pose[2]=time;pose[3]=focus;
      const ratio=Math.min(window.devicePixelRatio||1,2);
      const width=Math.max(1,Math.min(1300,Math.round(canvas.clientWidth*ratio)));
      const height=Math.max(1,Math.min(1300,Math.round(canvas.clientHeight*ratio)));
      if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
      gl.viewport(0,0,width,height);
      gl.uniform2f(scale,3.78*Math.min(1,height/width),3.78*Math.min(1,width/height));
      gl.uniform2f(angles,yaw,pitch);gl.uniform1f(focusUniform,Math.max(0,Math.min(1,focus)));
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.drawArrays(gl.TRIANGLES,0,count);
    },
    destroy(){
      disposed=true;photo.onload=null;gl.deleteBuffer(buffer);gl.deleteTexture(decal);gl.deleteTexture(powder);gl.deleteTexture(environment);gl.deleteProgram(program);
      shaders.forEach(shader=>gl.deleteShader(shader));
    }
  };
  photo.onload=()=>{
    if(disposed||gl.isContextLost())return;
    gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,environment);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,photo);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    renderer.draw(...pose);
  };
  photo.src=new URL('./assets/reflexo-fachada.webp',import.meta.url).href;
  return renderer;
}

export function createCamera(canvas) {
  const options={alpha:true,antialias:true,premultipliedAlpha:false,depth:true,powerPreference:'low-power'};
  const gl=canvas.getContext('webgl',options);
  if(!gl)return drawFallback(canvas);
  let renderer, lastYaw=-.62, lastPitch=-.06, lastTime=0, lastFocus=0;
  function showPoster() {
    const {column,row}=fallbackPose(lastYaw,lastPitch);
    const index=Math.round(row)*yawSamples+Math.round(column);
    const position=n=>`${(n%atlasColumns)*12.5}% ${Math.floor(n/atlasColumns)*12.5}%`;
    canvas.style.backgroundImage=`url("${atlasSource}"),url("${atlasSource}")`;
    canvas.style.backgroundSize='900% 900%';
    canvas.style.backgroundRepeat='no-repeat';
    canvas.style.backgroundPosition=`${position(index)},${position(mountFrame)}`;
  }
  function restore() {
    try {
      renderer=webGLModel(canvas,gl);
      renderer.draw(lastYaw,lastPitch,lastTime,lastFocus);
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
    draw(yaw=lastYaw,pitch=lastPitch,time=lastTime,focus=lastFocus){
      lastYaw=yaw;lastPitch=pitch;lastTime=time;lastFocus=focus;
      if(renderer)renderer.draw(yaw,pitch,time,focus);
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

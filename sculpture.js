/* Browser-native 3D product diagram of a windshield reveal molding and its tool. */
(() => {
  "use strict";
  const canvas = document.getElementById("sculpture");
  if (!canvas) return;
  const TAU = 2 * Math.PI, PI = Math.PI;
  const add = (a,b) => a.map((n,i) => n+b[i]);
  const sub = (a,b) => a.map((n,i) => n-b[i]);
  const mul = (a,s) => a.map(n => n*s);
  const dot = (a,b) => a.reduce((sum,n,i) => sum+n*b[i],0);
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit = a => mul(a,1/(Math.hypot(...a)||1));
  const mix = (a,b,t) => a+(b-a)*t;
  const blend = (a,b,t) => a.map((n,i)=>mix(n,b[i],t));
  const clamp = t => Math.max(0,Math.min(1,t));
  function ease(lo,hi,t) { t=clamp((t-lo)/(hi-lo)); return t*t*(3-2*t); }
  const zero=[0,0,0], xAxis=[1,0,0], yAxis=[0,1,0], zAxis=[0,0,1];
  function hex(c) { return [1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255); }
  const mat=(color,shine=0) => ({color:hex(color),shine});
  const pearl=mat("#cad2de",.8), bright=mat("#e2e6ec",.75), steel=mat("#a1acbc",.82),
    dark=mat("#343b48",.36), glass=mat("#385367",1.65), ink=mat("#18212c",.30),
    silver=mat("#aebac8",1.0), tire=mat("#272b33",.09), chrome=mat("#e6f0fa",1.12),
    led=mat("#e0f5ff",.67), purple=mat("#783af0",.83), lilac=mat("#b095fa",.88),
    die=mat("#a8b4c5",.68), cavity=mat("#55546e",.62), gloss=mat("#7b9ba8",1.35);
  const batches=new Map();
  function batch(group,material) {
    let map=batches.get(group);
    if(!map) {map=new Map();batches.set(group,map);}
    if(!map.has(material)) map.set(material,{vertices:[],indices:[],material,group});
    return map.get(material);
  }
  function patch(group,material,along,across,fn) {
    const b=batch(group,material), base=b.vertices.length/7, eps=.0002;
    for(let j=0;j<=across;j++) for(let i=0;i<=along;i++) {
      const u=i/along,v=j/across,p=fn(u,v);
      const du=sub(fn(Math.min(1,u+eps),v),fn(Math.max(0,u-eps),v));
      const dv=sub(fn(u,Math.min(1,v+eps)),fn(u,Math.max(0,v-eps)));
      b.vertices.push(...p,...unit(cross(du,dv)),u);
    }
    const stride=along+1;
    for(let j=0;j<across;j++) for(let i=0;i<along;i++) {
      const a=base+i+j*stride;
      b.indices.push(a,a+1,a+stride,a+1,a+stride+1,a+stride);
    }
  }
  function tube(group,material,path,radius,steps=30,sides=8) {
    patch(group,material,steps,sides,(t,k)=>{
      const p=path(t), tang=unit(sub(path(Math.min(1,t+.0002)),path(Math.max(0,t-.0002))));
      const n=unit(cross(tang,Math.abs(tang[0])>.86?yAxis:xAxis)), v=unit(cross(tang,n));
      return add(p,add(mul(n,radius*Math.cos(TAU*k)),mul(v,radius*Math.sin(TAU*k))));
    });
  }
  function rod(group,material,a,b,r) {tube(group,material,t=>blend(a,b,t),r,1,8);}
  function ball(group,material,center,radii) {
    patch(group,material,20,10,(u,v)=>{
      const a=TAU*u,b=PI*(v-.5);
      return add(center,[radii[0]*Math.cos(a)*Math.cos(b),radii[1]*Math.sin(b),radii[2]*Math.sin(a)*Math.cos(b)]);
    });
  }
  const car="vehicle", frontGlass=mat("#385367",1.85), shadow=mat("#b6b5bd",-1);
  function windowPoint(s,t) {
    return [s*(1.025-.182*t+.017*Math.sin(PI*t)),
      .265+.77*t+.036*(1-s*s)-.044*s*s*t,
      1.02-1.11*t+.185*(1-s*s)+.028*Math.sin(PI*t)];
  }
  const trimPath=t=>windowPoint(-1,t);
  // Windshield, ceramic frit perimeter, wiper arms and cowl.
  patch(car,frontGlass,42,24,(u,v)=>windowPoint(2*u-1,v));
  for(const side of [-1,1]) {
    patch(car,ink,32,3,(t,v)=>add(windowPoint(side*(1-.035*v),t),[0,.004,.005]));
    patch(car,bright,28,8,(t,v)=>{
      const p=windowPoint(side,t);
      return add(p,[side*(.019+.061*v),.009-.045*v+.019*Math.sin(v*PI),-.026*v]);
    });
    if(side===1) tube(car,dark,t=>windowPoint(side,t),.017);
  }
  for(const t of [0,1]) patch(car,ink,40,3,(u,v)=>add(windowPoint(2*u-1,t===0?.061*v:1-.035*v),[0,.005,.006]));
  for(const k of [0,1]){
    const blade=t=>add(windowPoint(mix(k===0?-.85:-.03,k===0?-.10:.78,t),.065+.047*Math.sin(.7*PI*t)),[0,.017,.025]);
    tube(car,dark,blade,.012,18);
    rod(car,ink,add(windowPoint(k===0?-.40:.60,.015),[0,.02,.02]),blade(.50),.008);
  }
  const shape=[
    [-2.68,.84,-.03],[-2.48,1.00,.12],[-1.86,1.095,.23],[-.8,1.115,.27],
    [.68,1.12,.265],[1.45,1.085,.222],[2.05,1.045,.173],[2.47,.97,.045],[2.64,.855,-.055]
  ];
  function interpolate(table,z,column) {
    if(z<=table[0][0])return table[0][column];
    let i=0;while(i<table.length-2 && z>table[i+1][0])i++;
    const a=table[i],b=table[i+1];
    return mix(a[column],b[column],clamp((z-a[0])/(b[0]-a[0])));
  }
  const bodyWidth=z=>interpolate(shape,z,1), shoulder=z=>interpolate(shape,z,2);
  const wheelZ=[-1.68,1.60], wheelY=-.465, wheelR=.405;
  function sill(z){
    const d=Math.min(...wheelZ.map(w=>Math.abs(z-w)));
    return d<.46 ? Math.max(-.67,wheelY+Math.sqrt(Math.max(0,.46*.46-d*d))) : -.67;
  }
  // Stamped panels wrap around the wheel openings.
  for(const s of [-1,1]){
    patch(car,pearl,132,10,(u,v)=>{
      const baseZ=mix(-2.68,2.64,u),z=baseZ-.068*v*v*ease(2.2,2.64,baseZ),y=mix(shoulder(baseZ),sill(baseZ),v);
      return [s*(bodyWidth(baseZ)+.048*Math.sin(v*PI)-.05*v**3),y,z];
    });
    for(const wz of wheelZ) tube(car,steel,t=>{
      const a=mix(-.23,PI+.23,t),z=wz+.455*Math.cos(a);
      return [s*(bodyWidth(z)+.017),wheelY+.455*Math.sin(a),z];
    },.016,42);
    for(const dz of [-1.28,-.08,.90]) tube(car,steel,t=>[
      s*(bodyWidth(dz)+.024*Math.sin(t*PI)),mix(.253,-.59,t),dz+.045*Math.sin(t*PI)
    ],.006,10);
    for(const dz of [-.90,.14]) rod(car,dark,[s*1.138,.125,dz],[s*1.136,.13,dz+.135],.014);
    // Side glazing, bright roof rail and black B pillar.
    const sideGlass=(u,v)=>{
      const bottom=[s*1.056,.274,mix(-1.86,.995,u)];
      const top=[s*.865,1.006+.035*Math.sin(PI*u),mix(-1.10,-.10,u)];
      return blend(bottom,top,v);
    };
    patch(car,glass,30,12,sideGlass);
    for(const v of [0,1])tube(car,silver,t=>sideGlass(t,v),.019,24);
    patch(car,ink,4,12,(u,v)=>sideGlass(.432+.041*u,v));
    patch(car,pearl,9,12,(u,v)=>add(sideGlass(.064*u,v),[s*.006,0,0]));
    rod(car,dark,[s*1.02,.34,.73],[s*1.19,.38,.80],.027);
    ball(car,pearl,[s*1.21,.416,.81],[.125,.063,.134]);
  }
  const nose=(s,v)=>2.64+.17*(1-s*s)-.068*v*v;
  patch(car,bright,40,28,(u,v)=>{
    const s=2*u-1,z=mix(1.01+.19*(1-s*s),nose(s,0),v);
    return [s*bodyWidth(z),shoulder(z)+.075*(1-s*s)+.026*(1-v)*(1-s*s),z];
  });
  for(const s of [-1,1]) tube(car,steel,t=>{
    const z=mix(1.19,2.50,t);
    return [s*(bodyWidth(z)*mix(.83,.72,t)),shoulder(z)+.031,z];
  },.006,20);
  patch(car,bright,30,24,(u,v)=>{
    const s=2*u-1;return [s*(.863+.012*Math.sin(PI*v)),1.005+.052*(1-s*s)+.040*Math.sin(PI*v),mix(-1.11,-.09+.185*(1-s*s),v)];
  });
  patch(car,glass,32,12,(u,v)=>{
    const s=2*u-1;return [s*mix(.855,1.036,v),mix(1.006+.052*(1-s*s),.284+.038*(1-s*s),v),mix(-1.11,-1.95-.09*(1-s*s),v)];
  });
  patch(car,pearl,25,12,(u,v)=>{const s=u*2-1,z=mix(-1.94-.09*(1-s*s),-2.68,v);return [s*bodyWidth(z),shoulder(z)+.085*(1-s*s),z];});
  for(const z of [-2.675,2.636])patch(car,pearl,32,12,(u,v)=>{
    const s=u*2-1;
    return [s*(bodyWidth(z)+.048*Math.sin(v*PI)-.05*v**3),mix(shoulder(z)+.075*(1-s*s),-.67,v),z>0?nose(s,v):z-.044*Math.sin(PI*v)*(1-.3*s*s)];
  });
  // Front intake and two horizontal headlamp elements.
  const facePoint=(x,y,pad=0)=>{
    const s=x/.865, top=-.055+.075*(1-s*s), v=clamp((top-y)/(top+.67));
    return [x,y,nose(s,v)+pad];
  };
  const grille=(u,v)=>facePoint((2*u-1)*mix(.47,.66,Math.sqrt(v)),mix(-.565,-.104,v),.022);
  patch(car,ink,28,8,grille);
  for(let i=0;i<7;i++)tube(car,steel,t=>add(grille(t,(i+.50)/7),[0,0,.010]),.006,25);
  for(const t of [0,1])tube(car,chrome,u=>grille(u,t),.009,22);
  for(const t of [0,1])tube(car,steel,v=>grille(t,v),.009,10);
  for(const s of [-1,1])for(let tier=0;tier<2;tier++){
    const lens=t=>facePoint(s*mix(.588,.844,t),-.14+.047*t+tier*.057,.027);
    tube(car,dark,lens,.023,15);
    tube(car,led,t=>add(lens(t),[0,.002,.011]),.012,15);
    tube(car,dark,t=>[s*mix(.85,1.02,t),-.091+.080*t+tier*.055,mix(2.66,2.38,t)],.021,12);
    tube(car,led,t=>[s*mix(.854,1.025,t),-.09+.080*t+tier*.055,mix(2.67,2.38,t)],.010,12);
  }
  patch(car,dark,36,4,(u,v)=>facePoint((2*u-1)*.78,-.621+.040*v,.019));
  // Contact shadow on the studio floor.
  patch("floor",shadow,12,18,(u,v)=>[(u-.5)*4.2,-.877,(v-.5)*7.7]);
  for(const s of [-1,1])for(const wz of wheelZ){
    const center=[s*1.06,wheelY,wz];
    const at=(rad,a,offset)=>add(center,[s*offset,rad*Math.cos(a),rad*Math.sin(a)]);
    patch(car,tire,48,12,(u,v)=>{
      const a=v*TAU;return at(.329+.074*Math.cos(a),u*TAU,.007+.087*Math.sin(a));
    });
    patch(car,dark,40,3,(u,v)=>at(.30*v,TAU*u,.079));
    tube(car,silver,t=>at(.302,t*TAU,.095),.020,40);
    for(let i=0;i<10;i++)patch(car,silver,5,2,(u,v)=>{
      return at(mix(.067,.292,u),TAU*i/10+.19*u+.15*(v-.5),.097+.012*Math.sin(PI*u));
    });
    patch(car,steel,18,2,(u,v)=>at(v*.080,TAU*u,.11));
  }

  const bottom=trimPath(0),top=trimPath(1),origin=blend(bottom,top,.5);
  const U=unit(sub(top,bottom)),V=unit(sub(xAxis,mul(U,dot(U,xAxis)))),W=unit(cross(V,U));
  const length=Math.hypot(...sub(top,bottom));
  const local=(a,b,c)=>add(origin,add(mul(U,a),add(mul(V,b),mul(W,c))));
  function coord(t){const d=sub(trimPath(t),origin);return [dot(d,U),dot(d,V),dot(d,W)];}
  // Thin reveal molding with a wide finishing cap and two return lips.
  const section=[[-.036,-.010],[-.041,.001],[-.033,.019],[-.012,.029],[.020,.025],[.037,.014],[.038,.001],[.020,-.007],[.008,-.008],[.003,-.034],[-.006,-.036],[-.010,-.009]];
  function contour(t,v,h){
    const p=coord(t),taper=.79+.21*Math.sin(t*PI);
    return local(p[0],p[1]+v*taper,p[2]+h);
  }
  for(let i=0;i<section.length;i++){
    const j=(i+1)%section.length;
    patch("part",i===3?lilac:purple,42,2,(u,v)=>contour(u,mix(section[i][0],section[j][0],v),mix(section[i][1],section[j][1],v)));
  }
  for(const end of [0,1])for(let i=0;i<section.length;i++){
    const j=(i+1)%section.length;
    patch("part",purple,1,1,(u,v)=>contour(end,mix(section[i][0],section[j][0],u)*v,mix(section[i][1],section[j][1],u)*v));
  }
  // Both tool inserts share a parting surface and the groove follows the part centerline.
  for(const sign of [-1,1]){
    const group=sign>0?"upper":"lower",half=length*.60,wide=.174,thick=.115;
    const surf=(u,v)=>{
      const a=mix(-half,half,u),t=clamp(.5+a/length), profile=coord(t);
      const b=mix(-wide,wide,v);
      const groove=Math.exp(-Math.pow((b-profile[1])/.045,2))*ease(0,.06,t)*ease(0,.06,1-t);
      return local(a,b,profile[2]+sign*(.008+groove*.022));
    };
    patch(group,die,42,20,surf);
    for(const edge of [0,1]){
      patch(group,steel,36,2,(u,v)=>add(surf(u,edge),mul(W,sign*thick*v)));
      patch(group,die,14,2,(u,v)=>add(surf(edge,u),mul(W,sign*thick*v)));
    }
    patch(group,silver,32,8,(u,v)=>add(surf(u,v),mul(W,sign*thick)));
    patch(group,cavity,40,5,(u,v)=>{const p=coord(u);return local(p[0],p[1]+(v-.5)*.066,p[2]+sign*(.007+.020*Math.sin(PI*v)));});
    for(const a of [-half+.056,half-.056])for(const b of [-wide+.042,wide-.042]){
      const p=coord(clamp(.5+a/length));
      const c=p[2]+sign*(.010+thick);
      patch(group,dark,16,2,(u,v)=>local(a+.017*v*Math.cos(TAU*u),b+.017*v*Math.sin(TAU*u),c+sign*.001));
    }
  }
  for(const a of [-.48,.48])for(const b of [-.116,.116]){
    const p=coord(.5+a/length);
    tube("lower",chrome,t=>local(a,b,p[2]-.012+.11*t),.012,3,12);
  }
  function pose(p,time) {
    const out=ease(.10,.37,p), opening=ease(.32,.51,p), close=ease(.52,.65,p), release=ease(.76,.90,p);
    const separation=opening*(.34*(1-close)+.018*close)+.40*release;
    const extract=.065*ease(.12,.27,p)*(1-ease(.34,.44,p))+.07*release;
    const carStrength=1-ease(.15,.34,p), toolStrength=opening*(1-ease(.9,1,p)*.83);
    const installed=unit([-.56+.035*Math.sin(time*.35),.46+.018*Math.sin(time*.42),.75]);
    const toolCam=unit(add(mul(U,.34),add(mul(V,.86),mul(W,.67))));
    const dir=unit(blend(installed,toolCam,ease(.18,.58,p)));
    const up=unit(blend(yAxis,W,ease(.17,.54,p)));
    const right=unit(cross(up,dir)), vertical=unit(cross(dir,right));
    const center=blend([0,.05,.22],origin,ease(.095,.43,p));
    const poseFor = group => {
      if(group==="floor")return {alpha:.48*carStrength,offset:zero};
      if(group===car)return {alpha:carStrength,offset:mul(W,-.18*out)};
      if(group==="part")return {alpha:1,offset:mul(W,extract+.029*(1-out))};
      const s=group==="upper"?1:-1;
      return {alpha:toolStrength*(s>0?1-.85*ease(.53,.65,p)*(1-ease(.76,.88,p)):1),offset:mul(W,s*separation)};
    };
    return {right,vertical,dir,center,scale:mix(.395,1.00,ease(.12,.46,p))*(1+.16*release),
      poseFor,fill:mix(-.03,1.03,ease(.625,.77,p)),filling:ease(.57,.64,p)*(1-ease(.76,.81,p)),
      scan:mix(-.1,1.1,ease(.855,1,p)),inspection:ease(.83,.89,p)};
  }

  const surfaces=[...batches.values()].flatMap(map=>[...map.values()]);
  const vertex=`
    attribute vec3 point, normal;
    attribute float station;
    uniform vec3 right,up,eye,center,offset;
    uniform vec2 aspect;
    uniform float scale;
    varying vec3 face,pos,world;
    varying float along;
    void main(){
      vec3 p=point+offset-center;
      pos=vec3(dot(p,right),dot(p,up),dot(p,eye));
      float persp=7.5/(7.5-pos.z);
      gl_Position=vec4(pos.xy*aspect*scale*persp,-pos.z*.12,1.);
      face=vec3(dot(normal,right),dot(normal,up),dot(normal,eye));
      along=station;world=point;
    }`;
  const fragment=`
    precision mediump float;
    uniform vec3 tint;
    uniform float alpha,shine,isPart,fill,filling,scan,inspection;
    varying vec3 face,pos,world;
    varying float along;
    void main(){
      if(shine<0.){
        vec2 d=vec2(world.x/1.19,(world.z-.08)/2.68);
        float fade=exp(-1.8*dot(d,d))*(1.-smoothstep(.72,1.30,length(d)*.85));
        gl_FragColor=vec4(.31,.35,.45,fade*alpha*.43);
        return;
      }
      vec3 n=normalize(face);
      vec3 e=normalize(vec3(0.,0.,7.5)-pos);
      if(dot(n,e)<0.)n=-n;
      vec3 r=reflect(-e,n);
      float ndl=dot(n,normalize(vec3(-.55,.80,.52)));
      vec3 base=tint;
      if(isPart>.5){
        base=mix(base,vec3(.23,.24,.32),filling*smoothstep(fill-.015,fill+.02,along));
        base+=vec3(.22,.12,.13)*filling*(1.-smoothstep(.005,.048,abs(along-fill)));
      }
      vec3 c=base*(.59+.35*(ndl*.5+.5)+.095*(n.y*.5+.5));
      float studio=smoothstep(.05,.7,r.y)*smoothstep(-.4,.8,r.x+.40*r.y);
      c=mix(c,vec3(.91,.95,1.),studio*shine*.37);
      float stripeCoord=r.y-.27*r.x;
      float stripe=smoothstep(.04,.12,stripeCoord)*(1.-smoothstep(.26,.42,stripeCoord));
      c=mix(c,vec3(.93,.96,1.),stripe*shine*.33);
      float rim=pow(1.-max(0.,dot(e,n)),3.);
      c=mix(c,vec3(.85,.91,.97),rim*min(shine,1.)*.32);
      if(shine>1.5){
        float horizon=smoothstep(-.26,.05,r.y);
        c=mix(vec3(.068,.105,.145),vec3(.40,.53,.62),horizon*.73+.14);
        c=mix(c,vec3(.75,.87,.92),stripe*.53+rim*.17);
        c+=.028*smoothstep(.4,.85,along);
        if(shine>1.8){
          // Reflections of the photographic softboxes travel over the bowed glass.
          float x=world.x, y=world.y;
          float diagonal=.57*x+.13*sin(3.1*x)-.08*y+.16*r.x;
          float soft=smoothstep(-.53,-.34,diagonal)*(1.-smoothstep(-.25,-.05,diagonal));
          float broad=smoothstep(-.22,.30,diagonal+.18*r.y);
          c=mix(vec3(.13,.20,.27),vec3(.55,.68,.77),.19+.34*broad+.23*(1.-y));
          c=mix(c,vec3(.87,.93,.98),.45*soft+.16*stripe);
          c+=.06*(1.-smoothstep(.015,.05,abs(diagonal+.10)));
          float mirror=pow(abs((x-.01)/.14),5.)+pow(abs((y-.895)/.033),5.);
          c=mix(c,vec3(.15,.20,.25),.38*(1.-smoothstep(.7,1.4,mirror)));
        }
      }
      if(isPart>.5)c=mix(c,vec3(.61,.99,1.),inspection*(1.-smoothstep(.006,.032,abs(along-scan))));
      gl_FragColor=vec4(c,alpha);
    }`;
  let width=1,height=1,dpr=1;
  function webGL(gl){
    const program=gl.createProgram();
    for(const [type,text] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const sh=gl.createShader(type); gl.shaderSource(sh,text);gl.compileShader(sh);
      if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
      gl.attachShader(program,sh);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const attr=Object.fromEntries(["point","normal","station"].map(k=>[k,gl.getAttribLocation(program,k)]));
    const loc=Object.fromEntries(["right","up","eye","center","offset","aspect","scale","tint","alpha","shine","isPart","fill","filling","scan","inspection"].map(k=>[k,gl.getUniformLocation(program,k)]));
    Object.values(attr).forEach(i=>gl.enableVertexAttribArray(i));
    const makeBuffer=(type,array)=>{
      const buf=gl.createBuffer();gl.bindBuffer(type,buf);gl.bufferData(type,array,gl.STATIC_DRAW);return buf;
    };
    const objects=surfaces.map(s=>({...s,vbo:makeBuffer(gl.ARRAY_BUFFER,new Float32Array(s.vertices)),ibo:makeBuffer(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(s.indices))}));
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    const draw=(o,pose)=>{
      const {alpha,offset}=pose.poseFor(o.group);
      gl.uniform3fv(loc.offset,offset);gl.uniform1f(loc.alpha,alpha);
      gl.uniform3fv(loc.tint,o.material.color);gl.uniform1f(loc.shine,o.material.shine);
      gl.uniform1f(loc.isPart,Number(o.group==="part"));
      gl.bindBuffer(gl.ARRAY_BUFFER,o.vbo);
      gl.vertexAttribPointer(attr.point,3,gl.FLOAT,false,28,0);
      gl.vertexAttribPointer(attr.normal,3,gl.FLOAT,false,28,12);
      gl.vertexAttribPointer(attr.station,1,gl.FLOAT,false,28,24);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,o.ibo);gl.drawElements(gl.TRIANGLES,o.indices.length,gl.UNSIGNED_SHORT,0);
    };
    return frame=>{
      gl.viewport(0,0,canvas.width,canvas.height);gl.depthMask(true);
      gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(loc.aspect,Math.min(width,height)/width,Math.min(width,height)/height);
      gl.uniform3fv(loc.right,frame.right);gl.uniform3fv(loc.up,frame.vertical);gl.uniform3fv(loc.eye,frame.dir);
      gl.uniform3fv(loc.center,frame.center);gl.uniform1f(loc.scale,frame.scale);
      for(const k of ["fill","filling","scan","inspection"])gl.uniform1f(loc[k],frame[k]);
      const translucent=[];
      const floor=objects.find(o=>o.group==="floor");
      if(floor&&frame.poseFor("floor").alpha>.01)draw(floor,frame);
      for(const o of objects){
        if(o.group==="floor")continue;
        const {alpha}=frame.poseFor(o.group);
        if(alpha>.995)draw(o,frame);else if(alpha>.01)translucent.push(o);
      }
      // Write depth within each ghosted assembly; this keeps the clearances legible.
      for(const o of translucent)draw(o,frame);
    };
  }
  function software(targetCanvas){
    const ctx=targetCanvas.getContext("2d");
    return frame=>{
      targetCanvas.width=canvas.width;targetCanvas.height=canvas.height;
      ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);
      const triangles=[],baseScale=.5*Math.min(width,height)*frame.scale;
      for(const {vertices,indices,group,material} of surfaces){
        const {alpha,offset}=frame.poseFor(group);if(alpha<.02 || group==="floor")continue;
        const projected=[];
        for(let i=0;i<vertices.length;i+=7){
          const pos=sub(add(vertices.slice(i,i+3),offset),frame.center);
          const z=dot(pos,frame.dir), zoom=7.5/(7.5-z)*baseScale;
          const n=vertices.slice(i+3,i+6);let shade=dot(n,frame.vertical)*.20-dot(n,frame.right)*.10;
          if(dot(n,frame.dir)<0)shade=-shade;
          projected.push([width*.5+zoom*dot(pos,frame.right),height*.5-zoom*dot(pos,frame.vertical),z,.84+shade,vertices[i+6]]);
        }
        for(let i=0;i<indices.length;i+=3){
          const a=projected[indices[i]],b=projected[indices[i+1]],c=projected[indices[i+2]];
          if((a[0]-b[0])*(c[1]-b[1])-(a[1]-b[1])*(c[0]-b[0])===0)continue;
          let rgb=material.color,lum=(a[3]+b[3]+c[3])/3;
          if(group==="part"&&frame.filling>.6&&a[4]>frame.fill)rgb=cavity.color;
          if(group==="part"&&frame.inspection>.4&&Math.abs(a[4]-frame.scan)<.027)rgb=led.color;
          const color=rgb.map(n=>Math.max(0,Math.min(255,Math.round(n*lum*255))));
          triangles.push([a,b,c,a[2]+b[2]+c[2],`rgba(${color.join(",")},${alpha.toFixed(2)})`]);
        }
      }
      triangles.sort((a,b)=>a[3]-b[3]);
      for(const [a,b,c,,color] of triangles){
        ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.lineTo(c[0],c[1]);ctx.closePath();
        ctx.fillStyle=color;ctx.strokeStyle=color;ctx.lineWidth=.45;ctx.fill();ctx.stroke();
      }
    };
  }
  let gl=canvas.getContext("webgl",{alpha:true,antialias:true,premultipliedAlpha:true});
  let paint,fallback;
  function setup(){
    if(gl&&!gl.isContextLost()){
      try{paint=webGL(gl);if(fallback)fallback.hidden=true;return;}catch(error){console.warn("3D view",error);}
    }
    if(gl&&!fallback){
      fallback=document.createElement("canvas");fallback.setAttribute("aria-hidden","true");
      Object.assign(fallback.style,{position:"absolute",inset:"0",width:"100%",height:"100%",pointerEvents:"none"});
      canvas.after(fallback);
    }
    if(fallback)fallback.hidden=false;
    paint=software(fallback||canvas);
  }
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  let running=!reduced.matches,visible=true,time=0,progress=0,target=0,raf=0,last=0,painted=0;
  function queue(){if(!raf&&visible&&!document.hidden)raf=requestAnimationFrame(render);}
  function render(now){
    raf=0;const elapsed=Math.min(.1,(now-(last||now))/1000);last=now;
    if(running)time+=elapsed;
    progress=running?mix(progress,target,1-Math.exp(-elapsed*12)):target;
    if(!running||now-painted>(gl&&!gl.isContextLost()?28:115)){paint(pose(progress,time));painted=now;}
    if(running)queue();
  }
  function resize(){
    const box=canvas.getBoundingClientRect();width=Math.max(1,box.width);height=Math.max(1,box.height);
    dpr=Math.min(1.65,devicePixelRatio||1);canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);painted=0;queue();
  }
  window.addEventListener("scene-progress",e=>{if(Number.isFinite(e.detail))target=clamp(e.detail);queue();});
  window.addEventListener("scene-motion",e=>{running=!!e.detail;queue();});
  reduced.addEventListener("change",e=>{running=!e.matches;queue();});
  canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();setup();queue();});
  canvas.addEventListener("webglcontextrestored",()=>{setup();queue();});
  document.addEventListener("visibilitychange",()=>{last=0;queue();});
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;last=0;queue();}).observe(canvas);
  new ResizeObserver(resize).observe(canvas);setup();resize();
})();

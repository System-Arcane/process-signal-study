/* Injection unit cutaway. The material travels along the machine's X axis.
   Dimensions and part profiles are illustrative, not a machine or RG3 CAD model. */
(() => {
  "use strict";
  const canvas = document.getElementById("sculpture");
  if (!canvas) return;
  const T = window.THREE;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, f) => a + (b - a) * f;
  const smooth = (a, b, v) => { const t = clamp((v-a)/(b-a)); return t*t*(3-2*t); };
  const tau = 2 * Math.PI;
  const fract = x => x - Math.floor(x);
  let renderer;
  try {
    if (T) renderer = new T.WebGLRenderer({ canvas, alpha:true, antialias:true, powerPreference:"low-power" });
  } catch (_) { /* Use the sectional illustration below. */ }

  function buildStudio() {
    const scene = new T.Scene();
    renderer.setClearColor(0xffffff, 0);
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.setPixelRatio(Math.min(1.65, window.devicePixelRatio || 1));
    const camera = new T.OrthographicCamera(-4,4,3,-3,.05,55);
    const vec = (x,y,z) => new T.Vector3(x,y,z);
    const group = (parent = scene) => { const g = new T.Group(); parent.add(g); return g; };

    // An offline HDR studio rig, with strip lights reflected in turned and milled metal.
    const ew=384, eh=192, texels=new Uint16Array(ew*eh*4);
    const half=T.DataUtils.toHalfFloat;
    for (let y=0;y<eh;y++) for(let x=0;x<ew;x++){
      const u=x/ew, v=y/eh;
      let light=.16+.4*v;
      if(v>.53&&v<.86&&u>.095&&u<.215) light+=5.2;
      if(v>.37&&v<.79&&u>.57&&u<.59) light+=5;
      if(v>.69&&v<.82&&u>.27&&u<.51) light+=4;
      if(v>.72&&v<.77&&u>.72&&u<.94) light+=7;
      if(v>.32&&v<.64&&u>.78&&u<.91) light*=.18;
      const k=(y*ew+x)*4;
      texels[k]=half(light); texels[k+1]=half(light*.982); texels[k+2]=half(light*1.015); texels[k+3]=half(1);
    }
    const env = new T.DataTexture(texels,ew,eh,T.RGBAFormat,T.HalfFloatType);
    env.mapping=T.EquirectangularReflectionMapping;env.needsUpdate=true;
    const generator=new T.PMREMGenerator(renderer);
    const studioMap=generator.fromEquirectangular(env);
    scene.environment=studioMap.texture; env.dispose(); generator.dispose();
    scene.add(new T.HemisphereLight(0xf1f5ff,0x5a5150,1.25));
    for(const [x,y,z,color,intensity] of [[-3,8,6,0xfff7e9,2.3],[5,3,-4,0xc6d9ff,2.1]]){
      const light=new T.DirectionalLight(color,intensity); light.position.set(x,y,z);scene.add(light);
    }
    const mat=(color,metalness,roughness,extra={})=>new T.MeshStandardMaterial({
      color,metalness,roughness,side:T.DoubleSide,...extra
    });
    const chrome=mat(0xe4e9ee,.97,.16), brushed=mat(0xaebac4,.91,.26);
    const steel=mat(0x64727e,.91,.26), dark=mat(0x323e48,.76,.30);
    const black=mat(0x18252e,.52,.36), porcelain=mat(0xe2e4dd,.41,.28);
    const copper=mat(0xb97139,.85,.25);
    const amber=mat(0xe9730c,.08,.19,{emissive:0xde3b00,emissiveIntensity:.23});
    const gold=mat(0xffaa2a,.11,.22,{emissive:0xff6904,emissiveIntensity:.25});
    const solid=mat(0x41312a,.48,.24);
    const glass=mat(0x91a8b7,.36,.17,{transparent:true,opacity:.10,depthWrite:false});
    const gasket=mat(0x293941,.4,.48), blue=mat(0x007fa2,.39,.19);
    const ice=mat(0x4ae4ff,.10,.20,{emissive:0x0ab8de,emissiveIntensity:.6});
    function mesh(geo,material,parent=scene,x=0,y=0,z=0){
      const m=new T.Mesh(geo,material);m.position.set(x,y,z);parent.add(m);return m;
    }
    function box(parent,sx,sy,sz,x,y,z,m){
      return mesh(new T.BoxGeometry(sx,sy,sz),m,parent,x,y,z);
    }
    function cylinder(parent,r1,r2,len,x,y,z,m,axis="x",segments=48){
      const o=mesh(new T.CylinderGeometry(r1,r2,len,segments),m,parent,x,y,z);
      if(axis==="x")o.rotation.z=-Math.PI/2;
      if(axis==="z")o.rotation.x=Math.PI/2;
      return o;
    }
    function torus(parent,x,y,z,r,thick,m,axis="x"){
      const o=mesh(new T.TorusGeometry(r,thick,9,72),m,parent,x,y,z);
      if(axis==="x")o.rotation.y=Math.PI/2;
      if(axis==="y")o.rotation.x=Math.PI/2;
      return o;
    }
    function tube(parent,points,r,m,count=44){
      const curve = new T.CatmullRomCurve3(points.map(p=>vec(...p)),false,"centripetal");
      return mesh(new T.TubeGeometry(curve,count,r,8,false),m,parent);
    }
    function profileY(parent,points,m,rotation=0,arc=tau){
      return mesh(new T.LatheGeometry(points.map(([r,y])=>new T.Vector2(r,y)),80,rotation,arc),m,parent);
    }
    // Solid annular sectors expose the screw while retaining the cut faces of the barrel.
    function sleeve(parent,x0,x1,inner,outer,m,start=2.75,arc=3.85){
      const sh=new T.Shape();
      sh.absarc(0,0,outer,start,start+arc,false);
      sh.absarc(0,0,inner,start+arc,start,true);sh.closePath();
      const g=new T.ExtrudeGeometry(sh,{depth:x1-x0,bevelEnabled:false,curveSegments:32});
      g.rotateY(Math.PI/2);g.rotateX(-Math.PI/2);
      // local polar (u,v) now maps to (y,z)=(-u,-v), reverse to expose front.
      g.rotateX(Math.PI);
      return mesh(g,m,parent,x0,0,0);
    }
    const unit=group(), motor=group(unit), hopper=group(unit), barrel=group(unit), screw=group(unit);
    const tool=group(), moldBase=group(tool), frontHalf=group(tool), partGroup=group(tool);
    const axleY=0;
    const hopperX=-1.83;
    hopper.position.x=hopperX;
    // Cut-away stainless feed hopper. The exposed front reveals descending pellets.
    const outer=[[.135,.38],[.16,.56],[.19,.68],[.69,1.23],[.82,1.38],[.82,1.84],[.81,1.91]];
    profileY(hopper,outer,brushed,.83,4.6);
    profileY(hopper,outer,glass,5.43,1.68);
    torus(hopper,0,1.88,0,.818,.032,chrome,"y");
    torus(hopper,0,1.42,0,.817,.020,chrome,"y");
    torus(hopper,0,.58,0,.164,.027,chrome,"y");
    for(const a of [.83,5.43]){
      tube(hopper,outer.map(([r,y])=>[r*Math.sin(a),y,r*Math.cos(a)]),.013,chrome,26);
    }
    cylinder(hopper,.245,.245,.10,0,.46,0,steel,"y");
    cylinder(hopper,.19,.19,.11,0,.53,0,brushed,"y");
    for(let k=0;k<4;k++){
      const a=.75+k*Math.PI/2;
      cylinder(hopper,.032,.033,.046,.205*Math.cos(a),.525,.205*Math.sin(a),dark,"y",6);
    }
    // Rear drive, gear housing, and rails for the reciprocating injection unit.
    cylinder(motor,.37,.37,.75,-3.16,0,0,dark);
    for(let i=0;i<12;i++)cylinder(motor,.404,.404,.022,-3.51+i*.062,0,0,steel);
    cylinder(motor,.33,.39,.13,-3.59,0,0,porcelain);
    cylinder(motor,.45,.45,.17,-2.72,0,0,brushed);
    cylinder(motor,.39,.46,.19,-2.54,0,0,dark);
    for (const x of [-2.72,-.64,1.10]){
      box(unit,.24,.36,.60,x,-.55,0,black);
      box(unit,.47,.085,.81,x,-.76,0,brushed);
    }
    for(const z of [-.35,.35]){
      box(unit,4.58,.17,.12,-.73,-.86,z,steel);
      box(unit,4.62,.035,.17,-.73,-.76,z,chrome);
    }
    cylinder(barrel,.45,.45,.74,-2.15,0,0,brushed);
    for(const x of [-2.46,-2.40,-1.88])torus(barrel,x,0,0,.45,.023,dark);
    // Barrel shells and band heaters, with separate thermocouple terminals and wiring.
    sleeve(barrel,-1.78,1.54,.397,.455,brushed);
    const bands=[-1.56,-.89,-.22,.45,1.12];
    bands.forEach((x,i)=>{
      sleeve(barrel,x-.16,x+.16,.455,.487,i%2===0?copper:steel);
      for(const edge of [x-.16,x+.16])sleeve(barrel,edge-.012,edge+.012,.456,.50,chrome);
      box(barrel,.115,.105,.16,x,-.31,.38,black);
      cylinder(barrel,.033,.033,.105,x,-.29,.475,brushed,"z",6);
      tube(barrel,[[x,-.34,.43],[x+.03,-.57,.48],[x+.20,-.65,.30]],.016,gasket,12);
    });
    sleeve(barrel,1.52,1.68,.34,.48,dark);
    function taperedSleeve(points,material){
      const section=points.concat(points.slice().reverse().map(([r,x])=>[r-.026,x]));
      section.push(points[0]);
      const lathe=profileY(barrel,section,material,1.05,4.18);
      lathe.rotation.z=-Math.PI/2;
    }
    taperedSleeve([[.40,1.64],[.34,1.79],[.31,1.89]],steel);
    taperedSleeve([[.31,1.89],[.292,1.95],[.093,2.38]],chrome);
    taperedSleeve([[.093,2.38],[.080,2.50]],copper);
    const meltPool=profileY(barrel,[[.29,1.23],[.308,1.45],[.22,1.68],[.085,1.90],[.046,2.41],[.041,2.52]],amber);
    meltPool.rotation.z=-Math.PI/2;
    const meltTracer=mesh(new T.SphereGeometry(1,14,8),gold,barrel);
    // Screw flights are continuous ruled helicoids, with actual leading and trailing faces.
    cylinder(screw,.193,.147,3.24,-.20,axleY,0,dark);
    const flight={pos:[],indices:[]}, steps=326, turns=7.25;
    for(let i=0;i<=steps;i++){
      const f=i/steps, theta=f*turns*tau, x=-1.84+3.36*f;
      const root=.16+.07*f;
      for(const [radius,dx] of [[root,-.040],[.383,-.025],[.393,.011],[root,.050]]){
        flight.pos.push(x+dx,radius*Math.cos(theta),radius*Math.sin(theta));
      }
      if(i<steps)for(let j=0;j<4;j++){
        const a=i*4+j,b=i*4+(j+1)%4;flight.indices.push(a,b,b+4,a,b+4,a+4);
      }
    }
    const flightGeo=new T.BufferGeometry();
    flightGeo.setAttribute("position",new T.Float32BufferAttribute(flight.pos,3));
    flightGeo.setIndex(flight.indices);flightGeo.computeVertexNormals();mesh(flightGeo,chrome,screw);
    cylinder(screw,.12,.21,.18,1.55,0,0,steel);
    // A bed of polymer and a recirculating stream entering from above.
    let randState=2881;
    function random(){randState=(Math.imul(randState,1664525)+1013904223)>>>0;return randState/4294967296;}
    const pelletGeo=new T.CapsuleGeometry(.045,.042,3,7);
    const pelletMat=mat(0xff9d35,.06,.30,{vertexColors:false});
    const grains=new T.InstancedMesh(pelletGeo,pelletMat,236);grains.frustumCulled=false;hopper.add(grains);
    const grainSeed=Array.from({length:236},()=>[random(),random(),random(),random()]);
    const dummy=new T.Object3D();
    grainSeed.forEach((s,i)=>grains.setColorAt(i,new T.Color().setHSL(.063+.045*s[0],.75+.23*s[1],.56+.24*s[2])));
    const spiralDrops=new T.InstancedMesh(new T.SphereGeometry(1,10,7),amber,110);
    spiralDrops.frustumCulled=false;screw.add(spiralDrops);
    // An expanding annular film represents the transition from granules to melt.
    const meltGeo=new T.BufferGeometry(),meltPos=[],meltIdx=[];
    const rows=86, cols=11;
    for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){
      const f=i/rows, x=-1.13+2.58*f, channel=clamp((x+1.84)/3.36);
      const a=channel*turns*tau+.55+(1.5+2.50*f)*j/cols;
      const r=lerp(.205,.345,f)+.026*Math.sin(j/cols*Math.PI);
      meltPos.push(x,r*Math.cos(a),r*Math.sin(a));
      if(i<rows&&j<cols){const n=i*(cols+1)+j;meltIdx.push(n,n+1,n+cols+1,n+1,n+cols+2,n+cols+1);}
    }
    meltGeo.setAttribute("position",new T.Float32BufferAttribute(meltPos,3));meltGeo.setIndex(meltIdx);
    meltGeo.computeVertexNormals();mesh(meltGeo,amber,screw);
    // Mold coordinates: local X spans the windshield trim, local Z is opening motion.
    tool.position.set(2.52,0,0);tool.rotation.y=Math.PI/2;
    const outline=(a,b,r)=>{
      const shape=new T.Shape();shape.moveTo(-a+r,-b);shape.lineTo(a-r,-b);shape.quadraticCurveTo(a,-b,a,-b+r);
      shape.lineTo(a,b-r);shape.quadraticCurveTo(a,b,a-r,b);shape.lineTo(-a+r,b);shape.quadraticCurveTo(-a,b,-a,b-r);
      shape.lineTo(-a,-b+r);shape.quadraticCurveTo(-a,-b,-a+r,-b);return shape;
    };
    function plate(parent,w,h,depth,z,m){
      const profile=outline(w/2,h/2,.075);
      for(const x of [-w*.40,w*.40])for(const y of [-h*.34,h*.34]){
        const hole=new T.Path();hole.absarc(x,y,.071,0,tau,true);profile.holes.push(hole);
      }
      return mesh(new T.ExtrudeGeometry(profile,{depth,bevelEnabled:true,bevelThickness:.017,bevelSize:.017,bevelSegments:2,curveSegments:9}),m,parent,0,0,z);
    }
    plate(moldBase,2.48,1.25,.27,.015,brushed);
    plate(moldBase,2.50,1.27,.075,-.08,steel);
    const face=plate(frontHalf,2.43,1.23,.20,0,steel);
    const frontBack=plate(frontHalf,2.48,1.26,.06,.2,brushed);
    // Fixed die insert and its socket-head fasteners remain visible in the cutaway.
    const insert=outline(1.116,.469,.055);
    const insertEdge=insert.getPoints(60).map(pt=>[pt.x,pt.y,.292]);
    tube(moldBase,insertEdge,.0038,dark,90);
    for(const x of [-1.10,1.10])for(const y of [-.225,.225]){
      cylinder(moldBase,.039,.041,.012,x,y,.296,dark,"z",24);
      cylinder(moldBase,.020,.020,.004,x,y,.304,black,"z",6);
    }
    torus(moldBase,0,0,.304,.051,.010,copper,"z");
    for(const x of [-1,.99])for(const y of [-.431,.431]){
      cylinder(moldBase,.047,.059,.43,x,y,.41,chrome,"z",20);
      torus(moldBase,x,y,.291,.068,.012,dark,"z");
    }
    const trimPoints = [[-1.06,-.24,.316],[-.88,-.18,.316],[-.53,-.065,.316],[-.05,.065,.316],[.40,.167,.316],[.78,.227,.316],[1.025,.24,.316]];
    const trimCurve=new T.CatmullRomCurve3(trimPoints.map(p=>vec(...p)),false,"centripetal");
    // Extruded asymmetric reveal molding with two ridges and tapered ends.
    function moldingGeometry(extra=0) {
      const profile=[[-.058,-.014],[-.061,.006],[-.046,.036],[-.020,.047],[.024,.047],[.046,.031],[.055,.007],[.050,-.015],[.010,-.014],[.006,-.035],[-.013,-.035],[-.015,-.014]];
      const g=new T.BufferGeometry(), pos=[], ind=[], n=94, stride=profile.length;
      for(let i=0;i<=n;i++){
        const f=i/n, center=trimCurve.getPoint(f), tangent=trimCurve.getTangent(f), width=.55+.45*Math.sin(Math.PI*f)**.22;
        for(let j=0;j<stride;j++){
          const [across,depth]=profile[j], offset=across*width+Math.sign(across)*extra;
          pos.push(center.x-tangent.y*offset,center.y+tangent.x*offset,center.z+depth+extra*.18);
          if(i<n){const a=i*stride+j,b=i*stride+(j+1)%stride;ind.push(a,b,b+stride,a,b+stride,a+stride);}
        }
      }
      g.setAttribute("position",new T.Float32BufferAttribute(pos,3));g.setIndex(ind);g.computeVertexNormals();return g;
    }
    const recess=mesh(moldingGeometry(.015),gasket,moldBase);recess.position.z=-.012;
    const trimGeometry=moldingGeometry();
    const finished=mesh(trimGeometry,amber.clone(),partGroup);
    const meltFront=mesh(new T.SphereGeometry(1,16,10),gold,partGroup);
    const feedCurve=new T.CatmullRomCurve3([[0,0,.31],[-.12,-.26,.31],[-.54,-.36,.31],[-.99,-.36,.31],[-1.05,-.24,.31]].map(p=>vec(...p)));
    mesh(new T.TubeGeometry(feedCurve,36,.019,8,false),dark,moldBase);
    const runnerGeo=new T.TubeGeometry(feedCurve,36,.013,8,false);const runner=mesh(runnerGeo,gold,moldBase);runner.position.z=.014;
    const circuitPoints=[[-1.25,.36,.305],[-.99,.36,.305],[-.48,.46,.305],[.45,.46,.305],[.80,.38,.305],[.86,.18,.305],[.77,-.29,.305],[.4,-.42,.305],[-.40,-.43,.305],[-.80,-.46,.305],[-1.25,-.46,.305]];
    const circuit=new T.CatmullRomCurve3(circuitPoints.map(p=>vec(...p)),false,"centripetal");
    const cooling=group(moldBase);
    mesh(new T.TubeGeometry(circuit,96,.022,10,false),blue,cooling);
    const water=new T.InstancedMesh(new T.SphereGeometry(.027,10,6),ice,16);cooling.add(water);
    for(const y of [.36,-.46]){
      cylinder(cooling,.066,.066,.14,-1.24,y,.305,brushed,"x",6);
      cylinder(cooling,.043,.046,.10,-1.34,y,.305,blue);
    }
    const clampGroup=group(tool);
    for(const x of [-1.14,1.14])for(const y of [-.58,.58])cylinder(clampGroup,.045,.045,1.30,x,y,.56,chrome,"z",20);
    plate(clampGroup,2.55,1.33,.13,1.21,dark);
    for(const x of [-1.1,1.10])for(const y of [-.53,.53])cylinder(clampGroup,.075,.075,.12,x,y,1.35,brushed,"z",6);

    // A small, soft contact pool visually anchors the floating sectional assembly.
    const shadowCanvas=document.createElement("canvas");shadowCanvas.width=shadowCanvas.height=128;
    const sh=shadowCanvas.getContext("2d"), gr=sh.createRadialGradient(64,64,0,64,64,63);
    gr.addColorStop(0,"rgba(25,30,39,.22)");gr.addColorStop(.48,"rgba(25,30,39,.13)");gr.addColorStop(1,"rgba(25,30,39,0)");sh.fillStyle=gr;sh.fillRect(0,0,128,128);
    const shadow=mesh(new T.PlaneGeometry(8.9,3.8),new T.MeshBasicMaterial({map:new T.CanvasTexture(shadowCanvas),transparent:true,depthWrite:false}),scene,0,-.99,0);
    shadow.rotation.x=-Math.PI/2;

    // Lens tracks follow the polymer instead of orbiting around an unrelated object.
    const cameras=[
      [0,[-.03,.54,0],[-3.2,2.4,7.2],8.40,4.30],
      [.16,[-1.70,.86,0],[-2.0,1.60,7.65],4.55,3.62],
      [.34,[-.61,.13,0],[-.95,1.50,7.80],4.70,2.95],
      [.50,[.52,.04,0],[1.35,1.70,7.50],4.25,2.75],
      [.66,[2.16,.02,0],[4.55,1.91,6.45],4.12,2.55],
      [.83,[2.76,.02,0],[7.70,1.50,2.45],3.61,2.38],
      [1,[3.17,.035,0],[7.35,2.50,3.70],3.96,2.74]
    ];
    const goal=new T.Vector3(), view=new T.Vector3();
    let width=1,height=1;
    const startOnCover=!location.hash||location.hash==="#intro";
    function setCamera(p,t){
      let i=0;while(i<cameras.length-2&&p>cameras[i+1][0])i++;
      const a=cameras[i],b=cameras[i+1],f=smooth(a[0],b[0],p);
      goal.set(...a[1]).lerp(vec(...b[1]),f);
      const intro=startOnCover&&running?(1-smooth(.05,2.30,t))*(1-smooth(0,.09,p)):0;
      goal.x-=.93*intro;goal.y+=.19*intro;
      view.set(...a[2]).lerp(vec(...b[2]),f);
      view.x+=.16*Math.sin(t*.20);view.y+=.09*Math.sin(t*.24);
      camera.position.copy(goal).add(view);camera.lookAt(goal);
      const aspect=width/height;
      const size=Math.max(lerp(a[3],b[3],f)/aspect, lerp(a[4],b[4],f))*(1-.15*intro);
      camera.left=-size*aspect/2;camera.right=size*aspect/2;
      camera.top=size/2;camera.bottom=-size/2;camera.updateProjectionMatrix();
    }
    const liquidWarm=new T.Color(0xed790c), coolGray=new T.Color(0x343e44);
    let screwAngle=0,lastTick=0;
    return {
      resize(w,h){width=w;height=h;renderer.setSize(w,h,false);},
      draw(p,t){
        // A running feed and screw remain visible even when the presenter pauses scrolling.
        const injection=smooth(.49,.68,p)*(1-smooth(.87,1,p));
        const tick=clamp(t-lastTick,0,.15);lastTick=t;
        screwAngle-=tick*lerp(1.52,.12,injection);screw.rotation.x=screwAngle;
        const stroke=fract(t*.23+.22);
        screw.position.x=injection*(-.12+.31*smooth(.05,.58,stroke)*(1-smooth(.71,.98,stroke)));
        for(let i=0;i<grainSeed.length;i++){
          const [a,b,c,d]=grainSeed[i];
          if(i<78){
            const q=fract(t*(.60+c*.11)+a),spread=.18+.12*b;
            dummy.position.set(-.33*(1-q)+spread*Math.cos(b*tau),2.81-1.68*q*q,.15*Math.sin(d*tau)+.025*Math.sin(t*1.5+a));
            dummy.rotation.set(t*(.7+b)+b*9,t*a+d,c*6);
          }else{
            const q=fract(a-t*.105),rad=(.12+.52*Math.pow(q,.80))*Math.sqrt(b);
            dummy.position.set(rad*Math.cos(c*tau+t*.18),.61+.77*q,rad*Math.sin(c*tau+t*.18));
            dummy.rotation.set(b*7,c*3+q,d*tau);
          }
          dummy.scale.setScalar(.65+.42*d);dummy.updateMatrix();grains.setMatrixAt(i,dummy.matrix);
        }
        grains.instanceMatrix.needsUpdate=true;
        for(let i=0;i<110;i++){
          const f=fract(i/110+t*.10), theta=f*turns*tau+2.75+.25*Math.sin(i*12.3), r=.29+.025*Math.sin(i*7.8);
          dummy.position.set(-1.76+3.2*f,r*Math.cos(theta),r*Math.sin(theta));
          dummy.rotation.set(i,.35,0);const size=.022+.014*(1-f);
          const granule=size*(1-smooth(.47,.90,f));
          dummy.scale.set(granule*(1+2*f),granule,granule);dummy.updateMatrix();spiralDrops.setMatrixAt(i,dummy.matrix);
        }
        spiralDrops.instanceMatrix.needsUpdate=true;
        const cycle=fract(t*.20+.52);
        const afterFill=smooth(.85,.94,p);
        const runnerFill=lerp(smooth(.58,.69,p)*smooth(0,.17,cycle),1,afterFill);
        const cavityFill=lerp(smooth(.64,.74,p)*smooth(.12,.76,cycle),1,afterFill);
        const flow=fract(t*.63+.25);
        const flowRadius=lerp(.23,.038,smooth(0,.83,flow));
        meltTracer.position.set(1.50+.99*flow,flowRadius*.44,flowRadius*.93);
        meltTracer.scale.set(.072,flowRadius*.095,flowRadius*.090);
        runnerGeo.setDrawRange(0,Math.floor(runnerGeo.index.count*runnerFill/3)*3);
        trimGeometry.setDrawRange(0,Math.floor(trimGeometry.index.count*cavityFill/3)*3);
        meltFront.visible=cavityFill>.004&&cavityFill<.996;
        if(meltFront.visible){
          meltFront.position.copy(trimCurve.getPoint(cavityFill));
          meltFront.position.z+=.026;
          meltFront.scale.set(.019,.047,.026);
        }
        runner.visible=p>.55;
        finished.material.color.copy(liquidWarm).lerp(coolGray,smooth(.84,.99,p));
        finished.material.emissiveIntensity=.28*(1-afterFill);
        finished.material.metalness=lerp(.10,.31,afterFill);
        const opening=smooth(.87,.99,p)*(.72+.07*Math.sin(t*.8));
        frontHalf.position.z=.32+opening;
        frontHalf.visible=p<.65||p>.87;
        // As the cutaway camera approaches, only the near half becomes transparent.
        const frontOpacity=1-smooth(.45,.65,p)*.87;
        [face,frontBack].forEach((o,index)=>{
          if(!o.userData.own){o.material=o.material.clone();o.userData.own=true;}
          o.material.transparent=frontOpacity<.99;o.material.opacity=frontOpacity*(index===0?1:.7);o.material.depthWrite=frontOpacity>.98;
        });
        clampGroup.visible=p<.48;
        partGroup.position.z=opening*.54;
        cooling.visible=p>.80;
        cooling.scale.setScalar(1);
        for(let i=0;i<16;i++){
          dummy.position.copy(circuit.getPoint(fract(i/16+t*.25)));dummy.scale.setScalar(1);dummy.updateMatrix();water.setMatrixAt(i,dummy.matrix);
        }
        water.instanceMatrix.needsUpdate=true;
        setCamera(p,t);renderer.render(scene,camera);
      }
    };
  }

  function buildIllustration() {
    // Maintain the material path on devices that cannot create a WebGL context.
    const surface=document.createElement("canvas");
    Object.assign(surface.style,{position:"absolute",inset:"0",width:"100%",height:"100%",pointerEvents:"none"});
    surface.setAttribute("aria-hidden","true");canvas.after(surface);
    const ctx=surface.getContext("2d");
    let width=1,height=1;
    const poly=(points,fill,stroke)=>{
      ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
      if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}
      if(stroke){ctx.strokeStyle=stroke;ctx.stroke();}
    };
    return {
      resize(w,h){width=w;height=h;const r=Math.min(1.6,devicePixelRatio||1);surface.width=w*r;surface.height=h*r;},
      draw(p,t){
        const px=surface.width/width;
        ctx.setTransform(px,0,0,px,0,0);ctx.clearRect(0,0,width,height);
        const scale=Math.min(width/700,height/360);ctx.translate(width/2,height/2);ctx.scale(scale,scale);
        const zoom=1+Math.sin(p*Math.PI)*.38;ctx.scale(zoom,zoom);
        ctx.translate(-300*smooth(.25,.95,p)+130*smooth(.64,1,p),0);
        ctx.lineJoin="round";ctx.lineCap="round";ctx.lineWidth=2;
        const metal=ctx.createLinearGradient(0,-90,0,90);
        metal.addColorStop(0,"#f4f7fa");metal.addColorStop(.32,"#8b9ca8");metal.addColorStop(.53,"#edf1f2");metal.addColorStop(1,"#51606f");
        poly([[-193,-7],[-235,-102],[-113,-102],[-159,-7]],metal,"#5c6771");
        ctx.fillStyle="#465461";ctx.fillRect(-267,-1,345,53);
        ctx.fillStyle="#deb27e";ctx.fillRect(-180,3,258,38);
        ctx.strokeStyle="#e5ebf1";ctx.lineWidth=7;
        ctx.beginPath();
        for(let i=0;i<=260;i++){const y=22+14*Math.sin(i*.12-t*1.5);i?ctx.lineTo(i-180,y):ctx.moveTo(-180,y);}ctx.stroke();
        for(let i=0;i<40;i++){
          const f=fract(i*.618+t*.51);
          ctx.fillStyle=i%3?"#f69331":"#ffd38a";ctx.beginPath();ctx.ellipse(-186+Math.sin(i*1.99)*25*(1-f),-172+157*f*f,3.7,2.8,i,0,tau);ctx.fill();
        }
        poly([[76,0],[122,13],[122,28],[76,50]],metal,"#566571");
        ctx.fillStyle="#71828f";ctx.fillRect(125,-35,133,105);
        ctx.fillStyle="#b2bec4";ctx.fillRect(132,-42,133,97);
        const fill=clamp((p-.58)*3.6+.16*fract(t*.20));
        ctx.strokeStyle="#303d47";ctx.lineWidth=8;ctx.beginPath();ctx.moveTo(141,32);ctx.quadraticCurveTo(200,-6,252,-16);ctx.stroke();
        if(fill){ctx.strokeStyle=p>.9?"#594239":"#ff941e";ctx.beginPath();ctx.moveTo(141,32);for(let i=1;i<=40*fill;i++){const f=i/40;ctx.lineTo(141+111*f,32-73*f+25*f*f);}ctx.stroke();}
        if(p>.80){ctx.strokeStyle="#167f9e";ctx.lineWidth=4;ctx.setLineDash([5,8]);ctx.lineDashOffset=-t*19;ctx.strokeRect(140,-32,115,76);ctx.setLineDash([]);}
      }
    };
  }
  let presentation;
  try{presentation=renderer?buildStudio():buildIllustration();}
  catch(error){console.warn("공정 단면 렌더링",error);presentation=buildIllustration();}
  if (document.documentElement.dataset.format === "ppt") {
    window.addEventListener("ppt-render-scene", event => {
      const {output, progress} = event.detail;
      presentation.resize(output.width, output.height);
      presentation.draw(progress, 1.5);
      const source = canvas.parentElement.querySelector("canvas:last-of-type");
      output.getContext("2d").drawImage(source, 0, 0, output.width, output.height);
    });
  }
  let target=0, position=0, seconds=0, clock=0, frame=0, lastPaint=-100, visible=true;
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  let running=!reduced.matches;
  function request(){if(!frame&&visible&&!document.hidden)frame=requestAnimationFrame(draw);}
  function draw(now){
    frame=0;const delta=Math.min(.08,Math.max(0,(now-(clock||now))/1000));clock=now;
    if(running){seconds+=delta;position=lerp(position,target,1-Math.exp(-delta*9));}
    else position=target;
    if(!running||now-lastPaint>=26){presentation.draw(position,seconds);lastPaint=now;}
    if(running)request();
  }
  function resize(){
    const r=canvas.getBoundingClientRect();presentation.resize(Math.max(1,r.width),Math.max(1,r.height));request();
  }
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;clock=0;request();}).observe(canvas);
  window.addEventListener("scene-progress",e=>{if(Number.isFinite(e.detail)){target=clamp(e.detail);request();}});
  window.addEventListener("scene-motion",e=>{running=!!e.detail;clock=0;request();});
  reduced.addEventListener("change",e=>{running=!e.matches;clock=0;request();});
  document.addEventListener("visibilitychange",()=>{clock=0;request();});
  resize();
})();

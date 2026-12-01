/* A continuous, closed bundle of elliptical optical filaments. All geometry is local. */
(() => {
  "use strict";

  function mount() {
    const canvas = document.getElementById("sculpture");
    if (!canvas) return;

    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    let running = !reducedMotion.matches;
    let progress = 0;
    let target = 0;
    let phase = 0;
    let visible = true;
    let lastFrame = 0;
    let frame = 0;
    let width = 1;
    let height = 1;
    let paint;

    const strandCount = 17;
    const circle = Math.PI * 2;
    function easeBetween(start,end) {
      const u=Math.max(0,Math.min(1,(progress-start)/(end-start)));
      return u*u*(3-2*u);
    }
    function stages() {
      return [easeBetween(.035,.27),easeBetween(.28,.54),
              easeBetween(.54,.78),easeBetween(.79,1)];
    }

    const vertex = `
      precision highp float;
      attribute vec3 param;
      uniform vec2 viewport;
      uniform float phase;
      uniform float progress;
      uniform vec4 stage;
      varying vec3 normal;
      varying vec3 location;
      varying vec3 surface;
      varying float fiber;
      varying float along;

      mat3 rotateX(float a) {
        float c=cos(a), s=sin(a);
        return mat3(1.,0.,0., 0.,c,s, 0.,-s,c);
      }
      mat3 rotateY(float a) {
        float c=cos(a), s=sin(a);
        return mat3(c,0.,-s, 0.,1.,0., s,0.,c);
      }
      mat3 rotateZ(float a) {
        float c=cos(a), s=sin(a);
        return mat3(c,s,0., -s,c,0., 0.,0.,1.);
      }

      vec3 spine(float t, float family) {
        float p = progress;
        float tube = .55 + .09 * sin(t + p * 2.);
        float orbital = 1.04 + tube * cos(3. * t + p * 1.18);
        vec3 curve = vec3(orbital * cos(2.*t), orbital * sin(2.*t),
                          (.63 + .07*p) * sin(3.*t + p * 1.18) + .09*cos(t));
        if (stage.y > 0.) {
          vec3 orbit = rotateZ(family*.70)*rotateY(family*.96)
                       *vec3(1.39*cos(t),sin(t),.24*sin(2.*t+.4));
          curve=mix(curve,orbit,stage.y);
        }
        if (stage.z > 0.) {
          vec3 echo=vec3(1.40*cos(t),.51*sin(2.*t+.21*family)+.39*family,
                         .53*sin(t)+.16*family*cos(t));
          curve=mix(curve,echo,stage.z);
        }
        if (stage.w > 0.) {
          vec3 bundle=vec3(1.22*cos(t),1.11*sin(t),.43*sin(2.*t-.3));
          curve=mix(curve,bundle,stage.w);
        }
        return curve;
      }

      void main() {
        float t = param.x;
        float a = param.y;
        float index = param.z;
        float side = (index - 8.) / 8.;
        float family = floor(index/6.)-1.;
        vec3 center = spine(t,family);
        vec3 tangent = normalize(spine(t+.002,family)-spine(t-.002,family));
        vec3 across = normalize(cross(tangent, vec3(0.,0.,1.)));
        vec3 up = cross(tangent,across);
        float twist = 1.38*sin(t*2. + .25 + progress*.8) + t + .23 * sin(phase*.35);
        vec3 l = across*cos(twist) + up*sin(twist);
        vec3 h = -across*sin(twist) + up*cos(twist);

        // A crowned ribbon cross-section exposes its parallel strands as the surface turns.
        float breadth = .285 + .06 * sin(t*3.+.65);
        float gap = breadth / 8.;
        float open = stage.x*(1.-stage.y);
        float cluster = stage.y*(1.-stage.w);
        float spacing = mix(side*breadth, (mod(index,6.)-2.5)*.054,cluster);
        vec3 filament = center + l*(spacing + side*.30*open) + h*(.055*(1.-side*side));
        filament += h*(.09*side*open*sin(3.*t + side)) - center*.085*open;
        filament += h * (.005*sin(11.*t+index*.16));
        vec3 offset = l*cos(a)*gap*.51 + h*sin(a)*(.032+.016*(1.-side*side));
        vec3 n = normalize(l*cos(a)/(gap*.51) + h*sin(a)/(.032+.016*(1.-side*side)));
        mat3 model = rotateZ(-.49 + .10*sin(phase*.23) + .55*progress)
                     *rotateX(.54 + .10*sin(phase*.31) - .28*progress)
                     *rotateY(-.32 + .20*sin(phase*.27) + .58*progress);
        vec3 world = model*(filament + offset);
        world *= 1.-.10*open;
        vec2 aspect = min(viewport.x,viewport.y)/viewport;
        float perspective = 5.9/(5.9-world.z);
        gl_Position = vec4(world.xy * aspect * .518 * perspective, -world.z*.21, 1.);
        normal = model*n;
        surface = model*normalize(h + l*side*.38);
        location = world;
        fiber = side;
        along = t;
      }`;
    const fragment = `
      precision mediump float;
      varying vec3 normal;
      varying vec3 location;
      varying vec3 surface;
      varying float fiber;
      varying float along;

      void main() {
        vec3 n = normalize(normal);
        vec3 eye = normalize(vec3(0.,0.,5.9)-location);
        vec3 r = reflect(-eye,n);
        float fresnel = pow(1.-clamp(dot(n,eye),0.,1.),2.6);
        float bend = .5+.5*sin(along*2. + fiber*1.2);
        float glaze = .5+.5*cos(along-.6+fiber*1.8);
        vec3 pigment = mix(vec3(.24,.16,.80),vec3(.62,.39,.98),bend);
        pigment = mix(pigment,vec3(.47,.73,.99), smoothstep(.79,1.,glaze)*.82);
        float diffuse = .5+.5*dot(n,normalize(vec3(-.4,.76,1.)));
        float transmission = .12 + .28 * diffuse + .16 * (.5+.5*r.y);
        vec3 col = mix(pigment*.80,vec3(.95,.91,1.),transmission);
        vec3 face = normalize(surface);
        face *= dot(face,eye)<0. ? -1. : 1.;
        float facing = dot(face,normalize(vec3(-.65,.72,.07)));
        col = mix(col,vec3(.117,.074,.57),smoothstep(.02,.84,-facing)*.64);
        col = mix(col,vec3(.83,.96,1.),smoothstep(.13,.90,facing)*.55);

        // Analytic softboxes, a dark studio flag, and a thin second-surface highlight.
        vec3 key = normalize(vec3(-.53,.65,.66));
        float broad = smoothstep(.30,.93,dot(r,key));
        float stripe = 1.-smoothstep(.038,.16,abs(dot(r,normalize(vec3(.72,.58,.38)))-.35));
        float rim = smoothstep(.74,.99,dot(r,normalize(vec3(.75,-.08,.69))));
        float flag = exp(-pow((r.y + .38 + .28*r.x) * 5.8,2.));
        col = mix(col,vec3(.12,.10,.46),flag * (.39+.15*bend));
        col = mix(col,vec3(.99,.985,1.),broad*.75);
        col = mix(col,vec3(.94,.98,1.),stripe*.58 + rim*.16);
        col = mix(col,vec3(.34,.19,.82),fresnel*.36);
        float edge = smoothstep(.065,.30,abs(dot(n,eye)));
        col = mix(col * .82,col,edge);
        gl_FragColor=vec4(col,1.);
      }`;

    function compile(gl, type, source) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      return shader;
    }

    function buildMesh(gl) {
      const rings = 172, sides = 10;
      const points = [], triangles = [];
      for (let fiber = 0; fiber < strandCount; fiber++) {
        const base = points.length / 3;
        for (let i = 0; i < rings; i++) {
          for (let j = 0; j < sides; j++) {
            points.push(i / rings * circle, j / sides * circle, fiber);
            const current = base + i*sides + j;
            const beside = base + i*sides + (j+1)%sides;
            const ahead = base + ((i+1)%rings)*sides + j;
            const diagonal = base + ((i+1)%rings)*sides + (j+1)%sides;
            triangles.push(current,beside,ahead,beside,diagonal,ahead);
          }
        }
      }
      const vertices = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER,vertices);
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(points),gl.STATIC_DRAW);
      const indices = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indices);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(triangles),gl.STATIC_DRAW);
      return triangles.length;
    }

    function startGL(gl) {
      const program = gl.createProgram();
      gl.attachShader(program,compile(gl,gl.VERTEX_SHADER,vertex));
      gl.attachShader(program,compile(gl,gl.FRAGMENT_SHADER,fragment));
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      const count = buildMesh(gl);
      const param = gl.getAttribLocation(program,"param");
      gl.enableVertexAttribArray(param);
      gl.vertexAttribPointer(param,3,gl.FLOAT,false,0,0);
      const view = gl.getUniformLocation(program,"viewport");
      const time = gl.getUniformLocation(program,"phase");
      const scroll = gl.getUniformLocation(program,"progress");
      const stage = gl.getUniformLocation(program,"stage");
      gl.enable(gl.DEPTH_TEST);
      gl.clearColor(0,0,0,0);
      return () => {
        gl.viewport(0,0,canvas.width,canvas.height);
        gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        gl.uniform2f(view,canvas.width,canvas.height);
        gl.uniform1f(time,phase);
        gl.uniform1f(scroll,progress);
        gl.uniform4fv(stage,stages());
        gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_SHORT,0);
      };
    }

    function startFallback(targetCanvas) {
      const ctx = targetCanvas.getContext("2d");
      if (!ctx) return () => {};
      return () => {
        targetCanvas.width = canvas.width;
        targetCanvas.height = canvas.height;
        const scale = Math.min(width,height)*.25*(1-.10*easeBetween(.035,.27)*(1-easeBetween(.28,.54)));
        const angle = progress*.58-.28+.16*Math.sin(phase*.28);
        const [open,orbit,wave,close]=stages();
        const mix=(a,b,f)=>a+(b-a)*f;
        const project = (t, strand) => {
          const r = 1.04+.56*Math.cos(3*t+progress);
          const family=Math.floor((strand+8)/6)-1;
          const spread=mix(strand*.034,((strand+8)%6-2.5)*.054,orbit*(1-close));
          const u=Math.cos(t),v=Math.sin(t);
          let xx=r*Math.cos(2*t), yy=r*Math.sin(2*t), zz=.66*Math.sin(3*t+progress);
          const ox=1.39*u*Math.cos(family*.96)+.24*Math.sin(2*t+.4)*Math.sin(family*.96);
          xx=mix(xx,ox*Math.cos(family*.70)-v*Math.sin(family*.70),orbit);
          yy=mix(yy,ox*Math.sin(family*.70)+v*Math.cos(family*.70),orbit);
          zz=mix(zz,.24*Math.sin(2*t+.4)*Math.cos(family*.96)-1.39*u*Math.sin(family*.96),orbit);
          xx=mix(mix(xx,1.40*u,wave),1.22*u,close);
          yy=mix(mix(yy,.51*Math.sin(2*t+.21*family)+.39*family,wave),1.11*v,close);
          zz=mix(mix(zz,.53*v+.16*family*u,wave),.43*Math.sin(2*t-.3),close);
          const offset=spread+strand*.034*open*(1-orbit);
          xx+=offset*Math.cos(t)*Math.cos(t);
          yy+=offset*Math.sin(t)*Math.cos(t);
          zz+=offset*Math.sin(t);
          const x = xx*Math.cos(angle)+zz*Math.sin(angle);
          const z = zz*Math.cos(angle)-xx*Math.sin(angle);
          const y = yy*.9-z*.435;
          const depth = yy*.435+z*.9;
          const perspective=5.9/(5.9-depth);
          return {x:width/2+(x*.88+y*.47)*scale*perspective,y:height/2-(y*.88-x*.47)*scale*perspective,z:depth};
        };
        const segments=[];
        for(let strand=-7;strand<=7;strand++){
          let a=project(0,strand);
          for(let i=1;i<=104;i++){
            const t=i/104*circle, b=project(t,strand);
            segments.push({a,b,z:(a.z+b.z)/2,strand,t}); a=b;
          }
        }
        ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
        ctx.clearRect(0,0,width,height);
        ctx.lineCap="round";
        segments.sort((a,b)=>a.z-b.z);
        for(const {a,b,strand,t} of segments){
          const light=56+15*Math.cos(t*3)+12*Math.sin(strand*.43+t);
          ctx.strokeStyle=`hsl(${253+9*Math.sin(t)},75%,${light}%)`;
          ctx.lineWidth=Math.max(1,scale*.036);
          ctx.beginPath(); ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y); ctx.stroke();
        }
      };
    }

    const gl = canvas.getContext("webgl",{alpha:true,antialias:true,premultipliedAlpha:true});
    let fallback;
    function switchRenderer() {
      if (gl && !gl.isContextLost()) {
        try {
          paint=startGL(gl);
          if (fallback) fallback.hidden=true;
          return;
        } catch (e) { console.warn("3D renderer fallback",e.message); }
      }
      if (gl) {
        if (!fallback) {
          fallback=document.createElement("canvas");
          fallback.setAttribute("aria-hidden","true");
          Object.assign(fallback.style,{position:"absolute",inset:"0",width:"100%",height:"100%",pointerEvents:"none"});
          canvas.insertAdjacentElement("afterend",fallback);
        }
        fallback.hidden=false;
      }
      paint=startFallback(fallback||canvas);
    }

    function queue() {
      if (!frame && visible && !document.hidden) frame=requestAnimationFrame(render);
    }
    function render(now) {
      frame=0;
      const elapsed=Math.min((now-(lastFrame||now))/1000,.08);
      lastFrame=now;
      if (running) phase+=elapsed*.8;
      progress=running ? progress+(target-progress)*(1-Math.exp(-elapsed*8.5)) : target;
      paint();
      if (running) queue();
    }
    function resize() {
      const box=canvas.getBoundingClientRect();
      width=Math.max(1,box.width);
      height=Math.max(1,box.height);
      const pixelRatio=Math.min(1.75,window.devicePixelRatio||1);
      canvas.width=Math.round(width*pixelRatio);
      canvas.height=Math.round(height*pixelRatio);
      queue();
    }
    switchRenderer();
    window.addEventListener("scene-progress",event=>{
      const value=Number(event.detail);
      if (Number.isFinite(value)) target=Math.max(0,Math.min(1,value));
      queue();
    });
    window.addEventListener("scene-motion",event=>{running=Boolean(event.detail);queue();});
    reducedMotion.addEventListener("change",event=>{running=!event.matches;queue();});
    document.addEventListener("visibilitychange",()=>{lastFrame=0;queue();});
    canvas.addEventListener("webglcontextlost",event=>{event.preventDefault();switchRenderer();queue();});
    canvas.addEventListener("webglcontextrestored",()=>{switchRenderer();queue();});
    new ResizeObserver(resize).observe(canvas);
    new IntersectionObserver(entries=>{
      visible=entries[0].isIntersecting; lastFrame=0; queue();
    }).observe(canvas);
    resize();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded",mount,{once:true});
  else mount();
})();

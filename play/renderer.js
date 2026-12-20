/* FrameAhead – standalone WebGL 1 renderer. World-space units are metres.
 * +Z points down the course, with the camera at Z = 0. */
(function () {
  'use strict';
  const skyVS = `
    attribute vec2 p;
    varying vec2 uv;
    void main(){uv=p*.5+.5; gl_Position=vec4(p,1.,1.);}
  `;
  const skyFS = `
    precision highp float;
    varying vec2 uv;
    uniform vec3 topColor, midColor, mist, lightColor;
    uniform float aspect, phase, district;
    float hash(vec2 p){
      vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33);
      return fract((p3.x+p3.y)*p3.z);
    }
    float noise(vec2 p){
      vec2 i=floor(p), u=fract(p);u=u*u*(3.-2.*u);
      return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),
                 mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
    }
    void main(){
      vec2 p=(uv-vec2(.5,.57))*vec2(aspect,1.);
      float y=max(p.y,0.);
      vec3 color=mix(mist,midColor,smoothstep(.0,.23,y));
      color=mix(color,topColor,smoothstep(.09,.49,y));
      vec2 star=p*120.;
      color+=.82*step(.967,hash(floor(star)))*(1.-smoothstep(0.,.18,length(fract(star)-.5)))*smoothstep(.12,.30,y);
      float desert=1.-step(.1,abs(district-1.));
      vec2 q=p-vec2(min(.112,.18*aspect),.197-.035*desert);
      float r=length(q), radius=.087+.018*desert;
      color+=lightColor*(.34*exp(-r*6.)+.44*exp(-abs(r-radius)*44.));
      vec2 ring=vec2(.946*q.x+.325*q.y, -.325*q.x+.946*q.y);
      float shell=length(ring*vec2(1.,6.5));
      float band=(1.-smoothstep(.183,.185,shell))*smoothstep(.119,.122,shell);
      float ringLight=(.2*band+.48*exp(-400.*abs(shell-.152))+.55*exp(-400.*abs(shell-.2)))*(1.-desert);
      color+=lightColor*ringLight*step(0.,ring.y);
      vec3 disc=mix(lightColor,vec3(1.),.32+.30*q.y/radius);
      disc+=.18*pow(clamp(r/radius,0.,1.),8.);
      color=mix(color,disc,1.-smoothstep(radius-.0014,radius+.0014,r));
      color+=lightColor*ringLight*step(ring.y,0.);
      vec2 cl=vec2(p.x+phase*.0012,p.y);
      float clouds=noise(cl*vec2(7.,72.))*.68+noise(cl*vec2(19.,140.))*.32;
      color=mix(color,lightColor,.32*smoothstep(.59,.86,clouds)*(1.-smoothstep(.08,.39,y)));
      // Broken ridges and distant silhouettes fade into the skyline.
      float a=cl.x*6.;
      float ridge=.015+.058*abs(sin(a*2.1))+.03*abs(sin(a*5.3))+.015*noise(vec2(a*12.,.4));
      float h=hash(vec2(floor(a*6.),42.))*.11;
      ridge=mix(ridge,h+.01,1.-step(.5,district));
      color=mix(color,mix(midColor,mist,.52),.69*(1.-smoothstep(ridge-.001,ridge+.001,p.y)));
      color=mix(color,topColor,.90*(1.-smoothstep(-.24,.01,p.y)));
      color+=.012*(hash(gl_FragCoord.xy)-.5);
      gl_FragColor=vec4(color,1.);
    }
  `;
  const sceneVS = `
    attribute vec3 p;
    attribute vec3 col;
    attribute vec3 data;
    uniform vec4 camera;
    uniform float bend;
    varying vec3 vColor;
    varying vec3 vData;
    varying float vDepth;
    void main(){
      float z=p.z;
      float d=max(0.,z-14.);
      float curve=(sin(bend+d*.017)-sin(bend))*min(d*.085,13.);
      vec2 xy=vec2(p.x+curve-camera.x,p.y-camera.y)*camera.z*2.;
      gl_Position=vec4(xy.x/camera.w,xy.y+.14*z,1.002*z-1.,z);
      vData=data;vColor=col;vDepth=z;
    }
  `;
  const sceneFS = `
    precision highp float;
    varying vec3 vData,vColor;
    varying float vDepth;
    uniform vec3 mist, neon, roadTint, lightColor;
    uniform sampler2D atlas;
    uniform float offset, pilot, district, goalZ, goalX;
    float mark(float width,float d,float aa){return 1.-smoothstep(width-aa,width+aa,abs(d));}
    void main(){
      float k=vData.z;
      vec2 st=vData.xy;
      float z=vDepth;
      vec3 c=vColor;
      if(k>.5 && k<1.5){
        float lum=texture2D(atlas,st).r;
        vec3 lit=mix(neon,lightColor,.26+.21*sin(floor(st.y*38.)));
        c+=lit*(max(0.,lum-.18)*.87+.025*lum);
      } else if(k>1.5 && k<2.5){
        float x=st.x;
        float b=abs(x), t=z+offset;
        float aa=min(.13,z*.00125);
        float dash=fract(t/7.5);
        float grain=texture2D(atlas,vec2(x*.12,t*.007)).r;
        c=roadTint*(.7+grain*.15+.30*smoothstep(7.,68.,z));
        c+=neon*(.026+.10*pow(b/6.75,5.)+.20*exp(-abs(b-6.53)*1.6));
        c+=lightColor*.055*exp(-.18*abs(x-2.))*smoothstep(8.,28.,z);
        c*=1.-.30*mark(.033,mod(t+3.,5.)-2.5,aa*2.);
        c*=1.-.46*mark(.02,mod(x+1.125,2.25)-1.125,aa);
        c+=neon*.13*mark(.023,b-5.77,aa);
        c+=neon*.27*mark(.027,b-2.25,aa);
        c+=mix(neon,vec3(1.),.62)*mark(.063,b-2.25,aa)*smoothstep(.0,.035,dash)*(1.-smoothstep(.54,.59,dash));
        c+=neon*.90*mark(.067,b-6.22,aa)+neon*.33*mark(.028,b-6.02,aa);
        c+=neon*.7*mark(.065,b-6.56,aa)*smoothstep(.30,.33,fract(t*.6+b*.35));
        // Outward pairs of inlaid chevrons and a soft hover shadow.
        c+=neon*.59*mark(.16,mod(t+b*.72,27.)-1.35,aa*3.)*mark(.74,b-4.47,aa);
        vec2 local=vec2(x-pilot,z-8.4);
        c*=1.-.75*exp(-dot(local,local)*.38);
        vec2 plume=vec2(abs(local.x)-1.03,(z-6.36)*.39);
        c+=vec3(.0,.67,1.)*.42*exp(-dot(plume,plume)*2.3);
        vec2 g=vec2(x-goalX,(z-goalZ)*.61);
        c+=vec3(1.,.49,.06)*.6*exp(-dot(g,g)*.58);
      } else if(k>2.5 && k<3.5){
        c*=.90+.18*texture2D(atlas,st).r;
      } else if(k>3.5 && k<4.5){
        float brightness=pow(max(0.,1.-dot(st,st)),3.);
        gl_FragColor=vec4(c*brightness,1.);return;
      }
      float fog=1.-exp(-max(0.,z-12.)*(district==0.? .0095:.012));
      if(k>4.5)fog*=.07;
      gl_FragColor=vec4(mix(c,mist,fog),1.);
    }
  `;
  const palettes = [
    [0x0b1242,0x1875bc,0xa7eeff,0xffead3,0x20e9ff,0x18234c,0x112451,0x203a76,0x375897,0xff557b],
    [0x391748,0xd14146,0xffc277,0xffdc65,0xff973a,0x3b2239,0x52243c,0x973846,0xe4744c,0x57f6ff],
    [0x130c3d,0x553895,0xf5afff,0xffcdff,0xd175ff,0x241b4c,0x251958,0x55378f,0xb487ff,0x73faff]
  ];
  const TAU=Math.PI*2, sin=Math.sin, cos=Math.cos;
  function rand(n){const x=sin(n*123.463+98.234)*48371.146;return x-Math.floor(x);}
  function program(gl, vs, fs){
    const pr=gl.createProgram();
    for(const [kind,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
      const sh=gl.createShader(kind);gl.shaderSource(sh,src);gl.compileShader(sh);
      if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
      gl.attachShader(pr,sh);gl.deleteShader(sh);
    }
    ['p','col','data'].forEach((key,i)=>gl.bindAttribLocation(pr,i,key));
    gl.linkProgram(pr);
    if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pr));
    const u={};
    for(let i=0;i<gl.getProgramParameter(pr,gl.ACTIVE_UNIFORMS);i++){
      const name=gl.getActiveUniform(pr,i).name;u[name]=gl.getUniformLocation(pr,name);
    }
    return {pr,u};
  }
  function rgb(gl,loc,c){gl.uniform3f(loc,(c>>16)/255,((c>>8)&255)/255,(c&255)/255);}
  class FlightRenderer {
    constructor(canvas){
      this.canvas=canvas;
      this.gl=canvas.getContext('webgl',{alpha:false,antialias:!window.FrameAheadDevice,depth:true,preserveDrawingBuffer:false});
      if(!this.gl)throw Error('WebGL unavailable');
      this.vertices=new Float32Array(52000*9);
      this.onLost=e=>{e.preventDefault();this.lost=true;};
      this.onRestore=()=>this.init();
      canvas.addEventListener('webglcontextlost',this.onLost);
      canvas.addEventListener('webglcontextrestored',this.onRestore);
      this.init();
    }
    init(){
      const gl=this.gl;
      this.sky=program(gl,skyVS,skyFS);
      this.scene=program(gl,sceneVS,sceneFS);
      this.bg=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.bg);
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
      this.vbo=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.vbo);
      gl.bufferData(gl.ARRAY_BUFFER,this.vertices.byteLength,gl.DYNAMIC_DRAW);
      // Never pin pixel data after the streamer's CPU-side cache evicts it.
      this.imageKeys=new WeakMap();this.nextKey=1;this.textures=[];this.lost=false;
    }
    bindTexture(source){
      const gl=this.gl, cache=this.textures;
      if(source&&!this.imageKeys.has(source))this.imageKeys.set(source,this.nextKey++);
      const key=source?this.imageKeys.get(source):0;
      const idx=cache.findIndex(t=>t.key===key);
      if(idx!==-1){
        const t=cache[idx];
        if(idx>0){cache.splice(idx,1);cache.unshift(t);}
        gl.bindTexture(gl.TEXTURE_2D,t.id);return;
      }
      const id=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,id);
      if(source){
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
      }else{
        const pixels=new Uint8Array(128*64);
        for(let j=0;j<64;j++)for(let i=0;i<128;i++)
          pixels[j*128+i]=i%4&&j%4===1&&rand((j>>2)*32+(i>>2))>.64?218:25;
        gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE,128,64,0,gl.LUMINANCE,gl.UNSIGNED_BYTE,pixels);
      }
      const pot=!source || (!(source.width&(source.width-1)) && !(source.height&(source.height-1)));
      if(pot)gl.generateMipmap(gl.TEXTURE_2D);
      else for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])
        gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,pot?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      cache.unshift({key,id});
      while(cache.length>2)gl.deleteTexture(cache.pop().id);
    }
    dispose(){
      const gl=this.gl;
      this.canvas.removeEventListener('webglcontextlost',this.onLost);
      this.canvas.removeEventListener('webglcontextrestored',this.onRestore);
      for(const t of this.textures)gl.deleteTexture(t.id);
      gl.deleteBuffer(this.bg);gl.deleteBuffer(this.vbo);
      gl.deleteProgram(this.sky.pr);gl.deleteProgram(this.scene.pr);this.lost=true;
    }
    vertex(p,c,u,v,k){
      const a=this.vertices,i=this.n;
      a[i]=p[0];a[i+1]=p[1];a[i+2]=p[2];
      a[i+3]=(c>>16)/255;a[i+4]=((c>>8)&255)/255;a[i+5]=(c&255)/255;
      a[i+6]=u;a[i+7]=v;a[i+8]=k;this.n+=9;
    }
    quad(a,b,c,d,color,k=0,w=1,h=1){
      const f=k===4?-1:0;
      this.vertex(a,color,f,f,k);this.vertex(b,color,w,f,k);this.vertex(c,color,w,h,k);
      this.vertex(a,color,f,f,k);this.vertex(c,color,w,h,k);this.vertex(d,color,f,h,k);
    }
    // Beam in the plane perpendicular to the track, e.g. support strut or gate.
    beam(x,y,u,v,z,width,color,k=0){
      let a=v-y,b=x-u;const scale=width*.5/Math.hypot(a,b);a*=scale;b*=scale;
      this.quad([x-a,y-b,z],[x+a,y+b,z],[u+a,v+b,z],[u-a,v-b,z],color,k);
    }
    // A continuous strip on the road or barrier.
    strip(x,y,u,v,z,end,color){
      this.quad([x,y,z],[u,v,z],[u,v,end],[x,y,end],color);
    }
    road(dist,q,pal,raise){
      const neon=pal[4], ink=pal[6], metal=pal[8];
      const step=6;
      for(let z=-(dist%step);z<240;z+=step){
        const end=z+step;
        const a=[-6.75,0,z], b=[6.75,0,z], c=[6.75,0,end], d=[-6.75,0,end];
        for(const pt of [a,b,c,a,c,d])this.vertex(pt,0,pt[0],0,2);
        for(const s of [-1,1]){
          const x=s*6.75;
          this.strip(x,-2,x,.68,z,end,ink);
          this.strip(x,.68,x+s*.34,.79,z,end,metal);
          this.strip(x-.015*s,.52,x-.015*s,.65,z,end,neon);
          if(z<78&&q)this.strip(x-.015*s,.12,x-.015*s,.16,z,end,metal);
          if(z<117){
            this.beam(x,0,x+.25*s,1.14,end,.22,ink);
            this.beam(x+.17*s,.77,x+.25*s,1.14,end-.01,.11,neon);
          }
        }
      }
      for(let z=42-dist%84;z<210;z+=84){
        if(z<.4)continue;
        for(const s of [-1,1]){
          const arch=(dz,w,col,shift)=>{
            // Mitred joins keep the illuminated edge unbroken as the player passes beneath.
            const border=d=>[[s*(7.3+d),-1,z+dz],[s*(7.3+d),4.75+raise+.414*d,z+dz],
              [s*(4.65+.414*d),7.4+raise+d,z+dz],[0,7.4+raise+d,z+dz]];
            const outer=border(shift+w/2),inner=border(shift-w/2);
            for(let j=0;j<3;j++)this.quad(outer[j],outer[j+1],inner[j+1],inner[j],col);
          };
          arch(.08,1.12,metal,.18);arch(0,.89,ink,.13);arch(-.02,.108,neon,-.15);
          for(let i=0;i<3;i++)this.beam(s*(1+i*.46),7.32+raise,s*(1.2+i*.46),7.73+raise,z-.03,.19,neon);
          this.beam(s*6.93,.83,s*6.93,4.5+raise,z-.04,.08,pal[9]);
        }
      }
    }
    // Racer built from cross-sections, with a separate canopy, airfoils and ducted drives.
    racer(x,t,steer,speed){
      const silver=0xd9edff, snow=0xf9feff,steel=0x7b9ace, slate=0x344b7d, dark=0x0a122b,
        black=0x040a20, cyan=0x10edff, ocean=0x117eb7, orange=0xff6939;
      const roll=steer*-.225, s=sin(roll), c=cos(roll), lift=1.02+.046*sin(t*3.55);
      const pt=(a,b,z)=>[x+a*c-b*s+.078*steer*z,lift+b*c+a*s,8.84+z];
      const quad=(a,b,c,d,col)=>this.quad(pt(...a),pt(...b),pt(...c),pt(...d),col);
      // Each station stores depth, half width, top and keel height.
      const hull=(stations,paint)=>{
        let prev;
        stations.forEach(([z,w,hi,lo],i)=>{
          const ring=[[0,hi,z],[.7*w,hi-.052,z],[w,(hi+lo)*.5,z],[.66*w,lo,z],
            [-.66*w,lo,z],[-w,(hi+lo)*.5,z],[-.7*w,hi-.052,z]];
          for(let j=0;j<7;j++){
            const k=(j+1)%7;
            if(prev)quad(prev[j],prev[k],ring[k],ring[j],paint[j]);
            if(!i)quad(ring[j],ring[k],[0,lo+.1,z],[0,lo+.1,z],dark);
          }
          prev=ring;
        });
      };
      hull([[-1.84,.64,.25,-.38],[-.72,1.08,.39,-.38],[.85,.85,.42,-.24],
        [2.47,.24,.16,-.11],[2.88,.022,.065,.027]],[silver,steel,slate,black,slate,silver,snow]);
      hull([[-1.02,.36,.40,.21],[-.46,.54,.76,.24],[.47,.52,.8,.3],
        [1.36,.30,.32,.28]],[slate,ocean,dark,black,dark,0x11528c,0x2885b2]);
      for(const side of [-1,1]){
        const face=(a,b,c,d,col)=>quad(...[a,b,c,d].map(([u,v,z])=>[u*side,v,z]),col);
        // Blade, leading edge stripe and fin.
        face([.64,.15,1.97],[1.96,.09,-1.84],[1.52,.18,-1.96],[.67,.26,-.42],silver);
        face([.71,.18,1.7],[1.89,.12,-1.84],[1.68,.16,-1.87],[.70,.25,1.08],cyan);
        face([1.52,.18,-1.96],[1.96,.09,-1.84],[1.94,-.1,-1.78],[1.46,-.07,-1.94],slate);
        face([1.59,.14,-1.98],[1.9,.08,-1.89],[1.91,.018,-1.89],[1.6,.083,-1.98],orange);
        face([1.27,.18,-.48],[1.58,1.02,-1.97],[1.69,1.04,-2.41],[1.4,.20,-1.95],slate);
        face([1.33,.21,-.86],[1.57,.92,-2.],[1.63,.94,-2.25],[1.41,.21,-1.98],silver);
        face([1.43,.28,-1.94],[1.64,.92,-2.21],[1.68,.93,-2.35],[1.46,.27,-2.05],cyan);
        face([.27,.37,-1.05],[.32,.71,-.46],[.29,.738,-.43],[.23,.37,-1.06],cyan);
        // Faceted engine nacelles, dark exhaust surrounds, trim, plasma.
        const station=(r,z,j)=>[1.06+r*cos(j*TAU/8+TAU/16),r*.84*sin(j*TAU/8+TAU/16),z];
        const colors=[steel,snow,silver,slate,dark,slate,slate,dark];
        for(let j=0;j<8;j++){
          const section=(a,z,b,w,col)=>face(station(a,z,j),station(a,z,j+1),station(b,w,j+1),station(b,w,j),col);
          section(.41,-2.06,.54,-1.7,colors[j]);
          section(.54,-1.7,.48,-.56,j===1||j===2?silver:colors[j]);
          section(.48,-.56,.24,.72,j===1||j===2?cyan:colors[j]);
          section(.24,.72,.01,1.51,steel);
          section(.415,-2.06,.4,-2.19,dark);
          section(.4,-2.19,.33,-2.2,steel);
          section(.33,-2.20,.30,-2.21,cyan);
          section(.30,-2.21,.225,-2.215,black);
          section(.225,-2.215,.16,-2.24,cyan);
          section(.16,-2.24,0,-2.24,snow);
        }
        face([.025,.19,-1.85],[.52,.145,-1.85],[.47,.045,-1.86],[.025,.09,-1.86],orange);
        face([.10,.3,-1.76],[.24,.32,-1.76],[.29,.43,-1.02],[.13,.46,-1.02],ocean);
      }
      // Emissive jets added after the opaque pass.
      this.jets=[-1,1].map(s=>pt(s*1.06,0,-2.26));
      this.jetLength=.41+Math.min(1.24,speed*.016)+.068*sin(t*43.);
    }
    halo(x,y,z,w,h,color){
      this.quad([x-w,y-h,z],[x+w,y-h,z],[x+w,y+h,z],[x-w,y+h,z],color,4);
    }
    goal(x,z,t){
      const r=1.5+z*.006, y=1.74+z*.006+.065*sin(t*4);
      for(let i=0;i<6;i++){
        const a=i*TAU/6,b=a+TAU/6;
        for(const [size,width,dz,col] of [[r,.31,.03,0xff7908],[r,.182,0,0xffdc18],[r-.045,.063,-.014,0xfffeed],[r*1.18,.041,-.02,0xffcd23]]){
          this.beam(x+size*cos(a),y+size*sin(a),x+size*cos(b),y+size*sin(b),z+dz,width+z*.001,col,5);
        }
      }
      for(const s of [-1,1]){
        this.beam(x,y-.32,x+s*.59,y+.22,z-.09,.17,0xffdf27,5);
        this.beam(x,y+.13,x+s*.42,y+.52,z-.1,.09,0xfffabc,5);
      }
      this.beam(x,y+r,x,y+r+2.28,z,.069,0xffdf26,5);
    }
    city(dist,q,pal,district){
      for(let row=0;row<=q+1;row++){
        const step=18+row*6, delta=dist+row*7;
        for(const side of [-1,1])for(let i=-1;i<Math.ceil((166+q*33)/step);i++){
          const seed=(Math.floor(delta/step)+i)*91+row*17+side*2123;
          const z=i*step-(delta%step)+rand(seed)*5+side*3;
          const width=6+rand(seed+1)*8+row*4;
          const depth=step*(.43+.34*rand(seed+7));
          if(z+depth<0)continue;
          const x=side*(10.8+row*15+rand(seed+3)*(row?10:5)), u=x+side*width;
          let height=(6+rand(seed+2)**2*28+row*6);
          const back=z+depth,mid=(x+u)*.5;
          const [shade,face,edge]=pal.slice(6,9);
          if(!district){
            const tone=rand(seed+6)>.76?pal[9]:pal[4];
            const trim=rand(seed+9)>.50;
            this.quad([x,-16,z],[u,-16,z],[u,height,z],[x,height,z],shade,1,width*.027,(height+16)*.045);
            this.quad([x,-16,z],[x,-16,back],[x,height,back],[x,height,z],face,1,depth*.027,(height+16)*.045);
            this.beam(x,height,u,height,z-.05,.35,edge);
            this.beam(x,height-.54,u,height-.54,z-.06,.12,tone);
            this.beam(x,-13,x,height,z-.08,.36,shade);
            if(trim)this.beam(x,-6,x,height-1,z-.15,.108,tone);
            this.quad([x,height,z],[u,height,z],[u,height,back],[x,height,back],edge);
            if(q || z<81){
              this.beam(mid,height,mid,height+3,z+.2,width*.53,shade);
              this.beam(mid,height+2.6,mid,height+8,z+.18,.13,edge);
              this.beam(mid,height+7.6,mid,height+8.1,z+.16,.22,pal[9]);
              if(trim)for(let n=0;n<3;n++){
                let v=height-3.6-n*.66;
                this.beam(mid,v,u,v,z-.12,.24,tone);
              }
              const xx=x-side*.06;
              this.strip(xx,height-.5,xx,height-.32,z,back,tone);
              if(q>1)for(let j=1;j<=3;j++)
                this.beam(x+side*width*j*.25,-6,x+side*width*j*.25,height,z-.05,.13,face);
            }
          }else{
            const crystal=district===2;
            height*=crystal?1.22:.83;
            const peak=[mid-side*width*.53,height,back], count=crystal?5:8;
            const ring=(n,rad,y)=>[mid+width*rad*cos(TAU*n/count),y,(z+back)*.5+rad*depth*sin(TAU*n/count)];
            for(let j=0;j<count;j++){
              const col=[shade,face,edge,face][(j+Math.floor(seed*.7+50000))&3];
              const a=ring(j,.64,-16), b=ring(j+1,.64,-16);
              const y=height*(crystal?.36:.9), top=height;
              const c=ring(j+1,.40,y),d=ring(j,.40,y);
              this.quad(a,b,c,d,col,3,.36,1.);
              if(crystal){
                this.quad(d,c,peak,peak,j%3?col:edge,3);
                if(j%2)this.quad(d,[d[0]+.075,d[1],d[2]-.04],peak,peak,pal[9]);
              }else{
                const e=ring(j+1,.46,top),f=ring(j,.46,top);
                this.quad(d,c,e,f,j%2?face:edge,3);
                this.quad(f,e,[mid,top,z+depth*.5],[mid,top,z+depth*.5],edge,3);
              }
            }
          }
        }
      }
    }
    render({distance=0,x=0,time=0,quality=2,district=0,texture=null,steer=0,speed=55,target=null,gateRemaining=0}={}){
      if(this.lost)return;
      const gl=this.gl, w=this.canvas.width, h=this.canvas.height;
      if(!w||!h)return;
      const aspect=w/h, pal=palettes[district]||palettes[0];
      const wide=Math.min(1,Math.max(0,(aspect-.72)/.66));
      const focal=Math.min(.89,aspect*(.558+.08*wide));
      const cameraY=1.02+2.73*.89/focal;
      const pilot=6.25*x, follow=.25+.31*wide;
      const active=target!=null && target>=0 && target<=2;
      const goalZ=active?8.84+Math.max(gateRemaining,0)*Math.max(speed,20): -100;
      const goalX=active?(target-1)*4.5:0;
      this.n=0;
      this.racer(pilot,time,steer,speed);
      if(active)this.goal(goalX,goalZ,time);
      this.road(distance,quality,pal,Math.max(0,cameraY-5.2));
      this.city(distance,quality,pal,district);
      const opaque=this.n/9;
      if(active){
        this.halo(goalX,1.76,goalZ-.16,3.4,3.4,0x7c3c02);
        this.halo(goalX,3.6,goalZ-.17,.59,4.5,0x9a5403);
      }
      for(const [u,v,z] of this.jets){
        this.halo(u,v,z,.96,.83,0x008eff);
        this.halo(u,v,z-.02,1.39,.095,0x55fbff);
        this.halo(u,v,z-.06,.29,.24,0xffffff);
        this.quad([u-.08,v-.07,z-this.jetLength],[u+.08,v-.07,z-this.jetLength],
          [u+.34,v,z],[u-.34,v,z],0x05ddff,4);
      }
      gl.viewport(0,0,w,h);gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);gl.useProgram(this.sky.pr);
      const a=this.sky.u;
      rgb(gl,a.topColor,pal[0]);rgb(gl,a.midColor,pal[1]);rgb(gl,a.mist,pal[2]);rgb(gl,a.lightColor,pal[3]);
      gl.uniform1f(a.aspect,aspect);gl.uniform1f(a.phase,time);gl.uniform1f(a.district,district);
      gl.bindBuffer(gl.ARRAY_BUFFER,this.bg);gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);gl.drawArrays(gl.TRIANGLES,0,3);
      gl.enable(gl.DEPTH_TEST);gl.useProgram(this.scene.pr);
      const b=this.scene.u;
      gl.uniform4f(b.camera,pilot*follow,cameraY,focal,aspect);
      gl.uniform1f(b.offset,distance%5400);gl.uniform1f(b.pilot,pilot);gl.uniform1f(b.district,district);
      gl.uniform1f(b.bend,distance*.004+.25);gl.uniform1f(b.goalZ,goalZ);gl.uniform1f(b.goalX,goalX);
      rgb(gl,b.mist,pal[2]);rgb(gl,b.neon,pal[4]);rgb(gl,b.roadTint,pal[5]);rgb(gl,b.lightColor,pal[3]);
      this.bindTexture(texture);gl.uniform1i(b.atlas,0);
      gl.bindBuffer(gl.ARRAY_BUFFER,this.vbo);
      gl.bufferSubData(gl.ARRAY_BUFFER,0,this.vertices.subarray(0,this.n));
      for(let i=0;i<3;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,36,12*i);}
      gl.drawArrays(gl.TRIANGLES,0,opaque);
      gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);gl.depthMask(false);
      gl.drawArrays(gl.TRIANGLES,opaque,this.n/9-opaque);
      gl.disable(gl.BLEND);gl.depthMask(true);gl.disableVertexAttribArray(1);gl.disableVertexAttribArray(2);
    }
  }
  // Older Android WebViews can block the Android render thread in their WebGL
  // compositor. Keep the same world coordinates, game logic and streamed pixels.
  class LegacyRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', {alpha:false});
      this.images = new WeakMap();
    }
    atlas(pixels) {
      if (!pixels) return null;
      if (!this.images.has(pixels)) {
        const surface = document.createElement('canvas');
        surface.width = pixels.width;
        surface.height = pixels.height;
        surface.getContext('2d').putImageData(pixels, 0, 0);
        this.images.set(pixels, surface);
      }
      return this.images.get(pixels);
    }
    render({distance, x, time, quality, district, texture, steer=0, target=null, gateRemaining=0}) {
      const c = this.ctx, w = this.canvas.width, h = this.canvas.height;
      const p = [['#28edff','#243a9e'],['#ff904c','#9e3341'],['#d78bff','#6333a4']][district];
      const image = this.atlas(texture);
      const horizon = h*.43, mid = w*.5, pilot = x*6.25, follow = pilot*.48;
      const f = Math.min(h*.86, w*.56);
      const sx = (a,z) => mid+(a-follow)*f/z, sy = z => horizon+h*3.5/z;
      const poly = (color,...points) => {
        c.fillStyle = color;
        c.beginPath(); c.moveTo(points[0],points[1]);
        for (let i=2;i<points.length;i+=2) c.lineTo(points[i],points[i+1]);
        c.closePath(); c.fill();
      };
      const sky = c.createLinearGradient(0,0,0,horizon);
      sky.addColorStop(0,'#090e36'); sky.addColorStop(.64,p[1]); sky.addColorStop(1,p[0]);
      c.fillStyle=sky; c.fillRect(0,0,w,h);
      c.fillStyle='#ffdea3'; c.beginPath();
      c.arc(mid+h*.12,h*.24,h*.088,0,Math.PI*2); c.fill();
      const count = [9,15,24][quality];
      for (let i=count; i>=0; i--) {
        const z=6+i*9-distance%9;
        if(z<4) continue;
        for(const side of [-1,1]){
          const k=Math.floor(distance/9)+i+(side+1)*13;
          const a=sx(side*(9+2*Math.sin(k)),z), b=f*7/z, left=side<0?a-b:a;
          const height=f*(7+18*rand(k*7))/z, top=sy(z)-height;
          c.fillStyle='#111936'; c.fillRect(left,top,b,height);
          if(image){
            c.globalAlpha=.68;
            c.drawImage(image,(k%12)*64,0,64,256,left,top,b,height);
            c.globalAlpha=1;
          }
          c.fillStyle=p[0]; c.fillRect(a,top,Math.max(1,f*.13/z),height);
        }
      }
      const band = (a,b,z1,z2,color) => poly(color,sx(a,z1),sy(z1),sx(a,z2),sy(z2),
          sx(b,z2),sy(z2),sx(b,z1),sy(z1));
      band(-7,7,5,400,'#111b39');
      for (const side of [-1,1]) {
        band(side*6.9,side*7.1,5,400,p[0]);
        for(let i=0;i<count;i++){
          const z=6+10*i-distance%10;
          if(z>0) band(side*2.2,side*2.31,z,z+4,'#bddeff');
        }
      }
      if(target!==null){
        const z=8.84+55*gateRemaining, r=2.25*f/z;
        c.strokeStyle='#ffcf4d'; c.lineWidth=Math.max(2,r*.1);
        c.beginPath(); c.arc(sx((target-1)*4.5,z),sy(z)-r,r,0,Math.PI*2); c.stroke();
      }
      c.save();
      c.translate(sx(pilot,10),h*.69+Math.sin(time*4)*h*.005);
      c.rotate(steer*.12); c.scale(h*.002,h*.002);
      poly('#0a1634',-82,5,-73,-27,-30,-20,-17,-40,17,-40,30,-20,73,-27,82,5,34,23,-34,23);
      for(const s of [-1,1]){
        poly(p[0],s*27,12,s*70,2,s*58,54,s*43,54);
        poly('#dcecff',s*15,-33,s*49,-6,s*77,-25,s*66,1,s*27,11);
        poly('#3777e2',s*9,6,s*34,-3,s*22,20,s*7,15);
      }
      poly('#58edff',-14,-36,14,-36,23,-13,-23,-13);
      poly('#ff567b',-20,4,20,4,14,10,-14,10);
      c.restore();
    }
  }
  window.FlightRenderer=FlightRenderer;
  window.LegacyRenderer=LegacyRenderer;
})();

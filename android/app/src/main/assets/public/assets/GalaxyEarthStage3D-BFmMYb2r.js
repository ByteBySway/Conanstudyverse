import{a as e}from"./rolldown-runtime-BWaJ3C7D.js";import{a as t,o as n}from"./vendor-markdown-DVtttkH2.js";import{_ as r,a as i,b as a,c as o,d as s,f as ee,g as c,h as te,i as ne,l,m as u,n as d,o as re,p as ie,r as ae,s as oe,t as se,u as f,v as ce,y as le}from"./vendor-three-BftjS4mp.js";var p=e(n(),1),ue=`/assets/earth-day-nvSlFjiz.webp`,de=`/assets/earth-night-C5yAfAnR.webp`,fe=`/assets/earth-clouds-DGrXvOTo.webp`,pe=`/assets/galaxy-sky-DEK-jPs8.webp`,m=t(),me=`
  varying vec2 vUv;
  varying vec3 vDir;
  void main() {
    vUv = uv;
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`,he=`
  uniform sampler2D uGalaxyMap;
  uniform vec2 uPointer;
  varying vec2 vUv;
  varying vec3 vDir;

  void main() {
    vec3 texCol = texture2D(uGalaxyMap, vUv).rgb;
    // Deep pitch-dark cosmic void with subtle moody Milky Way galaxy lighting
    vec3 col = pow(texCol, vec3(1.52)) * 0.36;

    // Subtle directional indigo/sapphire galaxy sheen tracking pointer parallax
    vec3 lightDir = normalize(vec3(-0.35 + uPointer.x * 0.16, 0.22 + uPointer.y * 0.12, -0.9));
    float glow = pow(max(dot(normalize(vDir), lightDir), 0.0), 3.4);
    col += vec3(0.06, 0.09, 0.24) * glow * 0.22;

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`,ge=`
  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`,_e=`
  uniform sampler2D uDayMap;
  uniform sampler2D uNightMap;
  uniform sampler2D uCloudMap;
  uniform vec3 uSunDir;
  uniform vec3 uGalaxyRimDir;
  uniform vec3 uCursorLightDir;
  uniform float uCloudOffset;
  uniform float uTexturesReady;

  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;

  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);
    vec3 G = normalize(uGalaxyRimDir);
    vec3 C = normalize(uCursorLightDir);

    vec3 dayTex = texture2D(uDayMap, vUv).rgb;
    vec3 nightTex = texture2D(uNightMap, vUv).rgb;

    // Drifting global satellite cloud layer (softly masks polar seam)
    vec2 cloudUv = vec2(fract(vUv.x + uCloudOffset), vUv.y);
    float poleFade = smoothstep(0.92, 0.72, vUv.y) * smoothstep(0.06, 0.20, vUv.y);
    float cloudSample = texture2D(uCloudMap, cloudUv).r;
    float cloudAlpha = smoothstep(0.14, 0.78, cloudSample) * poleFade * 0.82;

    // Soft cloud shadow offset slightly away from the sun for palpable orbital altitude
    vec2 shadowUv = vec2(fract(cloudUv.x - 0.0045), clamp(cloudUv.y - 0.0025, 0.002, 0.998));
    float shadowSample = texture2D(uCloudMap, shadowUv).r;
    float cloudShadow = smoothstep(0.22, 0.80, shadowSample) * poleFade * 0.34;

    // Subtle 2-tap terrain micro-relief shading from satellite surface luminance
    float lumC = dot(dayTex, vec3(0.299, 0.587, 0.114));
    float lumE = dot(texture2D(uDayMap, vec2(fract(vUv.x + 0.0012), vUv.y)).rgb, vec3(0.299, 0.587, 0.114));
    float lumN = dot(texture2D(uDayMap, vec2(vUv.x, clamp(vUv.y + 0.0024, 0.001, 0.999))).rgb, vec3(0.299, 0.587, 0.114));
    float relief = clamp((lumC - lumE) * 1.4 + (lumC - lumN) * 0.9, -0.14, 0.14);

    // Accurate ocean mask from satellite color signature (deep sapphire/turquoise water vs land/ice)
    float isBlueWater = smoothstep(0.015, 0.095, dayTex.b - max(dayTex.r * 1.08, dayTex.g * 0.86));
    float notPolarSnow = 1.0 - smoothstep(0.55, 0.78, min(dayTex.r, min(dayTex.g, dayTex.b)));
    float oceanMask = clamp(isBlueWater * notPolarSnow, 0.0, 1.0);

    // Solar diffuse + soft wrap illumination
    float ndotl = dot(N, L);
    float diffuse = smoothstep(-0.14, 0.85, ndotl);
    float landRelief = mix(1.0 + relief * 1.35, 1.0, oceanMask);
    vec3 litSurface = dayTex * landRelief * (0.045 + 1.24 * diffuse);

    // Cast subtle cloud shadow onto sunlit land & sea
    litSurface *= 1.0 - cloudShadow * smoothstep(0.0, 0.35, ndotl);

    // Crisp Blinn-Phong solar specular glint strictly on oceans
    vec3 H = normalize(L + V);
    float specSun = pow(max(dot(N, H), 0.0), 42.0) * oceanMask * smoothstep(0.0, 0.35, ndotl);
    vec3 Hc = normalize(C + V);
    float specGalaxy = pow(max(dot(N, Hc), 0.0), 28.0) * oceanMask * 0.24;
    litSurface += vec3(1.0, 0.95, 0.88) * specSun * 0.62;
    litSurface += vec3(0.45, 0.66, 1.0) * specGalaxy;

    // Warm sunset/twilight Rayleigh tint right along the day-night terminator
    float terminator = exp(-pow(ndotl + 0.02, 2.0) / 0.028);
    litSurface += vec3(0.68, 0.30, 0.16) * terminator * 0.18;

    // Composite sunlit & twilight-tinted clouds on top of surface
    vec3 cloudLitColor = mix(vec3(0.14, 0.20, 0.42), vec3(0.98, 0.99, 1.0), smoothstep(-0.18, 0.55, ndotl));
    cloudLitColor += vec3(0.52, 0.32, 0.26) * terminator * 0.22;
    vec3 surfaceWithClouds = mix(litSurface, cloudLitColor, cloudAlpha);

    // Black Marble golden city lights glowing on the dark hemisphere (softly veiled under thick clouds)
    float nightMask = smoothstep(0.08, -0.24, ndotl);
    vec3 cityGlow = nightTex * vec3(1.18, 0.92, 0.66) * nightMask * (1.0 - cloudAlpha * 0.68) * 1.65;

    // Physical Fresnel atmospheric limb scattering (cerulean day rim + indigo-violet galaxy rim)
    float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.2);
    float sunRim = smoothstep(-0.28, 0.72, ndotl);
    float galRim = smoothstep(-0.18, 0.85, dot(N, G));
    vec3 atmoRim =
      vec3(0.28, 0.68, 1.0) * fresnel * sunRim * 0.88 +
      vec3(0.52, 0.38, 1.0) * fresnel * galRim * 0.48;

    vec3 finalColor = surfaceWithClouds + cityGlow + atmoRim;

    // Clean deep-blue globe fallback during the ~25ms texture decode frame
    vec3 fallbackEarth = mix(vec3(0.03, 0.08, 0.22), vec3(0.16, 0.42, 0.85), diffuse) + atmoRim;
    finalColor = mix(fallbackEarth, finalColor, uTexturesReady);

    gl_FragColor = vec4(finalColor, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`,ve=`
  varying vec3 vNormalWorld;
  varying vec3 vViewDir;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`,ye=`
  uniform vec3 uSunDir;
  uniform vec3 uGalaxyRimDir;
  varying vec3 vNormalWorld;
  varying vec3 vViewDir;

  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 V = normalize(vViewDir);
    float ndotv = clamp(dot(N, -V), 0.0, 1.0);
    float outerFade = smoothstep(0.0, 0.34, ndotv);
    float limbPeak = pow(1.0 - ndotv, 3.1);
    float rim = outerFade * limbPeak * 2.45;

    float sunFactor = smoothstep(-0.34, 0.78, dot(N, normalize(uSunDir)));
    float galFactor = smoothstep(-0.20, 0.85, dot(N, normalize(uGalaxyRimDir)));

    vec3 azureGlow = vec3(0.26, 0.66, 1.0);
    vec3 violetGalaxy = vec3(0.54, 0.38, 0.98);
    vec3 col = mix(violetGalaxy, azureGlow, sunFactor);

    float alpha = clamp(rim * (0.20 + 0.68 * sunFactor + 0.30 * galFactor), 0.0, 0.88);
    gl_FragColor = vec4(col, alpha);
  }
`,be=`
  attribute float aSize;
  attribute float aPhase;
  uniform float uPixelRatio;
  uniform float uTime;
  uniform float uTwinkle;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vColor = color;
    float tw = 0.76 + 0.24 * sin(uTime * (1.2 + fract(aPhase * 5.7) * 1.4) + aPhase * 6.28318);
    vAlpha = mix(1.0, tw, uTwinkle);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp((aSize * uPixelRatio * 200.0) / max(-mvPos.z, 1.0), 1.2, 12.0);
    gl_Position = projectionMatrix * mvPos;
  }
`,xe=`
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float r2 = dot(uv, uv) * 4.0;
    if (r2 > 1.0) discard;
    float core = exp(-r2 * 10.0);
    float halo = exp(-r2 * 2.8) * 0.42;
    gl_FragColor = vec4(mix(vColor, vec3(1.0), core * 0.6), clamp((core + halo) * vAlpha, 0.0, 1.0));
  }
`;function Se(e,t){return e<.72?{base:8.4,min:6.2}:e<1||t?{base:7.4,min:5.3}:{base:6.2,min:4.1}}var h=(0,p.memo)(function({scrollMotionValue:e,reducedMotion:t}){let n=(0,p.useRef)(null),h=(0,p.useRef)(e?e.get():0),g=(0,p.useRef)(t),[_,Ce]=(0,p.useState)(!1);return g.current=t,(0,p.useEffect)(()=>{if(e)return h.current=Math.min(Math.max(e.get(),0),1),e.on(`change`,e=>{h.current=Math.min(Math.max(e,0),1)})},[e]),(0,p.useEffect)(()=>{let e=n.current;if(!e)return;let t=!1,p=!0;try{let e=document.createElement(`canvas`),n=e.getContext(`webgl2`)||e.getContext(`webgl`);if(!n)p=!1;else{let e=n.getExtension(`WEBGL_debug_renderer_info`),r=e?e.UNMASKED_RENDERER_WEBGL:n.RENDERER,i=String(n.getParameter(r));n.getExtension(`WEBGL_lose_context`)?.loseContext(),t=/SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(i)}}catch{p=!1}if(!p){Ce(!0);return}let m=Math.max(e.clientWidth,320),_=Math.max(e.clientHeight,320),v=window.innerWidth<768||!!window.matchMedia?.(`(pointer: coarse)`).matches,we=t?1:v?Math.min(window.devicePixelRatio||1,1.5):Math.min(window.devicePixelRatio||1,2),y=new te;y.background=new i(66053);let b=new s(38,m/_,.1,160),x=Se(m/_,v);b.position.set(0,.08,x.base),b.lookAt(0,0,0);let S,Te=[],Ee=[],De=[],C=e=>(Te.push(e),e),w=e=>(Ee.push(e),e),Oe=e=>(De.push(e),e);try{S=new se({antialias:!t,powerPreference:`high-performance`,alpha:!1}),S.setSize(m,_),S.setPixelRatio(we),S.outputColorSpace=u,S.toneMapping=4,S.toneMappingExposure=1.08,S.domElement.style.display=`block`,S.domElement.style.width=`100%`,S.domElement.style.height=`100%`,S.domElement.style.touchAction=`pan-y`,e.appendChild(S.domElement)}catch{e.firstChild&&e.replaceChildren(),Ce(!0);return}let ke=Math.min(S.capabilities.getMaxAnisotropy(),v?4:8),T=new ce,E=(e,t=u)=>(e.colorSpace=t,e.wrapS=ie,e.wrapT=ne,e.anisotropy=ke,e.minFilter=o,e.magFilter=oe,e.needsUpdate=!0,Oe(e)),Ae=0,D=0,O=!1,k=()=>{},je=E(T.load(ue,()=>{O||(Ae=1)},void 0,k),u),Me=E(T.load(de,void 0,void 0,k),u),Ne=E(T.load(fe,void 0,void 0,k),``),Pe={uGalaxyMap:{value:E(T.load(pe,void 0,void 0,k),u)},uPointer:{value:new le(0,0)}},Fe=C(new r(64,32,24)),Ie=w(new c({uniforms:Pe,vertexShader:me,fragmentShader:he,side:1,depthWrite:!1})),A=new f(Fe,Ie);A.rotation.set(.14,1.45,-.18),y.add(A);let j=v?420:880,M=new Float32Array(j*3),N=new Float32Array(j*3),Le=new Float32Array(j),Re=new Float32Array(j),ze=[new i(16317439),new i(12113151),new i(14202110),new i(16708551)];for(let e=0;e<j;e++){let t=14+Math.random()*34,n=Math.random()*Math.PI*2,r=Math.acos(2*Math.random()-1);M[e*3]=t*Math.sin(r)*Math.cos(n),M[e*3+1]=t*Math.cos(r),M[e*3+2]=t*Math.sin(r)*Math.sin(n)-4;let i=ze[e%ze.length],a=.55+Math.random()*.45;N[e*3]=i.r*a,N[e*3+1]=i.g*a,N[e*3+2]=i.b*a,Le[e]=Math.random()>.93?1.4+Math.random()*.9:.45+Math.random()*.7,Re[e]=Math.random()}let P=C(new ae);P.setAttribute(`position`,new d(M,3)),P.setAttribute(`color`,new d(N,3)),P.setAttribute(`aSize`,new d(Le,1)),P.setAttribute(`aPhase`,new d(Re,1));let F={uPixelRatio:{value:we},uTime:{value:0},uTwinkle:{value:+!g.current}},Be=w(new c({uniforms:F,vertexShader:be,fragmentShader:xe,vertexColors:!0,transparent:!0,blending:2,depthWrite:!1})),I=new ee(P,Be);y.add(I);let L=new re,Ve=l.degToRad(14.5);L.rotation.z=Ve,y.add(L);let He=v?56:96,Ue=v?42:72,We=1.56,Ge=new a(5.6,2.2,4).normalize(),Ke=new a(-5.8,-1.5,-3.2).normalize(),qe=new a(0,.3,1).normalize(),R={uDayMap:{value:je},uNightMap:{value:Me},uCloudMap:{value:Ne},uSunDir:{value:Ge.clone()},uGalaxyRimDir:{value:Ke.clone()},uCursorLightDir:{value:qe.clone()},uCloudOffset:{value:0},uTexturesReady:{value:0}},Je=C(new r(We,He,Ue)),Ye=w(new c({uniforms:R,vertexShader:ge,fragmentShader:_e})),z=new f(Je,Ye),Xe=-2.48;z.rotation.y=Xe,L.add(z);let Ze=C(new r(We*1.145,He,Ue)),Qe=w(new c({uniforms:{uSunDir:{value:Ge.clone()},uGalaxyRimDir:{value:Ke.clone()}},vertexShader:ve,fragmentShader:ye,side:1,transparent:!0,blending:2,depthWrite:!1})),$e=new f(Ze,Qe);L.add($e);let B=0,V=!1,H=!0,U=document.visibilityState===`visible`,W=performance.now(),G=h.current,et=0,K=0,q={x:0,y:0},J={x:0,y:0},Y={x:0,y:0},tt=new a,nt=(t,n)=>{if(O||!H)return;let r=e.getBoundingClientRect();if(r.width<=0||r.height<=0)return;if(n<r.top-80||n>r.bottom+80){q.x=0,q.y=0;return}let i=(t-r.left)/r.width*2-1,a=-((n-r.top)/r.height*2-1);q.x=Math.max(-1,Math.min(1,i)),q.y=Math.max(-1,Math.min(1,a))},rt=e=>{nt(e.clientX,e.clientY)},it=e=>{if(e.touches.length===1){let t=e.touches[0];nt(t.clientX,t.clientY)}},X=()=>{q.x=0,q.y=0};window.addEventListener(`pointermove`,rt,{passive:!0}),window.addEventListener(`touchmove`,it,{passive:!0}),document.documentElement.addEventListener(`pointerleave`,X,{passive:!0}),window.addEventListener(`blur`,X);let at=e=>{G=l.damp(G,h.current,6,e),D=l.damp(D,Ae,8,e),R.uTexturesReady.value=D;let t=g.current;t||(et+=e*.068,K+=e);let n=t?0:q.x,r=t?0:q.y;J.x=l.damp(J.x,n,4.6,e),J.y=l.damp(J.y,r,4.6,e),Y.x=l.damp(Y.x,n,2.6,e),Y.y=l.damp(Y.y,r,2.6,e),Pe.uPointer.value.set(Y.x,Y.y),F.uTime.value=K,F.uTwinkle.value=+!t,R.uCloudOffset.value=(K*.0045+G*.04)%1,R.uCursorLightDir.value.set(J.x*2.2,J.y*1.6+.4,2.4).normalize();let i=v?.22:.44,a=v?.14:.28;L.position.x=J.x*i,L.position.y=J.y*a,L.rotation.y=J.x*.34,L.rotation.x=-J.y*.22,L.rotation.z=Ve-J.x*.065,z.rotation.y=Xe+et+G*1.05,A.rotation.y=1.45-Y.x*.07+K*.0025,A.rotation.x=.14+Y.y*.05,t||(I.rotation.y=K*.005-Y.x*.05,I.rotation.x=Y.y*.035);let o=l.lerp(x.base,x.min,G),s=l.lerp(.08,0,G)-J.y*.18,ee=-J.x*.28;b.position.x=l.damp(b.position.x,ee,4.8,e),b.position.y=l.damp(b.position.y,s,4.8,e),b.position.z=l.damp(b.position.z,o,5.2,e),tt.set(J.x*.14,J.y*.09,0),b.lookAt(tt),S.render(y,b)},Z=e=>{if(O||V||!H||!U){B=0;return}let n=Math.min((e-W)/1e3,.05);W=e,at(n),B=requestAnimationFrame(t?ot:Z)},ot=()=>{B=O||V||!H||!U?0:requestAnimationFrame(Z)},Q=()=>{B||O||V||!H||!U||(W=performance.now(),B=requestAnimationFrame(Z))},$=()=>{B&&(cancelAnimationFrame(B),B=0)};at(.016),Q();let st=new ResizeObserver(e=>{if(O)return;let n=e[0];if(!n)return;let r=Math.max(n.contentRect.width,1),i=Math.max(n.contentRect.height,1),a=r/i,o=r<768,s=t?1:o?Math.min(window.devicePixelRatio||1,1.5):Math.min(window.devicePixelRatio||1,2);x=Se(a,o),b.aspect=a,b.updateProjectionMatrix(),S.setPixelRatio(s),F.uPixelRatio.value=s,S.setSize(r,i)});st.observe(e);let ct=new IntersectionObserver(e=>{H=!!e[0]?.isIntersecting,H?Q():$()},{threshold:.02});ct.observe(e);let lt=()=>{U=document.visibilityState===`visible`,U?Q():$()};document.addEventListener(`visibilitychange`,lt);let ut=e=>{e.preventDefault(),V=!0,$()},dt=()=>{V=!1,Q()};return S.domElement.addEventListener(`webglcontextlost`,ut),S.domElement.addEventListener(`webglcontextrestored`,dt),()=>{O=!0,$(),st.disconnect(),ct.disconnect(),document.removeEventListener(`visibilitychange`,lt),window.removeEventListener(`pointermove`,rt),window.removeEventListener(`touchmove`,it),document.documentElement.removeEventListener(`pointerleave`,X),window.removeEventListener(`blur`,X),S.domElement.removeEventListener(`webglcontextlost`,ut),S.domElement.removeEventListener(`webglcontextrestored`,dt);for(let e of Te)e.dispose();for(let e of Ee)e.dispose();for(let e of De)e.dispose();S.dispose(),S.forceContextLoss(),S.domElement.parentNode===e&&e.removeChild(S.domElement)}},[]),_?(0,m.jsxs)(`div`,{"aria-hidden":`true`,className:`relative flex h-full w-full items-center justify-center overflow-hidden bg-[#010205]`,children:[(0,m.jsx)(`div`,{className:`pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_24%_28%,rgba(99,102,241,0.16),transparent_52%),radial-gradient(ellipse_at_78%_70%,rgba(56,189,248,0.11),transparent_54%),radial-gradient(circle_at_50%_48%,rgba(59,130,246,0.14),transparent_62%)]`}),(0,m.jsx)(`div`,{className:`relative h-56 w-56 rounded-full border border-indigo-300/20 bg-[radial-gradient(circle_at_35%_32%,#60a5fa_0%,#1e40af_38%,#060f28_74%,#010205_100%)] shadow-[0_0_85px_rgba(99,102,241,0.32)] sm:h-72 sm:w-72`})]}):(0,m.jsx)(`div`,{ref:n,"aria-hidden":`true`,className:`h-full w-full select-none bg-[#010205]`})});export{h as GalaxyEarthStage3D};
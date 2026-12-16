import { clips } from './rig.js'
export const shared = `
uniform float time,age,act,night,mourning,lightPass,moon;
uniform vec3 sun;
uniform sampler2D detailMap,skinMap,skyMap,terrainMap,shadowMap,soilMap,printMap;
uniform sampler2D leaves,barkNormal,woodMap,linenMap,goodsMap,goodsNormal;
uniform mat4 lightMatrix;
uniform vec2 mapScale;
varying vec3 place,N,base,origin;
varying vec2 st;
varying float material,seed,device;
float sat(float x){return clamp(x,0.,1.);}
float hash(vec2 p){
 vec3 q=fract(p.xyx*.1031);
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
 vec2 a=floor(p),t=fract(p);t=t*t*(3.-2.*t);
 return mix(mix(hash(a),hash(a+vec2(1.,0.)),t.x),mix(hash(a+vec2(0.,1.)),hash(a+vec2(1.)),t.x),t.y);
}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
`
export const vertex =
  shared +
  `
attribute vec4 pigment,home,pose,tint;
uniform highp sampler2D rigPoses;
#ifdef PERSON
attribute vec4 joints,weights;
mat4 bone(float f,float j){
 ivec2 p=ivec2(int(mod(f,4.))*64+int(j)*3,int(f*.25));
 vec4 a=texelFetch(rigPoses,p,0),b=texelFetch(rigPoses,p+ivec2(1,0),0),c=texelFetch(rigPoses,p+ivec2(2,0),0);
 return mat4(a.x,b.x,c.x,0.,a.y,b.y,c.y,0.,a.z,b.z,c.z,0.,a.w,b.w,c.w,1.);
}
#endif
void main(){
 vec3 p=position,n=normal;
 st=uv;base=pigment.rgb;material=pigment.w;
 origin=home.xyz;seed=pose.y;device=tint.w;
 float tilt=pose.z,alive=1.-step(.1,abs(tilt)),phase=time+seed*22.,k=pose.w;
 if(k==2.){
   float rise=smoothstep(28.+seed*6.,31.+seed*6.,age);
   tilt*=1.-rise;alive=rise;
 }

 if(material==2.||material==3.||material==12.||material>=20.)base*=tint.rgb;
 if(material==21.){
  float sway=sin(10.*uv.y+3.*time+3.*position.x+5.*uv.x);
  p.z+=uv.y*uv.y*(.086+.084*sway+.188*float(k==1.));
  p.x+=uv.y*uv.y*.104*sin(time*2.76+5.*uv.y);
 }
 if(material==20.&&k==1.)p.z+=.127*sign(p.x)*sin(7.79*time+6.283*seed)*(1.-uv.y);
 if(material==3.||material==13.){
  float wave=uv.x*11.-time*4.4+seed*38.+2.*uv.y;
  p.z+=uv.x*(.33*sin(wave)+.123*sin(1.91*wave)+.38*sin(time*1.17+seed*101.));
  p.y+=uv.x*(.074*sin(wave)+.114*sin(1.3*wave+.47));
  p.x-=uv.x*.23*(.86+.68*cos(wave*.59));
  n.x+=uv.x*1.63*cos(wave);n.y+=uv.x*.43*cos(wave*1.6);
 }
 if(material==5.&&k<4.)base*=tint.rgb;
 if(material==7.)p.x+=.051*sin(time*1.81+p.x+p.z);
 if(material==9.)p.x+=uv.y*uv.y*.089*sin(time*2.43+home.x*.83+home.z*.25);
 if(material==14.){p.y*=.96+.284*sin(15.*time+p.x*129.);p.x+=.057*sin(13.*time+uv.y*5.);}
 #ifdef PERSON
 float stop=${clips.stand.first}.+floor(fract(time/${clips.stand.seconds}+seed)*${clips.stand.count}.);

 float f=k==1.?floor(fract(time*max(.86,device)*1.23+seed)*${clips.walk.count}.):stop;
 if(k>=5.){
   float hand=step(7.9,joints.x)*step(joints.x,10.1);
   float arm=step(4.9,joints.x)*step(joints.x,10.1);
   float fore=step(5.8,joints.x)*step(joints.x,7.5)+step(8.9,joints.x)*step(joints.x,10.3);
   float swing=sin(3.14159*sat(device*1.46));
   if(arm>.0){
    float side=hand*2.-1.;
    float armSide=1.-abs(hand-step(5.5,k));
    float attacking=(k==5.||k==6.)?armSide*swing:0.;
    vec3 shoulder=vec3(.193*side,1.363,.01);
    vec2 rel=p.yz-vec2(1.12,0.);
    float bend=fore*(1.762-1.65*attacking);
    if(k==8.)bend=.69;
    if(k==9.)bend=.9;
    if(k==10.)bend=1.19;
    p.yz=rot(-bend)*rel+vec2(1.12,0.);
    n.yz=rot(-bend)*n.yz;
    float lift=k==10.?1.8:k==8.?.19:k==9.?1.1:.76+.725*attacking;
    p.yz=rot(-lift)*(p.yz-shoulder.yz)+shoulder.yz;
    n.yz=rot(-lift)*n.yz;
    p.x-=side*.104*smoothstep(.065,.47,-p.z);
   }
   float upper=smoothstep(.7,1.43,p.y);
   float lean=k==8.?-.45:k==9.?.97:k==10.?.293:.125+.166*swing;
   p.yz=rot(lean*upper)*(p.yz-vec2(.91,0.))+vec2(.91,0.);
   p.xz=rot((k==5.?.48:k==6.?-.48:0.)*upper*swing)*p.xz;
   if(k==9.)p.y*=.79;
   if(k==7.)p.y*=.95;
   p.x+=sign(p.x)*.111*(1.-smoothstep(.18,.861,p.y));
  }
 if(alive>.5&&k<4.){
  mat4 m=weights.x*bone(f,joints.x);
  if(weights.y>0.)m+=weights.y*bone(f,joints.y);
  if(weights.z>0.)m+=weights.z*bone(f,joints.z);
  if(weights.w>0.)m+=weights.w*bone(f,joints.w);
  p=(m*vec4(p,1.)).xyz;n=mat3(m)*n;
 }
 #endif
 #ifdef HUMAN
 if(alive<.99){
  float s=seed*20.,side=sign(p.x);
  p.x+=.138*sin(s)*smoothstep(.145,.247,abs(p.x))+.141*side*(1.-smoothstep(.0,.84,p.y));
  p.z-=.043*cos(s*side+2.3*p.y);
  if(p.y>1.43)p.x+=.053*sin(s);
  if(k==3.)p.z+=.038*sin(3.*time+seed)*smoothstep(.73,1.,p.y);
 }
 #ifndef PERSON
 if(alive>.5){
 p.x+=p.y*.014*sin(phase*2.);
 if(k>=5.&&k<=7.){p.z-=.193*smoothstep(.91,1.4,p.y);p.x+=.085*sin(phase*5.)*p.y;}
 if(k==1.){float a=sin(phase*5.87)*sign(p.x);p.z+=.334*a*(1.-smoothstep(.0,.8,p.y));p.y+=.043*abs(a);}
 }
 #endif
 #endif
 #ifdef ANIMAL
 if(alive>.5){
  float q=sin(phase*.84)*.027*smoothstep(.65,1.7,p.x);
  p.y+=q;
  #ifdef BIG
  p.z+=smoothstep(2.25,2.94,p.x)*.136*sin(phase*1.4+p.y);
  #else
  p.z+=smoothstep(.8,1.3,-p.x)*.113*sin(phase*1.4+p.y);
  #endif
 }
 #endif
 if(abs(tilt)>.001){
  float f=abs(sin(tilt));
  #ifdef ANIMAL
   p.z-=f*.02;p.y-=f*1.15;
   #ifdef BIG
    p.y-=f*.56;
   #endif
  #elif defined(HUMAN)
  p.y-=f*.89;
  #endif
  p.yz=rot(tilt)*p.yz;n.yz=rot(tilt)*n.yz;
  #ifdef HUMAN
   p.y+=.164*f;p.y=max(-.007,p.y);
   p.x+=sin(seed*36.)*.161*smoothstep(.135,.249,abs(p.x))*f;
   p.x+=.15*cos(9.*seed)*sin(p.z*3.)*f;
  #elif defined(ANIMAL)
   #ifdef BIG
    p.y+=.82*f;
   #else
    p.y+=.321*f;
   #endif
  #endif
 }
 p.xz=rot(home.w)*p.xz;n.xz=rot(home.w)*n.xz;
 place=p*pose.x+home.xyz;N=n;
 gl_Position=projectionMatrix*viewMatrix*vec4(place,1.);
}`
export const terrainVertex =
  shared +
  `
void main(){
 place=position;N=normal;material=0.;seed=0.;device=0.;st=uv;base=vec3(1.);origin=place;
 gl_Position=projectionMatrix*viewMatrix*vec4(place,1.);
}`
export const air = `
vec3 haze(float forward){
 vec3 horizon=mix(vec3(.89,.653,.442),vec3(.88,.778,.655),mourning);
 horizon=mix(horizon,vec3(.158,.244,.317)+moon*vec3(.06,.093,.104),night);
 return horizon+(1.-mourning*.36)*pow(forward,5.)*mix(vec3(.24,.192,.13),vec3(.085,.104,.115),night);
}
vec3 grade(vec3 c){
 c=1.095*c-.038;
 c=mix(c,vec3(dot(c,vec3(.27,.64,.09))),.11*mourning);
 c+=.008*(hash(gl_FragCoord.xy)-.5);
 return c;
}
`
export const skyVertex = `
varying vec3 ray;
void main(){ray=position;gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;}
`
export const skyFrag =
  shared +
  air +
  `
varying vec3 ray;
void main(){
 vec3 d=normalize(ray);
 float h=max(0.,d.y),a=max(0.,dot(d,sun)),r=length(d-sun);
 vec2 uv=vec2(atan(d.z,d.x)*.159154943+.789+time*.00019,.5+asin(h)*.334);
 vec3 photo=texture2D(skyMap,uv).rgb;
 vec3 dusk=photo*vec3(.92,.821,.794)+vec3(.03,.034,.059);
 float lum=smoothstep(.46,.97,photo.r);
 dusk=mix(dusk,vec3(.99,.698,.427),lum*.39);
 dusk=mix(dusk,photo*vec3(.929,.931,.93),mourning*.91);
 vec3 deep=vec3(.017,.035,.082)+vec3(.116,.196,.327)*pow(photo.r,2.);
 float star=hash(floor(uv*vec2(4500.,2450.)));
 deep+=vec3(.43)*step(.9993,star)*smoothstep(.08,.31,h);
 vec3 c=mix(haze(a),mix(dusk,deep,night),smoothstep(-.04,.325,h));
 float glow=exp(-r*6.)*.35+exp(-r*26.)*.48;
 c+=mix(vec3(.664,.383,.157),vec3(.365,.427,.471),night)*glow;
 float disk=(1.-smoothstep(.0187,.0208,r))*smoothstep(-.026,.018,d.y);
 c=mix(c,mix(vec3(1.1,1.072,.912),vec3(.879,.946,1.)*(.91+.115*noise(uv*780.)),night),disk);
 gl_FragColor=vec4(grade(c),1.);
}`
export const frag =
  shared +
  air +
  `
float shade(vec3 p,float nl){
 vec4 v=lightMatrix*vec4(p,1.);
 vec3 q=v.xyz*.5+.5;
 float w=max(abs(q.x-.5),abs(q.y-.5));
 if(w>.5||q.z>1.||q.z<0.)return 1.;
 float s=0.;
 vec2 o=vec2(.51)/vec2(textureSize(shadowMap,0));
 float z=q.z-.00022-.00055*(1.-nl);
 s+=step(z,texture2D(shadowMap,q.xy+o).r);
 s+=step(z,texture2D(shadowMap,q.xy-o).r);
 s+=step(z,texture2D(shadowMap,q.xy+vec2(o.x,-o.y)).r);
 s+=step(z,texture2D(shadowMap,q.xy+vec2(-o.x,o.y)).r);
 return mix(s*.25,1.,smoothstep(.398,.498,w));
}
float motif(vec2 uv,float code){
 vec2 z=(uv-vec2(.434,.5))*vec2(1.6,1.);
 float a=atan(z.y,z.x),r=length(z),k=5.+mod(code,7.);
 float petal=abs(r-.199-.078*cos(a*k));
 float mark=min(abs(r-.094),abs(r-.309));
 float border=min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));
 float line=min(min(petal,mark),min(abs(border-.054),abs(border-.079)));
 return max(1.-smoothstep(.005,.016,line),1.-smoothstep(.04,.061,r));
}
void main(){
 #ifdef SHADOW
 if(material==7.&&texture2D(leaves,st).a<.49)discard; gl_FragColor=vec4(1.);return;
 #else
 vec3 V=cameraPosition-place;
 float dist=max(.01,length(V));V/=dist;
 float a=max(0.,dot(-V,sun));
 vec3 n=normalize(N),albedo=base;
 if(!gl_FrontFacing)n=-n;
 float metal=0.,ao=1.,spark=0.,fire=0.;
 #ifdef SOIL
 vec2 p=place.xz;
 float bands=noise(p*.056)*.65+noise(p*.244)*.24+noise(p*.737)*.11;
 float track=abs(p.x-.037*p.y-1.14*sin(.053*p.y));
 float path=1.-smoothstep(1.68,2.73,track+.232*noise(p*3.));
 float rut=1.-smoothstep(.04,.117,abs(track-.908+noise(p*.29)*.069));
 vec3 soil=texture2D(terrainMap,p*.154).rgb;
 vec3 grain=texture2D(soilMap,rot(.732)*p*.099).rgb;
 vec3 nor=texture2D(detailMap,p*.154).rgb*2.-1.;
 n=normalize(n+vec3(nor.x,0.,nor.y)*.91);
 albedo=mix(soil*vec3(1.31,1.43,1.42),grain*vec3(.92,.823,.683),.139+.493*path);
 albedo*=vec3(.91,.834,.762)*(.649+.599*bands)*(1.-.27*rut);
 float soot=smoothstep(.467,.788,bands)*min(1.,act)*.63;
 albedo=mix(albedo,vec3(.169,.143,.127),soot);
 vec2 u=(p+vec2(256.))*(1./512.);
 if(max(abs(p.x),abs(p.y))<255.)ao=texture2D(printMap,u).r;
 albedo*=.935+.156*texture2D(terrainMap,p*1.418).r;
 #else
 if(material>.5&&material<1.5)metal=1.;
 if(abs(material-4.)<.1){
  albedo*=texture2D(skinMap,st).rgb;
  albedo*=vec3(1.059,.971,.916);
 }
 if(abs(material-3.)<.1||abs(material-12.)<.1){
  float m=motif(st,device);
  albedo=mix(albedo,vec3(1.,.783,.346),m);
  metal=m*.468;
 }
 if(abs(material-7.)<.1){
   vec4 tex=texture2D(leaves,st);
   if(tex.a<.397)discard;
   vec3 norm=texture2D(barkNormal,st).xyz*2.-1.;
   n=normalize(n*.57+norm);
   albedo=tex.rgb*vec3(1.28,.968,.71);
 }
 if(material>15.1&&material<20.1){
   albedo=texture2D(goodsMap,st).rgb;
   n=normalize(n+.428*(texture2D(goodsNormal,st).rgb-.5));
   metal=1.-step(.2,abs(material-18.));
 }
 if(material>19.5){
   float border=min(st.y,1.-st.y);
   float v=material==21.?min(st.x,1.-st.x)*.41:border;
   vec2 weave=st*(material==21.?vec2(3.,23.):vec2(44.,14.));
   vec2 d=abs(fract(weave)-.5);
   float petals=1.-smoothstep(.032,.079,abs(d.x+d.y-.364));
   float thread=max(1.-smoothstep(.004,.01,abs(v-.019)),1.-smoothstep(.002,.007,abs(v-.078)));
   float embroidery=max(thread,petals*(1.-smoothstep(.056,.071,v)));
   if(material==20.)albedo=mix(albedo,vec3(.85,.649,.405),.76*smoothstep(.08,.119,v));
   albedo=mix(albedo,vec3(1.,.735,.311),embroidery);
   albedo*=.568+.879*texture2D(linenMap,st*vec2(2.2,1.)).r;
   metal=embroidery*.61;
 }
 if(material==2.||material==3.||material==12.||material==13.){
   vec3 tex=texture2D(linenMap,st*vec2(3.1,2.27)).rgb;
   albedo*=.496+tex*vec3(.77,.872,.96);
 }
 if(material<.5&&dist<64.){
   vec2 wood=vec2(dot(place.xz,vec2(.31,.49)),place.y*.91+place.z*.166);
   vec3 tex=texture2D(woodMap,wood).rgb;
   albedo*=.431+tex*vec3(1.053,1.19,1.39);
 }
 if(material==5.){
   vec2 hide=vec2(place.x+.419*place.z,place.y+.669*place.z);
   vec3 variation=texture2D(detailMap,hide*.339).rgb;
   n=normalize(n+vec3(variation.rg-.5,0.)*.49);
   albedo*=.938+.159*noise(hide*13.)-.15*smoothstep(.3,1.1,origin.y+1.28-place.y);
 }
 if(material==14.){float burn=noise(place.xz*9.+place.y*6.-time*6.);if(burn<.27)discard;fire=.63+.37*burn;}
 if(dist<55.){
  vec2 buv=vec2(place.x+.36*place.z,place.y-.736*place.z);
  float detail=texture2D(detailMap,buv*.76).b;
  vec3 bump=texture2D(detailMap,buv*.42).rgb-.5;
  float reach=1.-smoothstep(10.,53.,dist);
  n=normalize(n+reach*.18*vec3(bump.xy,bump.r)*(.29+.71*step(4.5,material)));
  albedo*=1.+reach*(detail-.886)*.471;
  if(abs(material-2.)<.1||abs(material-3.)<.1)albedo*=1.+reach*.039*sin(st.x*1572.)*sin(st.y*1082.);
 }
 ao=.692+.308*smoothstep(0.,.411,place.y-origin.y);
 #endif
 float nl=dot(n,sun);
 float sh=shade(place,sat(nl));
 float lum=sh*max(0.,nl*.81+.19);
 vec3 hf=normalize(sun+V);
 float rim=pow(sat(1.-abs(dot(V,n))),3.);
 float spec=pow(sat(dot(n,hf)),mix(14.,73.,metal))*sh;
 vec3 sky=mix(vec3(.571,.573,.623),vec3(.664,.67,.683),mourning);
 vec3 direct=mix(vec3(.663,.517,.336),vec3(.539,.469,.369),mourning);
 sky=mix(sky,vec3(.205,.291,.419)+moon*vec3(.064,.079,.084),night);
 direct=mix(direct,vec3(.34,.454,.566)*(.16+.78*moon),night);
 vec3 c=albedo*(sky*(.743+.292*n.y)+direct*lum);
 #ifdef PERSON
 // A warm bounce from the field keeps faces legible against the bright sky.
 c+=albedo*(1.-night*.73)*(.084+.169*max(0.,dot(n,V)))*smoothstep(1.22,1.53,place.y-origin.y);
 #endif
 c*=ao;
 c+=direct*(.125+.19*metal)*rim*(.49+.51*lum);
 c+=vec3(1.,.849,.55)*spec*(.094+metal*.86)*(1.-night*.53);
 c+=metal*albedo*(.096+.164*abs(n.y))*ao*(1.-.77*night);
 if(metal>.1){
  vec3 refl=reflect(-V,n);
  float glint=.15+.19*smoothstep(-.19,.08,refl.y)-.17*smoothstep(.088,.58,refl.y);
  c+=metal*albedo*glint*vec3(1.,.89,.69)*(.8+.5*rim)*(1.-night*.6);
 }
 if(act>.5){
  vec2 f=mod(place.xz+vec2(22.24,24.),vec2(37.,43.))-vec2(18.5,21.5);
  vec3 dr=vec3(f.x,place.y-.981,f.y);
  c+=albedo*vec3(1.6,.645,.159)*(.9+.10*sin(time*14.+origin.x))*(.514+.486*max(dot(n,-normalize(dr)),0.))*(night+.12)/(1.+dot(dr,dr)*.212);
 }
 c=mix(c,vec3(1.3,.63+.31*noise(place.xz*2.+time),.123),fire);
 float fog=1.-exp(-dist*mix(.0094,.0171,night)*mix(1.,.316,smoothstep(4.,113.,cameraPosition.y)));
 float dust=exp(-max(0.,place.y-1.3)*.382)*smoothstep(4.,81.,dist)*(.211+.216*noise(place.xz*.061+time*.123));
 fog+=dust*(1.-fog)*(1.-smoothstep(9.,66.,cameraPosition.y));
 c=mix(c,haze(a),min(.996,fog));
 c+=mix(vec3(.244,.133,.05),vec3(.051,.091,.134),night)*pow(a,18.)*(.13+fog);
 gl_FragColor=vec4(grade(c),1.);
 #endif
}`

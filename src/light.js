import { actionPose, samplesPerPose } from './choreography.js'
import { clips, actionStart } from './rig.js'
export const shared = `
uniform vec4 hearths[4];uniform float advance,pressure,respite;uniform float time,age,act,night,mourning,lightPass,moon;
uniform vec3 sun;
uniform sampler2D detailMap,skinMap,skyMap,terrainMap,soilMap,printMap;
uniform sampler2D leaves,barkNormal,woodMap,linenMap,goodsMap,goodsNormal;
#ifdef ANIMAL
varying vec3 hidePos;
#endif
#ifdef HUMAN
uniform sampler2D facePaint,faceNormals,patina;
varying vec3 bind;
#endif
#ifdef SOIL
uniform sampler2D soleMap;
uniform vec3 soleArea;
#endif
uniform mat4 lightMatrix,broadMatrix;
uniform highp sampler2DShadow shadowMap,broadMap;
uniform vec2 mapScale;
varying vec3 place,N,base,origin;
varying vec2 st;
// Material IDs belong to a primitive. Perspective interpolation can turn
// five into 4.9999995 and drop the coat or cloth branch on individual pixels.
flat varying float material;
varying float seed,device;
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
#ifdef EXPRESSION
attribute vec3 blinkDelta,cheekDelta,mouthDelta;
#endif
attribute vec4 pigment,home,pose,tint;
#ifdef MOTION
attribute vec4 oldHome,oldAction;
uniform mat4 priorVP;
varying vec4 priorClip;
#endif
uniform highp sampler2D rigPoses;
#ifdef PERSON
attribute vec4 joints,weights,blendPose;
#ifdef PLAYER
uniform vec3 previousPose;
uniform vec3 stridePose;
#endif
mat4 bone(float f,float j){
 ivec2 p=ivec2(int(mod(f,4.))*64+int(j)*3,int(f*.25));
 vec4 a=texelFetch(rigPoses,p,0),b=texelFetch(rigPoses,p+ivec2(1,0),0),c=texelFetch(rigPoses,p+ivec2(2,0),0);
 return mat4(a.x,b.x,c.x,0.,a.y,b.y,c.y,0.,a.z,b.z,c.z,0.,a.w,b.w,c.w,1.);
}
// Mode 1 is distance-driven for walkers, including pre-existing marching
// columns whose last instance component holds an emblem rather than a clock.
float frameAt(float k,float t,float seed){
 if(k==1.)return ${clips.walk.first}.+floor(fract((t<0.?-t:time*.914)+seed)*${clips.walk.count}.);
 if(k<4.)return ${clips.stand.first}.+floor(fract(time/${clips.stand.seconds}+seed)*${clips.stand.count}.);
 if(k==4.||k==11.||k==10.)t=fract(time*(k==4.?.211:.313)+seed);
 return ${actionStart}.+(k-${actionPose.portrait}.)*${samplesPerPose}.+floor(sat(t)*${samplesPerPose - 1}.+.5);
}
mat4 skinPose(float f){
 mat4 m=weights.x*bone(f,joints.x);
 if(weights.y>0.)m+=weights.y*bone(f,joints.y);
 if(weights.z>0.)m+=weights.z*bone(f,joints.z);
 if(weights.w>0.)m+=weights.w*bone(f,joints.w);
 return m;
}
#endif
void main(){
 vec3 p=position,n=normal;
 st=uv;base=pigment.rgb;material=pigment.w;
 origin=home.xyz;seed=pose.y;device=tint.w;
 float tilt=pose.z,alive=1.-step(.1,abs(tilt)),phase=time+seed*22.,k=pose.w;
 // A synchronized roll to the edge of the field. World-space end points agree
 // with the obstacles when the conch sequence gives way to combat.
 if(k==3.&&act<.5&&abs(tilt)<.01){
   float roll=1.74*(1.-smoothstep(.46,4.05,age));
   origin.xz-=roll*vec2(.79728,-.60359);
   if(uv.x< -2.5){p.xy=rot(-roll/.676)*(p.xy-vec2(0.,.734))+vec2(0.,.734);n.xy=rot(-roll/.676)*n.xy;st.x+=4.;}
 }
 #ifdef HUMAN
 if(k==80.){
  float q=max(0.,advance-device),side=sign(home.x);
  float move=8.45*(1.-exp(-q*.156));
  float line=sin(q*.614+home.z*.097+home.x*.04);
  float surge=smoothstep(2.,9.,q)*(1.41*line+pressure*side*3.85+.57*sin(q*1.07+seed*2.));
  origin.x-=side*(move-surge);
  k=q>.0&&respite<.1?1.:0.;
  device=-max(.0001,fract(abs(move-surge)*.64855));
  float x=origin.x,z=origin.z;
  origin.y+=.29*(sin(.078*x)-sin(.078*home.x))*cos(.082*z)+.17*(cos(z*.123+x*.063)-cos(z*.123+home.x*.063));
 }
 bind=position;
 #endif
 #ifdef EXPRESSION
 if(alive>.5&&position.y>1.417&&position.z<.02){
   float u=mod(time+seed*7.71,3.56+2.13*seed);
   float blink=smoothstep(.0,.072,u)*(1.-smoothstep(.098,.222,u));
   float effort=(k==8.?1.:k==5.||k==6.||(k>=12.&&k<28.)?sin(3.14159*sat(device)):0.);
   p+=.0002*(blinkDelta*max(.21*effort,blink)+cheekDelta*(.035+.115*effort)+mouthDelta*(.043+.062*sin(3.4*phase)+effort*.71));
 }
 #endif
 if(k==2.){
   float rise=smoothstep(.17+seed*.49,.47+seed*.49,moon);
   tilt*=1.-rise;alive=rise;
 }

 if(material==2.||material==3.||material==12.||material>=20.)base*=tint.rgb;
 #ifdef HUMAN
 #ifndef PLAYER
 // Preserve each division's dye, with different natural fibres, metal and heights.
 float kit=floor(seed*6.);
 if(material==2.||material>=20.)base*=mix(vec3(.78,.74,.68),vec3(1.19,1.051,.97),kit*.2);
 if(material==1.||material==6.)base=mix(base,vec3(.529,.478,.396),.55*step(3.,kit));
 #endif
 #endif
 if(material==21.){
  float sway=sin(10.*uv.y+3.*time+3.*position.x+5.*uv.x);
  p.z+=uv.y*uv.y*(.086+.084*sway+.188*float(k==1.||k>=28.));
  p.x+=uv.y*uv.y*.067*sin(time*2.76+5.*uv.y);
 }

 if(material==3.||material==13.){
  float wave=uv.x*11.-time*4.4+seed*38.+2.*uv.y;
  p.z+=uv.x*(.33*sin(wave)+.123*sin(1.91*wave)+.38*sin(time*1.17+seed*101.));
  p.y+=uv.x*(.074*sin(wave)+.114*sin(1.3*wave+.47));
  p.x-=uv.x*.23*(.86+.68*cos(wave*.59));
  n.x+=uv.x*1.63*cos(wave);n.y+=uv.x*.43*cos(wave*1.6);
 }
 if(abs(material-10.)<.1&&p.y>1.385&&p.y<1.65&&p.z>-.04){
   float loose=(1.-smoothstep(1.392,1.629,p.y))*alive;
   p.x+=loose*.014*sin(phase*3.57+uv.y*3.+p.z*23.);
   p.z+=loose*(.014*sin(phase*4.63+uv.x*.61)+.068*float(k>=28.));
 }
 if(material==5.&&k<4.)base*=tint.rgb;
 if(material==7.)p.x+=.051*sin(time*1.81+p.x+p.z);
 if(material==9.)p.x+=uv.y*uv.y*.089*sin(time*2.43+home.x*.83+home.z*.25);
 if(material==14.){
  p.y*=.92+.122*sin(10.*time+position.x*11.+seed*6.);
  p.x+=uv.y*uv.y*(.17+.136*sin(8.*time+uv.y*4.+seed*35.));
 }
 #ifdef PERSON
 {
  float fallen=clamp(abs(tilt)*.63662,0.,1.);
  float landing=30.+floor(min(seed,.9999)*10.);
  mat4 m=skinPose(frameAt(fallen>0.?landing:k,fallen>0.?fallen:device,seed));
  #ifndef PLAYER
  if(blendPose.z>.001&&fallen<.01){
   mat4 old=skinPose(frameAt(blendPose.x,blendPose.y,seed));
   m=m*(1.-blendPose.z)+old*blendPose.z;
  }
  #endif
  #ifdef PLAYER
  if(previousPose.z>.001&&k!=4.){
    mat4 old=skinPose(frameAt(previousPose.x,previousPose.y,seed));
    m=m*(1.-previousPose.z)+old*previousPose.z;
  }
  // Keep moving through the upper-body action. Avoid reposing any carried prop.
  if(stridePose.y>.001&&position.y<1.03&&(joints.x==0.||joints.x>=11.)&&(k==7.||k==41.||k==42.||(k>=12.&&k<28.))){
    float w=stridePose.y*(1.-smoothstep(.58,1.02,position.y));
    m=m*(1.-w)+skinPose(frameAt(stridePose.z,stridePose.x,seed))*w;
  }
  #endif
  p=(m*vec4(p,1.)).xyz;n=mat3(m)*n;
  float drop=k==40.?1.:smoothstep(.21,.72,fallen);
  if(drop>.0&&(joints.x==7.||joints.x==10.)&&material==1.&&weights.x>.99){
    float side=sign(position.x);
    vec3 loose=position-vec3(side*.275,.906,-.03);
    if(side<0.){loose.xy=rot(-1.57)*loose.xy;n.xy=rot(-1.57)*normal.xy;}
    else{loose.yz=rot(1.01)*loose.yz;n.yz=rot(1.01)*normal.yz;}
    loose.xz=rot(seed*8.)*loose.xz;
    loose+=vec3(side*(.599+.19*seed),side<0.?.086:.049,.4*seed-.2);
    p=mix(p,loose,drop);
    if(k==40.)p=vec3(.19,1.44,-.15);
  }
  if(fallen>.61)p.y=max(-.009,p.y);
  if(k==3.)p.y+=.009*sin(3.*time+seed)*smoothstep(.73,1.,position.y);
  // Animate the cord's centre in the opposite wrist frame until release.
  if(material==8.5 && k>=12. && k<=24. && mod(k,4.)==0. && st.x>.5){
     float weight=smoothstep(.075,.362,device)*(1.-smoothstep(.505,.55,device));
     vec3 anchor=(bone(frameAt(k,device,seed),7.)*vec4(-.223,.818,-.137,1.)).xyz;
     p=mix(p,anchor+(p-(m*vec4(.231,.806,.202,1.)).xyz),weight);
  }
 }
 #endif
 #ifdef HUMAN
 #ifndef PERSON
 if(alive<.99){
  float s=seed*20.,f=clamp(abs(tilt)*.63662,0.,1.),side=sign(p.x);
  float limb=1.-smoothstep(.17,.81,p.y);
  vec3 rest=vec3(p.x+limb*.238*side+.116*sin(s+p.y*3.),.134+p.z*(seed>.48?1.:-1.)+.061*limb,.931-p.y);
  rest.y=max(.034,rest.y);
  if(material==1.&&abs(p.x)>.21){rest.x+=side*.28;rest.y=.061+.33*p.z;}
  p=mix(p,rest,f);n.yz=rot(1.57*f)*n.yz;
 }
 if(alive>.5){
 p.x+=p.y*.014*sin(phase*2.);
 if(k>=5.&&k<=7.){p.z-=.193*smoothstep(.91,1.4,p.y);p.x+=.085*sin(phase*5.)*p.y;}
 if(k==1.){float a=sin(phase*5.87)*sign(p.x);p.z+=.334*a*(1.-smoothstep(.0,.8,p.y));p.y+=.043*abs(a);}
 }
 #endif
 #endif
 #ifdef ANIMAL
 hidePos=position;
 if(alive>.5){
  float fore=smoothstep(-.07,.27,p.x);
  float breathe=sin(phase*1.49);
  float stride=k==3.&&act<.5?smoothstep(.28,1.,age)*(1.-smoothstep(3.38,4.14,age)):0.;
  float legphase=age*5.12+3.14159*step(.0,p.z)+fore*1.68+seed*1.2;
  float lift=sin(legphase);
  float beat=(.026*sin(phase*.84)+stride*.05*sin(age*10.24))*smoothstep(.5,1.64,p.x);
  p.y+=beat+.008*breathe*smoothstep(.36,1.3,p.y);
  p.z*=1.+.014*breathe*(1.-fore)*smoothstep(.52,1.1,p.y);
  #ifndef BIG
  // Swing the upper limb about the shoulder or haunch and flex the
  // lower leg at the carpus or hock, with a four-beat walking cycle.
  float s=sign(p.z),swing=max(0.,lift);
  float limb=(1.-smoothstep(.86,1.34,p.y))*smoothstep(-1.03,-.86,p.x);
  vec2 pivot=vec2(mix(-.59,.44,fore),1.08);
  vec2 knee=mix(vec2(-.758+s*.089,.523),vec2(.437-s*.089,.465),fore);
  float idle=.026*max(0.,sin(phase*.48+fore*2.31+s))*(1.-stride);
  float fold=stride*limb*swing*(.57-1.36*fore)*(1.-smoothstep(knee.y-.17,knee.y+.16,p.y));
  mat2 joint=rot(fold);
  p.xy=knee+joint*(p.xy-knee);n.xy=joint*n.xy;
  joint=rot(limb*(stride*(-.217*cos(legphase)-.096*swing*(1.-2.*fore))+idle));
  p.xy=pivot+joint*(p.xy-pivot);n.xy=joint*n.xy;
  p.y+=limb*stride*.083*swing;
  p.y=max(.002,p.y);
  float ear=smoothstep(2.015,2.154,p.y)*smoothstep(.53,.8,p.x);
  p.z+=ear*s*.056*sin(phase*3.1+s);
  if(material==6.)p.z+=.017*sin(phase*2.47+9.*p.x)*st.y*smoothstep(1.45,1.92,p.y);
  if(material==12.)p.z+=.019*s*sin(phase*3.3+3.*p.x)*smoothstep(.08,.32,abs(p.z));
  p.z+=.041*sin(phase*1.65)*smoothstep(.67,1.05,p.x);
  #endif
  #ifdef BIG
  // Keep tusks independent from the two flexing sections of the trunk.
  float trunk=material==5.?smoothstep(1.93,2.37,p.x)*(1.-smoothstep(.28,.49,abs(p.z))):0.;
  mat2 joint=rot(.18*sin(phase*1.26)*trunk*(1.-smoothstep(.49,1.24,p.y)));
  vec2 hinge=vec2(2.49,.86);
  p.zy=vec2(0.,hinge.y)+joint*(p.zy-vec2(0.,hinge.y));n.zy=joint*n.zy;
  joint=rot(.12*sin(phase*.76+1.8)*trunk*(1.-smoothstep(1.04,2.31,p.y)));
  p.xy=vec2(2.37,1.97)+joint*(p.xy-vec2(2.37,1.97));n.xy=joint*n.xy;
  p.y=max(.005,p.y);
  p.z+=smoothstep(1.67,2.1,-p.x)*sin(phase*1.15+.5*p.y)*.191;
  if(material==12.)p.z+=sign(p.z)*.023*sin(phase*2.21+st.x*9.)*(1.-smoothstep(1.56,2.4,p.y));
  float ear=smoothstep(.55,.89,abs(p.z))*smoothstep(.61,1.44,p.x)*smoothstep(1.64,2.1,p.y);
  p.x+=.24*ear*sin(phase*1.65+2.*p.y);
  #else
  p.z+=smoothstep(.8,1.3,-p.x)*.113*sin(phase*1.4+p.y);
  #endif
 }
 #endif
 #ifndef HUMAN
 if(abs(tilt)>.001){
  p.yz=rot(tilt)*p.yz;n.yz=rot(tilt)*n.yz;
 }
 #endif
 p.xz=rot(home.w)*p.xz;n.xz=rot(home.w)*n.xz;
 place=p*pose.x+origin;N=n;
 #ifdef MOTION
 vec3 last=position;
 #ifdef PERSON
 float lastFall=abs(oldAction.z)*.63662;
 last=(skinPose(frameAt(lastFall>.0?(30.+floor(min(seed,.9999)*10.)):oldAction.x,lastFall>.0?lastFall:oldAction.y,seed))*vec4(last,1.)).xyz;
 #endif
 last.xz=rot(oldHome.w)*last.xz;
 priorClip=priorVP*vec4(oldHome.xyz+last*pose.x,1.);
 #endif
 base=max(base,vec3(0.));base=base*(.015+base*(.684+.301*base));
 gl_Position=projectionMatrix*viewMatrix*vec4(place,1.);
}`
export const motionFragment = `varying vec4 priorClip;
uniform vec2 motionSize;
void main(){
 if(gl_FragCoord.w<.03333||priorClip.w<=0.)discard;
 vec2 delta=gl_FragCoord.xy/motionSize-(priorClip.xy/priorClip.w*.5+.5);
 gl_FragColor=vec4(delta,gl_FragCoord.w,priorClip.w);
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
 vec3 horizon=mix(vec3(.89,.653,.442),vec3(.614,.531,.473),mourning);
 horizon=mix(horizon,vec3(.158,.244,.317)+moon*vec3(.06,.093,.104),night);
 return horizon*horizon*(1.-.4*mourning)+(1.-mourning*.36)*pow(forward,5.)*mix(vec3(.24,.192,.13),vec3(.085,.104,.115),night);
}
vec3 grade(vec3 c){
 c*=mix(vec3(1.),vec3(.784,.821,.914),mourning);
 c=mix(c,vec3(dot(c,vec3(.27,.64,.09))),.27*mourning);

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
 if(mourning>0.){
 float bank=noise(uv*vec2(21.,46.)+vec2(-time*.004,.0))*.42+.58*noise(uv*vec2(54.,136.));
 vec3 ashSky=mix(vec3(.347,.221,.132),vec3(.071,.091,.143),smoothstep(.018,.39,h));
 dusk=mix(dusk,ashSky*(.61+.69*bank)+.151*photo,mourning);
 dusk=mix(dusk,photo*vec3(.496,.514,.575),mourning*.91);
 }
 if(night>0.){
 vec3 deep=vec3(.017,.035,.082)+vec3(.116,.196,.327)*pow(photo.r,2.);
 float star=hash(floor(uv*vec2(4500.,2450.)));
 deep+=vec3(.43)*step(.9993,star)*smoothstep(.08,.31,h);
 dusk=mix(dusk,deep,night);
 }
 vec3 c=mix(haze(a),dusk,smoothstep(-.04,.325,h));
 float glow=exp(-r*6.)*.35+exp(-r*26.)*.48;
 c+=mix(vec3(.664,.383,.157),vec3(.365,.427,.471),night)*glow*(1.-.73*mourning);
 float disk=(1.-smoothstep(.0187,.0208,r))*smoothstep(-.026,.018,d.y);
 if(disk>0.)c=mix(c,mix(mix(vec3(16.,12.,6.),vec3(1.49,.708,.296),mourning),vec3(1.7,1.82,1.95)*(.91+.115*noise(uv*780.)),night),disk);
 gl_FragColor=vec4(grade(c),1.);
}`
export const frag =
  shared +
  air +
  `
vec3 mapped(vec3 n,vec2 uv,vec2 delta){
 vec3 a=cross(dFdy(place),n), b=cross(n,dFdx(place));
 vec2 x=dFdx(uv),y=dFdy(uv);
 vec3 T=a*x.x+b*y.x,B=a*x.y+b*y.y;
 // Subpixel and edge-on triangles can have a singular UV frame. A
 // non-finite normal here would contaminate adjacent HDR samples.
 float basis=max(dot(T,T),dot(B,B));
 if(!(basis>1.e-20&&basis<1.e20))return n;
 vec3 bumped=n+(T*delta.x+B*delta.y)*inversesqrt(basis);
 float length2=dot(bumped,bumped);
 return length2>1.e-10&&length2<1.e10?bumped*inversesqrt(length2):n;
}
float filtered(highp sampler2DShadow atlas,mat4 projection,vec3 p,float nl){
 vec3 uv=(projection*vec4(p,1.)).xyz*.5+.5;
 float border=max(abs(uv.x-.5),abs(uv.y-.5));
 if(border>=.5||uv.z<0.||uv.z>1.)return 1.;
 vec2 stepUV=1./vec2(textureSize(atlas,0));
 uv.z-=.00012+(.00042*(1.-nl))/max(nl,.19);
 // Regroup the 3x3 linear comparison taps into four weighted bilinear
 // samples. The texel weights along either axis are (1-f, 1, 1, f)/3.
 vec2 f=fract(uv.xy/stepUV-.5);
 vec2 center=uv.xy-f*stepUV;
 vec2 lo=center-stepUV*(1.-f)/(2.-f),hi=center+stepUV*(1.+f/(1.+f));
 vec2 w=(1.+f)/3.;
 float row0=mix(texture(atlas,vec3(lo,uv.z)),texture(atlas,vec3(hi.x,lo.y,uv.z)),w.x);
 float row1=mix(texture(atlas,vec3(lo.x,hi.y,uv.z)),texture(atlas,vec3(hi,uv.z)),w.x);
 return mix(mix(row0,row1,w.y),1.,smoothstep(.425,.498,border));
}
float shade(vec3 p,float nl){
 float local=filtered(shadowMap,lightMatrix,p,nl);
 if(local<=0.)return 0.;
 return min(local,filtered(broadMap,broadMatrix,p,nl));
}
float segment(vec2 p,vec2 a,vec2 b){vec2 d=b-a;return length(p-a-d*sat(dot(p-a,d)/dot(d,d)));}
float motif(vec2 uv,float code){
 vec2 z=(uv-vec2(.434,.5))*vec2(1.6,1.);
 float a=atan(z.y,z.x),r=length(z),k=5.+mod(code,7.);
 float petal=abs(r-.199-(.052+.016*mod(floor(code/7.),3.))*cos(a*k+code*.28));
 float mark=min(abs(r-.094),abs(r-.309));
 if(code>=7.&&code<18.)mark=min(mark,abs(abs(z.x)+abs(z.y)-.357));
 if(code>=14.&&code<18.)petal=min(petal,abs(length(z*vec2(1.,1.61))-.206));
 float border=min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));
 float line=min(min(petal,mark),min(abs(border-.054),abs(border-.079)));
 // The great ape on the chariot standard, in profile, tail curling overhead.
 if(abs(code-38.)<.01){
   vec2 p=z*3.43;
   float tail=abs(length((p-vec2(-.29,.21))*vec2(1.,.84))-.521);
   tail=max(tail,min(p.x+.147,.31-p.y));
   float torso=length((p-vec2(.03,-.021))*vec2(1.17,.78))-.216;
   float head=min(length(p-vec2(.139,.324))-.157,length(p-vec2(.277,.294))-.085);
   float leg=min(segment(p,vec2(0.,-.21),vec2(.29,-.263)),segment(p,vec2(.29,-.263),vec2(.066,-.464)));
   float arm=min(segment(p,vec2(.135,.13),vec2(.327,.01)),segment(p,vec2(.327,.01),vec2(.501,.193)));
   float symbol=min(min(torso,head),min(tail-.047,min(arm-.057,leg-.086)));
   return max(1.-smoothstep(-.012,.024,symbol),1.-smoothstep(.004,.011,abs(border-.054)));
 }
 return max(1.-smoothstep(.005,.016,line),1.-smoothstep(.04,.061,r));
}
void main(){
 #ifdef SHADOW
 #ifdef LEAVES
 if(material==7.&&texture2D(leaves,st).a<.49)discard;
 #endif
 gl_FragColor=vec4(1.);return;
 #else
 vec3 V=cameraPosition-place;
 float dist=max(.01,length(V));V/=dist;
 #ifdef NEAR_FADE
 // The camera can pass through a dense group. Dissolve only very near
 // intervening figures, leaving the player opaque and their shadows intact.
 float inFront=smoothstep(.62,1.76,length(cameraPosition-origin-vec3(0.,1.38,0.)));
 if(inFront<.998 && hash(floor(gl_FragCoord.xy))>inFront)discard;
 #endif
 float a=max(0.,dot(-V,sun));
 vec3 n=dot(N,N)>.000001?normalize(N):vec3(0.,1.,0.),albedo=base;
 if(!gl_FrontFacing)n=-n;
 float metal=0.,ao=1.,wet=0.,fire=0.;
 #ifdef EXPRESSION
 if(material>10.04&&material<10.08&&dist<3.){
  float lock=st.x*32.+sin(st.y*7.+seed*8.)*.52;
  float fibre=hash(vec2(floor(lock),seed));
  float margin=abs(2.*st.x-1.);
  float edge=smoothstep(.58,1.,margin)*.65+smoothstep(.44,1.,st.y)*.79;
  if(fibre<edge*(1.-smoothstep(2.3,3.,dist)))discard;
  albedo*=.9+.34*fibre;
 }
 #endif
 #ifdef SOIL
 vec2 p=place.xz;
 float bands=noise(p*.056)*.65+noise(p*.244)*.24+noise(p*.737)*.11;
 float track=abs(p.x-.037*p.y-1.14*sin(.053*p.y));
 float path=1.-smoothstep(1.68,2.73,track+.232*noise(p*3.));
 float rut=1.-smoothstep(.04,.117,abs(track-.908+noise(p*.29)*.069));
 vec3 soil=texture2D(terrainMap,p*.154).rgb;
 vec3 grain=texture2D(soilMap,rot(.732)*p*.099).rgb;
 vec3 nor=texture2D(detailMap,p*.154).rgb*2.-1.;
 n=mapped(n,p*.154,nor.xy*(.68-.27*path));
 albedo=mix(soil*vec3(1.31,1.43,1.42),grain*vec3(.92,.823,.683),.139+.493*path);
 albedo*=vec3(.91,.834,.762)*(.649+.599*bands)*(1.-.27*rut);
 float soot=smoothstep(.467,.788,bands)*min(1.,act)*.63;
 albedo=mix(albedo,vec3(.042,.032,.025),soot);
 vec2 u=(p+vec2(256.))*(1./512.);
 if(max(abs(p.x),abs(p.y))<255.)ao=texture2D(printMap,u).r;
 vec2 local=(p-soleArea.xy)*soleArea.z;
 if(min(local.x,local.y)>0.&&max(local.x,local.y)<1.)ao*=texture2D(soleMap,local).r;
 albedo*=.935+.156*texture2D(terrainMap,p*1.418).r;
 #else
 if(material>.5&&material<1.5)metal=1.;
 if(abs(material-4.)<.1){
  albedo*=texture2D(skinMap,st).rgb;
  albedo*=vec3(1.059,.971,.916);
 }
// Local coordinates keep surface relief locked to the skin and armour.
#ifdef PERSON
if(abs(material-4.)<.1){
  vec2 q=vec2(fract(st.x*3.),st.y),m=(q-vec2(.70,.31))/vec2(.28,.36);
  float facial=smoothstep(0.,.157,min(min(m.x,m.y),min(1.-m.x,1.-m.y)));
  vec2 sn=texture2D(faceNormals,m).rg*2.-1.;
  n=mapped(n,m,sn*facial*.98);
  vec3 tint=texture2D(facePaint,m).rgb;
  albedo=mix(albedo,tint*vec3(.94,1.02,1.08)*base,facial*(fract(st.x)>.666?.68:.625));
  albedo*=vec3(1.055,1.07,1.09)*(.944+.127*fract(8.321*seed));
  float role=floor(st.x);
  float pores=hash(floor(q*8192.))-.5;
  float micro=1.-smoothstep(.0002,.0015,length(fwidth(q)));
  albedo*=1.+pores*.14*micro;
  // Redness on the alae of the nose, lips, ears and lower eyelids.
  vec3 face=vec3(abs(bind.x),bind.yz);
  float eyeSocket=1.-smoothstep(.49,1.19,length((face.xy-vec2(.029,1.601))*vec2(39.,78.)));
  float lipLine=length((face.xy-vec2(0.,1.535))*vec2(41.,106.));
  float warm=max(1.-smoothstep(.6,1.31,lipLine),smoothstep(.128,.143,-face.z));
  float skinZone=smoothstep(1.467,1.512,face.y)*smoothstep(.05,.1,-face.z);
  albedo*=mix(vec3(1.),vec3(1.065,.86,.85),skinZone*(.56*warm+.24*eyeSocket));
  albedo*=1.-skinZone*.24*eyeSocket;
  // Sparse pigment and fine creases. Fade sub-pixel folds into the skin.
  float ageTone=role==3.?1.:role==2.?.72:role==4.?.41:.27;
  float cheek=smoothstep(.014,.036,face.x)*(1.-smoothstep(.042,.068,face.x));
  float motes=noise(face.xy*977.+seed*101.);
  float mottle=noise(face.xy*124.+face.z*57.)-.5;
  float line=face.y-1.592+.003*cos(face.x*95.)+.012*(face.x-.035);
  float crease=exp(-abs(line+.00056*mottle)*1320.)+.51*exp(-abs(line+.0024)*1060.);
  float fold=abs(face.x-.0175-.366*(1.568-face.y)+.001*sin(face.y*212.));
  float smile=exp(-fold*710.)*(1.-smoothstep(.004,.022,abs(face.y-1.556)));
  albedo*=1.+skinZone*(mottle*.096*cheek-(.10+.18*ageTone)*micro*(cheek*crease+smile+.61*cheek*smoothstep(.824,.93,motes)));
  float stubble=hash(floor(vec2(face.x-face.z*.6,face.y)*2110.));
  n=mapped(n,q,vec2(pores,stubble-.5)*micro*.18);
  wet=(.056+.065*warm+.039*eyeSocket)*skinZone*pow(sat(dot(n,normalize(V+vec3(-.27,.62,.31)))),66.);
  float t=(abs(q.y-.4831)-.0136)/.044;
  float b=sat(t);
  float curve=.822-.005*sin(3.14159*b)+.005*b*b*b;
  float distB=abs(q.x-curve)/mix(.0049,.0015,b*b);
  float hairs=hash(floor(vec2(q.y*sign(q.y-.4831)*.9+q.x*1.9,q.x*.5)*1930.));
  float brow=(1.-smoothstep(.45,1.1,distB))*smoothstep(-.05,.1,t)*(1.-smoothstep(.87,1.08,t));
  albedo=mix(albedo,vec3(.098,.061,.05),brow*(.51+.46*hairs));
  float temple=1.-smoothstep(.019,.034,length((q-vec2(.831,.4831))*vec2(2.6,.53)));
  albedo*=1.-.173*temple;
  if(role>0.&&bind.y>1.421&&bind.y<1.625&&bind.z<0.){
    float x=abs(bind.x);
    float along=x/.073;
    float grain=hash(floor(q*vec2(5510.,3740.)));
    float bound=1.517+.069*along*along+.003*sin(x*182.);
    float lower=(1.-smoothstep(bound-.005,bound+.013,bind.y+.009*grain));
    float lip=1.-smoothstep(.003,.009,abs(bind.y-1.546+.009*pow(sat(x/.033),2.)));
    lip*=1.-smoothstep(.027,.039,x);
    float hair=role==2.||role==3.?sat(lower+lip):role==4.?.92*lip:.19*sat(lower+lip);
    if(role==4.)hair+=.33*lower;
    vec3 under=role==3.?vec3(.172,.133,.114):vec3(.087,.056,.046);
    float roots=smoothstep(.016,.065,-bind.z)*smoothstep(1.432,1.491,bind.y)*(1.-smoothstep(1.584,1.619,bind.y));
    float fiber=sin(1622.*(x+.54*bind.z)+4.*sin(124.*bind.y))*.5+.5;
    hair=clamp(hair*roots,0.,1.);
    albedo=mix(albedo,under*(.61+.62*grain+.33*fiber),hair*.94);
    n=mapped(n,bind.xy,vec2(fiber-.5,grain-.5)*hair*.25);
  }
  // Soft shadows under the band, at the temples and along the cheekbones.
  float band=smoothstep(1.625,1.665,bind.y)*facial;
  albedo*=1.-.45*band;
  // Vermilion with a broken edge, following the moving forehead.
  if(bind.z<-.09&&bind.y>1.62){
   vec2 r=(bind.xy-vec2(0.,1.639))*vec2(255.,85.);
   float paint=1.-smoothstep(.65,.97,length(r)+pores*.19);
   albedo=mix(albedo,vec3(.62,.12,.047)*(.9+pores*.35),paint*.91);
  }
}
if(abs(material-8.)<.1){
 vec2 eye=st*vec2(.985,.872);
 // Tiny binocular saccades and a soft upper-lid shadow.
 float look=time*.39+seed*2.;
 float beat=floor(look);
 eye.y+=.083+.018*sin(beat*1.7);
 eye.x+=.049*mix(sin(beat*7.),sin((beat+1.)*7.),smoothstep(.94,.994,fract(look)))+sign(bind.x)*.027;
 float radius=length(eye),phi=atan(eye.y,eye.x);
 float fiber=.59+.31*sin(phi*67.+2.6*sin(phi*11.)+radius*23.)+.1*sin(phi*24.);
 vec3 iris=mix(vec3(.04,.021,.012),vec3(.39,.187,.077),fiber*smoothstep(.1,.33,radius));
 iris*=1.-.7*smoothstep(.268,.34,radius);
 iris=mix(vec3(.024,.017,.016),iris,smoothstep(.117,.139,radius));
 albedo=mix(iris,mix(vec3(.72,.652,.571),vec3(.43,.243,.159),smoothstep(.42,.86,radius)),smoothstep(.353,.375,radius));
 float corner=smoothstep(.445,.78,abs(st.x));
 albedo*=mix(vec3(1.),vec3(.75,.323,.24),corner);
 albedo*=.795-.51*smoothstep(-.2,.27,st.y);
 vec3 glint=normalize(V+normalize(mix(sun,vec3(-.583,.41,.71),.77)));
 wet=.62*pow(sat(dot(n,glint)),397.);
 wet+=.56*(1.-smoothstep(.018,.061,length(eye-vec2(.109,.082))))+.19*(1.-smoothstep(.011,.035,length(eye+vec2(.123,.071))));
}
if(abs(material-8.25)<.04){
  wet=.128*pow(sat(dot(V,n)),3.)+.094*sin(3.14159265*st.y)*sin(3.14159265*st.x);
  albedo*=.64;
}
if(abs(material-10.)<.1){
 float x=st.x+.029*sin(st.y*11.+st.x*3.);
 float strand=sin(133.*x+1.8*sin(st.y*9.))+sin(79.*x+.3*st.y);
 float crisp=1.-smoothstep(.023,.154,fwidth(x));
 n=mapped(n,st,vec2(strand*.19*crisp,0.));
 albedo*=.87+.22*strand*crisp+.21*sin(22.*x);
}
if(abs(material-11.)<.1){
 metal=.39;
 wet=.91*pow(max(dot(n,normalize(V+vec3(.48,.71,.12))),0.),89.);
}
#endif
#ifdef HUMAN
if(abs(material-1.)<.12||abs(material-6.)<.12||abs(material-15.)<.1){
   metal=1.;
   vec2 at=vec2(bind.x+bind.z*.746,bind.y-bind.z*.31);
   vec3 brass=texture2D(patina,at*vec2(2.75,10.4)).rgb-.5;
   n=mapped(n,at*vec2(2.75,10.4),.42*brass.xy);
   albedo*=.944+.403*brass.z;
   #ifdef PERSON
   if(abs(material-6.)<.1){
     vec2 p=vec2(st.x*22.,st.y*2.);
     vec2 d=fract(p)-.5;
     float r=length(d);
     float arc=abs(r-.284-.089*cos(atan(d.y,d.x)*5.));
     float ink=1.-smoothstep(.018,.062,min(arc,abs(r-.115)));
     float trim=1.-smoothstep(.011,.042,abs(abs(st.y-.5)-.429));
     float close=1.-smoothstep(.118,.52,length(fwidth(p)));
     albedo=mix(albedo,vec3(.967,.678,.316),close*max(ink,trim)*.74);
     n=mapped(n,st,d*ink*close*.51);
   }
   if(abs(material-15.)<.1){
    vec2 cell=vec2(st.x+.5*mod(floor(st.y),2.),st.y);
    vec2 r=fract(cell)-.5;
    float wear=hash(floor(cell));
    float bevel=min(.5-abs(r.x),min(.51-r.y,.5+r.y-.54*r.x*r.x));
    float filterWidth=clamp(length(fwidth(st))*.36,.016,.25);
    float dark=1.-smoothstep(-.03,filterWidth,bevel);
    float edge=1.-smoothstep(.009,.021+filterWidth,abs(bevel-.068));
    float rivet=length(r-vec2(0.,.215));
    float pin=1.-smoothstep(.047,.068+filterWidth,rivet);
    float sharp=1.-smoothstep(.14,.65,filterWidth*3.);
    float tongue=1.-smoothstep(.011,.034+filterWidth,abs(length(r*vec2(1.,.8))-.245));
    albedo*=.98+.21*wear-.23*(r.y+.5);
    albedo=mix(albedo,vec3(.856,.595,.263),max(pin,max(edge*.82,tongue*.33))*sharp);
    albedo*=1.-dark*.67*sharp;
    n=mapped(n,st,sharp*(vec2(r.x*.56,-.21)+edge*vec2(r.x,r.y)*1.1+pin*(r-vec2(0.,.215))*8.));
    metal*=.67+.21*wear+.12*edge;
   }
   #endif
 }
#endif
 if(abs(material-3.)<.1||abs(material-12.)<.1){
   #if defined(ANIMAL) && !defined(BIG)
   // Dye the caparison separately from the grey coat. Woven gold piping
   // follows the actual hem, with a second row of lozenges inside it.
   float hem=min(min(st.x,1.-st.x),min(st.y,1.-st.y)*1.86);
   float width=max(.002,fwidth(hem));
   float piping=1.-smoothstep(.004,.006+width,min(abs(hem-.025),abs(hem-.094)));
   vec2 loom=st*vec2(16.,30.);
   float diamond=abs(dot(abs(fract(loom)-.5),vec2(1.))-.344);
   float stitch=(1.-smoothstep(.032,.066+fwidth(diamond),diamond))*(1.-smoothstep(.18,.65,length(fwidth(loom))));
   albedo*=mix(vec3(.294,.023,.015),vec3(.048,.098,.121),step(.71,seed));
   albedo*=.93+.13*sin(st.x*51.3+sin(st.y*8.));
   float m=max(piping,stitch*(1.-smoothstep(.07,.09,hem))*.85);
   #else
   float m=motif(st,device);
   #endif
  albedo=mix(albedo,vec3(1.,.783,.346),m);
  metal=m*.468;
 }
 #ifdef LEAVES
 if(abs(material-7.)<.1){
   vec4 tex=texture2D(leaves,st);
   if(tex.a<.397)discard;
   vec3 norm=texture2D(barkNormal,st).xyz*2.-1.;
   n=mapped(n,st,norm.xy*.76);
   albedo=tex.rgb*vec3(1.28,.968,.71);
 }
 #endif
 if(abs(material-19.25)<.02){
   vec2 uv=st*vec2(5.,.5);
   vec3 thread=texture2D(linenMap,uv).rgb;
   float fold=sin(11.*st.y+1.9*sin(st.x*29.));
   albedo*=(.56+.76*thread)*(.99+.067*fold);
   n=mapped(n,uv,(thread.rg-.5)*.3+vec2(0.,.054*fold));
 }
 if(material>15.1&&material<19.1){
   albedo=texture2D(goodsMap,st).rgb;
   n=mapped(n,st,(texture2D(goodsNormal,st).rg-.5)*.88);
   metal=1.-step(.2,abs(material-18.));
 }
 if(material>19.5){
   float border=min(st.y,1.-st.y);
   float v=material>=21.?min(st.x,1.-st.x)*.41:border;
   vec2 weave=st*(material>=21.?vec2(3.,23.):vec2(44.,14.));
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
   #ifdef ANIMAL
   vec3 animal=hidePos;
   #else
   vec3 animal=place-origin;
   #endif
   vec2 hide=vec2(animal.x+.419*animal.z,animal.y+.669*animal.z);
   #ifdef BIG
   float crease=noise(hide*34.+noise(hide*12.)*.75);
   float cheek=smoothstep(.98,1.77,animal.x)*(1.-smoothstep(2.68,2.93,animal.y));
   float folds=sin(hide.y*108.+sin(hide.x*13.)*2.+3.*crease);
   float fade=1.-smoothstep(.012,.036,length(fwidth(hide)));
   albedo*=(.836+.21*crease)*(1.+.121*folds*fade);
   albedo*=mix(vec3(1.),vec3(1.37,1.02,.949),cheek*smoothstep(.56,.83,crease));
   n=mapped(n,hide,vec2(crease-.5,noise(hide.yx*61.)-.5+folds*.59*fade)*.43);
   #elif defined(ANIMAL)
   float shoulder=length((animal.xy-vec2(.421,1.19))*vec2(1.,.51));
   float haunch=length((animal.xy-vec2(-.564,1.12))*vec2(1.,.62));
   float ridge=min(abs(shoulder-.213),abs(haunch-.248));
   float coat=noise(hide*vec2(38.,287.))-.5;
   float velvet=1.-smoothstep(.002,.016,length(fwidth(hide)));
   float coronet=1.-smoothstep(.11,.139,animal.y);
   // Local-space coat. Warm hair catches the sky along the back, with
   // cooler grey in the hollows and under the jaw. Never paint in a light direction.
   float socket=length((animal.xy-vec2(1.08,1.844))*vec2(1.,1.42));
   float grey=smoothstep(1.097,1.367,animal.x);
   float flank=smoothstep(.84,1.67,animal.y);
   float leg=1.-smoothstep(.16,.83,animal.y);
   float dapples=noise(hide*18.)*.68+.32*noise(hide*39.);
   albedo*=mix(vec3(.57,.613,.686),vec3(1.024,1.014,.989),flank);
   albedo*=1.+.21*coat*velvet-.16*exp(-ridge*38.)+.235*(dapples-.5);
   albedo*=1.-.66*(1.-smoothstep(.037,.123,socket));
   albedo*=1.-leg*(.58+.21*dapples);
   albedo=mix(albedo,vec3(.068,.047,.044),grey*.921);
   albedo=mix(albedo,vec3(.054,.038,.032),coronet*.947);
   float nostril=length((animal.xy-vec2(1.333,1.598))*vec2(1.,1.56));
   albedo*=1.-.89*(1.-smoothstep(.02,.047,nostril));
   n=mapped(n,hide,vec2(.021,.14)*coat*velvet);
   #endif
   vec3 variation=texture2D(detailMap,hide*.339).rgb;
   n=mapped(n,hide*.339,(variation.rg-.5)*.49);
   albedo*=.938+.159*noise(hide*13.)-.15*smoothstep(.3,1.1,origin.y+1.28-place.y);
 }
 #if defined(ANIMAL) && !defined(BIG)
 if(material==6.){
   float flow=st.x*21.+.22*sin(st.y*6.);
   float strands=sin(flow)*(.5+.5*cos(flow*2.47));
   albedo*=.946+.32*strands*(1.-smoothstep(.22,1.74,fwidth(flow)));
 }
 #endif
 #ifdef FLAMES
 if(material==14.){
   float up=st.y;
   vec2 q=vec2(st.x*4.+seed*19.,up*4.-time*3.3);
   float flicker=noise(q)*.6+noise(q*1.92)*.4;
   float burn=1.-abs(2.*st.x-1.+.33*sin(9.*up-time*7.+seed*17.))-.76*up+flicker-.49;
   if(burn<.125)discard;
   fire=.29+.71*smoothstep(.124,.79,burn);
   albedo=vec3(.717,.12,.027);
 }
 #endif
 #ifndef HUMAN
 if(dist<55.){
  vec2 buv=vec2(place.x+.36*place.z,place.y-.736*place.z);
  float detail=texture2D(detailMap,buv*.76).b;
  vec3 bump=texture2D(detailMap,buv*.42).rgb-.5;
  float reach=1.-smoothstep(10.,53.,dist);
  n=mapped(n,buv*.42,reach*.18*bump.xy*(.29+.71*step(4.5,material)));
  albedo*=1.+reach*(detail-.886)*.471;
  if(abs(material-2.)<.1||abs(material-3.)<.1)albedo*=1.+reach*.039*sin(st.x*1572.)*sin(st.y*1082.);
 }
 #endif
 #ifdef EXPRESSION
 // Dust settles in raised seams and ash catches on upturned surfaces. Sample
 // in bind space so marks follow the armour even through a weapon swing.
 if(act>.5 && (metal>.5||material==2.||material==4.||material>=19.25)){
   vec2 at=vec2(bind.x+.614*bind.z,bind.y-.43*bind.z)+vec2(seed*12.,seed);
   float grains=texture2D(detailMap,at*1.74).r;
   float patinaMask=noise(7.1*at+.92*grains)*.68+grains*.32;
   float low=1.-smoothstep(.076,.57,bind.y);
   float soot=(.27+.38*mourning)*smoothstep(.44,.81,patinaMask+.12*n.y+.21*low);
   soot*=1.-.62*smoothstep(1.38,1.56,bind.y);
   metal*=1.-soot;
   albedo=mix(albedo,vec3(.189,.129,.096)*(.68+.68*grains),soot);
 }
 #endif
 ao=.692+.308*smoothstep(0.,.411,place.y-origin.y);
 #endif
 float nl=dot(n,sun);
 float sh=shade(place,sat(nl));
 float lum=sh*max(0.,nl*.81+.19);
 vec3 hf=normalize(sun+V);
 float rim=pow(sat(1.-abs(dot(V,n))),3.);
 float spec=pow(sat(dot(n,hf)),mix(14.,73.,metal))*sh;
 vec3 sky=mix(vec3(.379,.396,.47),vec3(.202,.26,.33),mourning);
 vec3 direct=mix(vec3(1.27,.839,.481),vec3(.579,.344,.192),mourning);
 sky=mix(sky,vec3(.119,.187,.354)+moon*vec3(.064,.079,.084),night);
 direct=mix(direct,vec3(.34,.454,.566)*(.16+.78*moon),night);
 vec3 c=albedo*(sky*(.743+.292*n.y)+direct*lum);
 #ifdef ANIMAL
 if(material==5.){
   float dome=sat(.51+.45*n.y-.22*nl);
   vec3 earth=vec3(.132,.093,.061)*(1.-night*.86);
   c=albedo*(mix(earth,sky*1.22,dome)*(.67+.33*dome)+direct*lum);
   c+=sky*(.115+.17*lum)*rim*dome;
 }
 #endif

 #ifdef PERSON
 // Soft sky from above, opposing ear rim and earth bounce. During selection a
 // warm broad key illuminates the front of the model against the sunrise.
 float closeup=1.-smoothstep(1.43,2.67,dist);
 vec3 key=normalize(vec3(-.69,.645,.41));
 float lightWrap=sat(.33+.67*dot(key,n));
 float surface=sat(dot(n,V));
 float attenuation=1.-night*.68;
 if(abs(material-4.)<.1){
    vec3 wrap=vec3(.42,.155,.068);vec3 scatter=clamp((nl+wrap)/(1.+wrap),0.,1.)*sh;
    float inner=sat(1.-abs(dot(n,V)));
    c=albedo*(sky*(.76+.22*n.y)+direct*mix(vec3(lum),scatter,.6)*.92);
    c+=albedo*(.055+lightWrap*(.139+.69*closeup))*vec3(1.,.911,.863)*attenuation;
    c+=vec3(.086,.016,.006)*inner*inner*sat(-nl)*attenuation;
    c+=vec3(1.,.914,.853)*(.083*pow(sat(dot(n,normalize(V+key))),46.)*closeup+.023*surface*pow(lightWrap,4.))*attenuation;
    c*=1.-.21*(1.-smoothstep(1.44,1.53,bind.y))*smoothstep(1.37,1.44,bind.y);
 }else if(abs(material-10.)<.1){
    vec3 H=normalize(key+V);
    vec3 strand=normalize(vec3(.014,1.,.08)-n*dot(n,vec3(.014,1.,.08)));
    float h=dot(H,strand);
    c+=(vec3(.091,.064,.038)*exp(-32.*(h+.09)*(h+.09))+vec3(.152,.129,.106)*exp(-115.*(h-.13)*(h-.13)))*sat(dot(n,H))*attenuation*.42;
    c+=vec3(.012,.008,.005)*lightWrap*attenuation;
 }else if(abs(material-8.)<.1)c+=albedo*.246*attenuation;
 else c+=albedo*lightWrap*closeup*.26;
 c+=wet*vec3(1.,.967,.873)*attenuation;
 #endif
 c*=ao;
 c+=direct*(.125+.19*metal)*rim*(.49+.51*lum);
 c+=vec3(1.,.849,.55)*spec*(.094+metal*.86)*(1.-night*.53);
 c+=metal*albedo*(.096+.164*abs(n.y))*ao*(1.-.77*night);
 if(metal>.1){
  vec3 refl=reflect(-V,n);
  float glint=.15+.19*smoothstep(-.19,.08,refl.y)-.17*smoothstep(.088,.58,refl.y);
  #ifdef HUMAN
  float envSky=smoothstep(-.07,.081,refl.y);
  float horizon=exp(-abs(refl.y-.092)*12.);
  float gleam=pow(sat(dot(refl,normalize(vec3(-.65,.66,.34)))),14.);
  vec3 env=mix(vec3(.077,.058,.042)+.234*abs(refl.y),vec3(.548,.648,.781)+.391*refl.y,envSky);
  env+=horizon*vec3(1.27,.818,.39)+vec3(2.31,1.84,1.225)*gleam;
  float fresnel=pow(1.-sat(dot(n,V)),4.);
  vec3 sheen=albedo*(env+lum*.37+.033)*(.68+.32*sh);
  sheen+=vec3(1.,.869,.622)*spec*1.47+.29*fresnel*env;
  c=mix(c,sheen*(1.-night*.64),metal*.89);
  #else
  c+=metal*albedo*glint*vec3(1.,.89,.69)*(.8+.5*rim)*(1.-night*.6);
  #endif
 }
 if(act>.5){
  for(int j=0;j<4;j++){
   vec3 dr=place-hearths[j].xyz;
   float r2=dot(dr,dr);
   float falloff=hearths[j].w/(1.+r2*.212);
   c+=albedo*vec3(2.12,.845,.235)*(.9+.1*sin(time*14.+hearths[j].x))*(.514+.486*max(dot(n,-dr)*inversesqrt(.003+r2),0.))*(night+.42)*falloff;
  }
 }
 #ifdef FLAMES
 c=mix(c,vec3(6.9*fire,.41+fire*fire*2.21,.151*fire),fire);
 #endif
 float fog=1.-exp(-max(dist-3.8,0.)*mix(.0073+.0051*mourning,.0141,night)*mix(1.,.316,smoothstep(4.,113.,cameraPosition.y)));
 float dust=exp(-max(0.,place.y-1.3)*.382)*smoothstep(7.,88.,dist)*(.088+.164*noise(place.xz*.061+time*.123));
 fog+=dust*(1.-fog)*(1.-smoothstep(9.,66.,cameraPosition.y));
 c=mix(c,haze(a),min(.996,fog));
 c+=mix(vec3(.244,.133,.05),vec3(.051,.091,.134),night)*pow(a,18.)*(.014+fog);
 gl_FragColor=vec4(grade(c),1.);
 #endif
}`

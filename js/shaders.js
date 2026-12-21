import { LIB } from './scenes.js';
export const QUAD_VS = `#version 300 es
out vec2 vUV;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);vUV=p;gl_Position=vec4(p*2.-1.,0.,1.);}`;

// 筆先のアトラス: 8種 × (高さ, 透過, 顔料のムラ)
export const BRUSH_FS = `#version 300 es
precision highp float;precision highp int;in vec2 vUV;out vec4 o;${LIB}
void main(){float row=floor(vUV.y*8.),u=vUV.x,v=fract(vUV.y*8.)*2.-1.;float s=row*31.7;
  v*=1.12;float wob=(noise(vec2(u*3.+s,1.))-.5)*.16;v+=wob;
  float br=noise(vec2(u*2.2+s,v*11.+s))*.55+noise(vec2(u*5.+s,v*27.))*.45;
  float dry=ss(.45,1.,u)*(.35+.65*h1(uint(row)+3u));
  float w=.86*pow(clamp(u*7.,0.,1.),.45)*mix(1.,.72,ss(.55,1.,u));
  float edge=w-abs(v)-(noise(vec2(u*9.+s,v*3.))-.5)*.16;
  float end=(1.-u)*6.-br*3.2*(.4+dry);
  float a=ss(.0,.13,edge)*ss(.0,.5,end)*ss(.0,.03,u)*mix(1.,ss(.30,.52,br),dry*.85);
  float ridge=ss(.26,.03,edge)*.55;                                  // 縁に寄った絵具
  float h=(.30+.55*br+ridge+.35*ss(.14,.02,u)*ss(.0,.02,u))*ss(.0,.10,edge);
  o=vec4(clamp(h,0.,1.),a,noise(vec2(u*1.5+s,v*7.+3.)),1.);}`;

export const STROKE_VS = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
uniform sampler2D uCa,uGa,uCb,uGb,uStir,uDA,uDB,uDC,uSpine;
uniform float uAsp,uSize,uOver,uTan,uTime,uMix,uL,uAwake,uSpin,uTurb,uEyeIn,uFlash;
uniform vec4 uPa,uPb;uniform vec2 uDr;uniform vec3 uCam,uEyeFrom;uniform mat4 uView,uProj;uniform int uSeg,uTotal,uCloud;
out vec3 vCol;out vec2 vUV;flat out vec4 vP;
${LIB}
vec3 gCam;
struct S{vec3 p,t,n,c;float len,wid,pres,glow,bend;};
vec2 enc(vec4 g){vec2 f=g.xy*2.-1.;return f/max(length(f),1e-3);}

S paint(sampler2D C,sampler2D G,vec4 P,vec2 uv,vec4 h,float layer){
  S s;vec4 c=textureLod(C,uv,0.),g=textureLod(G,uv,0.);vec2 f=enc(g);
  float ph=fract(uTime*.11*(.6+.8*h.w)+h.x),life=ss(0.,.2,ph)*ss(1.,.8,ph);
  float base=layer<.5?.175:layer<1.5?.080:.040;
  float z=layer<.5?g.w*(.45+.55*ss(.0,.5,g.w)):g.w;
  s.len=base*(.20+1.45*z)*P.y*uSize*(.7+.6*h.z);s.wid=s.len*mix(.52,.27,ss(.05,.5,g.w))*(.75+.5*h.y)*P.w;
  vec2 e=enc(textureLod(G,uv+f*s.len*.5/vec2(uAsp,1.)/uOver*.5,0.));
  s.bend=clamp((f.x*e.y-f.y*e.x)*sign(dot(f,e)+.001),-.7,.7);
  float d=3.*pow(8.,clamp(g.z+(h.z-.5)*.035,0.,1.))*(1.-.012*layer);
  vec2 p=(uv*2.-1.)*vec2(uAsp,1.)*uOver+f*(ph-.5)*P.x;
  s.p=vec3(p*uTan*d,-d);s.t=vec3(f,0.);s.n=vec3(0.,0.,1.);
  float v=P.z;vec3 k=c.rgb;                                          // 混ぜきらない色
  k*=1.+(h.y-.5)*v*1.1;k+=(vec3(h.w,h.x,h.y)-.5)*v*.34*(.35+max(k.r,max(k.g,k.b)));
  s.c=clamp(k,0.,1.);s.pres=min(c.a*2.,1.);s.pres=ss(.12,.55,s.pres)*life;s.glow=max(c.a*2.-1.,0.);
  s.len*=d*uTan;s.wid*=d*uTan;return s;
}
vec3 pal(float s,float r){                                           // 頭=いま、尾=洞窟
  const vec3 A[7]=vec3[7](vec3(1.,.74,.22),vec3(.12,.30,.86),vec3(1.,.47,.20),vec3(.05,.34,.66),vec3(.80,.84,.88),vec3(.86,.34,.12),vec3(.45,.09,.05));
  const vec3 B[7]=vec3[7](vec3(.95,.26,.08),vec3(1.,.83,.26),vec3(.60,.58,.95),vec3(.86,.95,.97),vec3(.16,.19,.25),vec3(.98,.72,.36),vec3(.86,.52,.22));
  float x=clamp(s*6.2,0.,5.999);int i=int(x);float f=ss(.25,.75,fract(x)+(r-.5)*.5);
  vec3 a=mix(A[i],A[i+1],f),b=mix(B[i],B[i+1],f);return mix(a,b,step(.66,r));
}
S dragon(int j,vec4 h,bool last){
  S s;ivec2 t=ivec2(j%320,j/320);vec4 a=texelFetch(uDA,t,0),b=texelFetch(uDB,t,0),c=texelFetch(uDC,t,0);
  float x=a.x*159.;int i=min(int(x),158);float f=x-float(i);
  vec3 P=mix(texelFetch(uSpine,ivec2(i,0),0).xyz,texelFetch(uSpine,ivec2(i+1,0),0).xyz,f);
  vec3 F=normalize(mix(texelFetch(uSpine,ivec2(i,1),0).xyz,texelFetch(uSpine,ivec2(i+1,1),0).xyz,f));
  vec3 U=normalize(mix(texelFetch(uSpine,ivec2(i,2),0).xyz,texelFetch(uSpine,ivec2(i+1,2),0).xyz,f));
  vec3 R=normalize(cross(F,U));U=cross(R,F);mat3 M=mat3(R,U,F);
  vec3 o=a.yzw;float w=b.w,q=uTime*2.4;
  o+=w*vec3(sin(q+o.z*2.2+o.y*1.7),cos(q*.83+o.z*1.9+o.x*2.),.4*sin(q*.6+o.x*3.))*(.45+.55*uAwake);
  s.p=P+M*o;s.n=M*b.xyz;s.t=M*c.xyz;s.bend=(h.z-.5)*.25;
  int m=int(floor(c.w));float z=fract(c.w);
  s.len=.42*z*(.75+.5*h.y);s.wid=s.len*.34;s.pres=1.;s.glow=0.;
  vec3 V=normalize(gCam-s.p);float nv=dot(s.n,V),fr=1.-abs(nv);
  float nl=dot(s.n,normalize(vec3(-.45,.8,.55)))*.5+.5;
  // 鱗の目
  float th=atan(a.y,a.z)/6.2831853,rs=a.x*150.,row=floor(rs);vec2 cell=vec2(fract(th*18.+mod(row,2.)*.5)-.5,fract(rs));
  float sc=ss(.62,.30,length(cell*vec2(1.,.75)+vec2(0.,-.1)));
  vec3 ik,cl;float gl=0.;
  if(m==0){ik=mix(vec3(.035),vec3(.62,.52,.33),sc*nl*nl*1.25);cl=pal(a.x,h.x)*mix(.12,1.3,sc)*(.10+1.25*nl*nl);gl=.12*sc*nl;}
  else if(m==1){float bd=ss(.15,.6,fract(a.x*110.));ik=mix(vec3(.07,.05,.04),vec3(.80,.68,.44),bd);cl=mix(vec3(.30,.10,.04),vec3(1.,.82,.50),bd)*(.45+.6*nl);}
  else if(m==2){ik=mix(vec3(.02),vec3(.36,.28,.16),h.x*.7);cl=mix(pal(a.x,.2),vec3(1.,.36,.10),.55)*(.45+.8*h.x);gl=.25;s.wid*=.7;}
  else if(m==3){ik=mix(vec3(.10,.08,.05),vec3(.70,.58,.36),nl);cl=mix(vec3(.55,.30,.12),vec3(1.,.90,.66),nl);gl=.15;}
  else if(m==4){ik=mix(vec3(.015),vec3(.30,.24,.15),h.x*h.x);cl=mix(vec3(.90,.16,.05),vec3(1.,.72,.24),h.x);cl=mix(cl,vec3(.10,.40,.62),step(.88,h.y));cl*=.45+.75*nl;gl=.20;s.wid*=.62;}
  else if(m==5){ik=mix(vec3(.03),vec3(.78,.66,.42),pow(nl,2.2));ik*=1.-.85*ss(.55,.95,fr);cl=mix(vec3(.02,.03,.07),vec3(.06,.20,.34),ss(.1,.55,nl));cl=mix(cl,vec3(.80,.46,.12),ss(.45,.80,nl+(h.x-.5)*.30));cl=mix(cl,vec3(1.,.90,.58),ss(.78,1.,nl+(h.y-.5)*.16));cl=mix(cl,vec3(.70,.13,.05),.65*ss(.55,.15,nl)*step(.62,h.y));}
  else if(m==6){ik=vec3(.93,.87,.72);cl=vec3(1.,.96,.86);s.wid*=.8;}
  else if(m==7){ik=vec3(.96,.92,.80);cl=mix(vec3(1.,.86,.36),vec3(1.,.55,.10),h.x);gl=uAwake;}
  else if(m==8){ik=vec3(.01);cl=vec3(.01);s.p+=s.n*.02;}
  else if(m==9){ik=mix(vec3(.05),vec3(.75,.66,.5),nl);cl=mix(vec3(.5,.4,.3),vec3(1.,.95,.84),nl);}
  else if(m==10){ik=mix(vec3(.10,.02,.01),vec3(.52,.09,.04),nl);cl=mix(vec3(.16,.01,.03),vec3(.74,.10,.07),nl);}
  else{ik=vec3(.03);cl=mix(vec3(.70,.12,.05),vec3(1.,.52,.20),nl);}
  if(m!=8&&m!=7&&m!=6)ik=mix(ik,vec3(.02),ss(.72,.98,fr)*.9);
  cl+=vec3(.28,.45,.75)*pow(fr,3.)*.55+vec3(.75,.82,1.)*uFlash*nl*.6;
  s.c=mix(ik,cl,uAwake)*(1.+(h.y-.5)*.35);s.glow=gl*uAwake;
  s.wid*=max(.4,abs(nv));if(m<=1||m==5||m==7)s.pres*=ss(-.25,.02,nv);
  if(last){float e=uEyeIn;s.p=mix(uEyeFrom,s.p,e*e*(3.-2.*e));s.p+=s.n*.05;s.len=mix(.9,.235,e);s.wid=mix(.30,.15,e);s.pres=ss(0.,.05,e);s.bend=0.;}
  return s;
}
void main(){
  int id=gl_InstanceID;uint u=uint(id);
  vec4 h=vec4(h1(u),h1(u+200003u),h1(u+400009u),h1(u+600011u));
  uvec2 r2=uvec2(u+1u)*uvec2(3242174889u,2447445413u);vec2 uv=vec2(r2>>8u)/16777216.;
  float layer=id<8000?0.:id<34000?1.:2.;
  bool last=id==uTotal-1,isD=id>=uCloud;
  float e=clamp(uMix*1.75-.75*h.y,0.,1.);e=e*e*e*(e*(e*6.-15.)+10.);
  S s;
  if(last&&uDr.x+uDr.y<.5){gl_Position=vec4(9.,9.,9.,1.);return;}
  vec3 cA=uCam,cB=uCam+vec3(0.,0.,uL);gCam=e<=0.?cA:cB;
  if(e<=0.){if(isD&&uDr.x>.5)s=dragon(id-uCloud,h,last);else s=paint(uCa,uGa,uPa,uv,h,layer);}
  else if(e>=1.){if(isD&&uDr.y>.5)s=dragon(id-uCloud,h,last);else s=paint(uCb,uGb,uPb,uv,h,layer);s.p.z-=uL;}
  else{S a,b;gCam=cA;
    if(isD&&uDr.x>.5)a=dragon(id-uCloud,h,last);else a=paint(uCa,uGa,uPa,uv,h,layer);
    if(isD&&uDr.y>.5)b=dragon(id-uCloud,h,last);else b=paint(uCb,uGb,uPb,uv,h,layer);b.p.z-=uL;
    float k=sin(e*3.14159);vec3 p=mix(a.p,b.p,e);
    float an=k*uSpin*(1.+.8*(h.w-.5))*(1.2/(1.+.12*length(p.xy)));p.xy=rot(an)*p.xy;
    vec3 q=p*.32+uTime*.12;
    p+=k*uTurb*vec3(sin(q.y*2.1+h.x*1.5)+cos(q.z*1.7),sin(q.z*1.9+h.y*1.5)+cos(q.x*2.3),sin(q.x*1.8)+cos(q.y*2.))*(.55+h.z*.9);
    s.p=p;s.t=normalize(mix(a.t,b.t,e)+vec3(-p.y,p.x,0.)*k*.12*sign(uSpin)+1e-4);s.n=vec3(0.,0.,1.);
    float cm=ss(.25,.8,e);s.c=mix(a.c,b.c,cm);s.len=mix(a.len,b.len,e)*(1.+.5*k);s.wid=mix(a.wid,b.wid,e);
    s.pres=max(mix(a.pres,b.pres,e),k*.75*max(a.pres,b.pres));s.glow=mix(a.glow,b.glow,e);s.bend=mix(a.bend,b.bend,e);
  }
  // かき混ぜ（画面上の変位場）
  vec4 c0=uProj*uView*vec4(s.p,1.);vec2 suv=c0.xy/max(c0.w,.01)*.5+.5;
  float on=step(0.,c0.w)*step(abs(suv.x-.5),.5)*step(abs(suv.y-.5),.5);
  vec2 D=textureLod(uStir,suv,0.).xy*on*(.55+.9*h.z);float dl=length(D);
  vec3 vp=(uView*vec4(s.p,1.)).xyz;float dist=max(-vp.z,.01);
  vp.xy+=D*dist*uTan;vp.z+=dl*dist*.35*(h.w-.2);
  vec3 tv=mat3(uView)*s.t;vec2 ax=tv.xy;float al=length(ax);ax=al>.001?ax/al:vec2(1.,0.);
  ax=normalize(mix(ax,(dl>1e-4?D/dl:ax)*sign(dot(D,ax)+1e-5),ss(.0,.16,dl)*.85));
  float L=s.len*max(al,.42)*(1.+dl*1.6),W=s.wid;
  float fade=ss(.35,1.5,dist);L*=s.pres;W*=s.pres*mix(.6,1.,s.pres);
  int k=gl_VertexID;float a=float(k>>1)/float(uSeg),v=float(k&1)*2.-1.;
  float x=a-.5;vec2 pn=vec2(-ax.y,ax.x);
  float bd=s.bend*L*(x*x*2.-.12);
  vp.xy+=ax*x*L+pn*(v*W*.5+bd);
  vUV=vec2(a,(floor(h.w*8.)+.5+v*.495)/8.);
  vCol=s.c;vP=vec4(s.glow,h.x,fade,mix(.75,1.15,h.z));
  gl_Position=s.pres<.02||dist<.3?vec4(9.,9.,9.,1.):uProj*vec4(vp,1.);
}`;

export const STROKE_FS = `#version 300 es
precision highp float;in vec3 vCol;in vec2 vUV;flat in vec4 vP;uniform sampler2D uBrush;
layout(location=0) out vec4 oC;layout(location=1) out vec4 oH;
void main(){vec4 b=texture(uBrush,vUV);float a=b.g*vP.z;if(a<.28)discard;a=smoothstep(.2,.75,a);
  vec3 c=vCol*(.80+.42*b.b);c+=(b.r-.5)*.05;
  oC=vec4(c,a);oH=vec4(b.r*vP.w,1.,vP.x,a);}`;

export const DOWN_FS = `#version 300 es
precision highp float;in vec2 vUV;out vec4 o;uniform sampler2D uC,uH;
void main(){vec3 c=texture(uC,vUV).rgb;float g=texture(uH,vUV).b;o=vec4(c*c*g*1.6,1.);}`;
export const BLUR_FS = `#version 300 es
precision highp float;in vec2 vUV;out vec4 o;uniform sampler2D uC;uniform vec2 uD;
void main(){vec3 s=texture(uC,vUV).rgb*.1964;s+=(texture(uC,vUV+uD*1.41).rgb+texture(uC,vUV-uD*1.41).rgb)*.2969;s+=(texture(uC,vUV+uD*3.29).rgb+texture(uC,vUV-uD*3.29).rgb)*.0945;s+=(texture(uC,vUV+uD*5.2).rgb+texture(uC,vUV-uD*5.2).rgb)*.0104;o=vec4(s,1.);}`;

// 仕上げ: 絵具の厚みを高さから起こして照らす
export const FINAL_FS = `#version 300 es
precision highp float;precision highp int;in vec2 vUV;out vec4 o;
uniform sampler2D uC,uH,uB,uB2;uniform vec2 uRes;uniform vec3 uBg;uniform vec4 uMat;uniform vec4 uFx;uniform vec2 uLight;uniform float uTime,uFlash,uFade;uniform vec3 uPaper;
${LIB}
// uMat: 厚み, 艶, 紙目, 周辺減光   uFx: 松明, 光の滲み, -, -   uPaper: 和紙, 岩, 金箔
float ht(vec2 p){return texture(uH,p).r;}
void main(){
  vec2 px=1./uRes,p=(vUV*2.-1.)*vec2(uRes.x/uRes.y,1.);float sc=uRes.y/1080.;vec2 e=px*max(1.,sc);
  vec4 H=texture(uH,vUV);vec3 c=texture(uC,vUV).rgb;float cov=H.g;
  float r=ht(vUV+vec2(e.x,0.)),l=ht(vUV-vec2(e.x,0.)),t=ht(vUV+vec2(0.,e.y)),b=ht(vUV-vec2(0.,e.y));
  vec2 g=vec2(r-l,t-b)*uMat.x*2.2;
  // 地
  vec2 q=vUV*uRes/sc;float fib=noise(q*vec2(.35,.02))*.5+noise(q*vec2(.03,.4))*.5,gr=noise(q*.9);
  vec3 bg=c;
  bg*=1.+uPaper.x*((fib-.5)*.10+(gr-.5)*.05);
  {vec2 f=p*3.2+vec2(.3,.1),id=floor(f),w=f-id;float n=hash(id+50.);float sm=min(min(w.x,1.-w.x),min(w.y,1.-w.y));
   vec3 gold=mix(vec3(.62,.43,.15),vec3(.86,.66,.29),.45+.35*n+.3*fbm(p*2.+n*4.));gold*=1.-.20*ss(.02,.0,sm);gold*=.93+.12*noise(q*.5);gold*=1.-.35*ss(.62,.8,fbm(p*5.+9.));
   bg=mix(bg,gold,uPaper.z);}
  c=mix(bg,c,cov);
  vec2 lp=uLight-p;vec3 Ld=normalize(vec3(lp*.55+vec2(-.35,.55),.75)),N=normalize(vec3(-g,1.));
  float df=dot(N,Ld)/Ld.z,sp=pow(max(dot(N,normalize(Ld+vec3(0.,0.,1.))),0.),42.);
  c*=mix(1.,clamp(df,.35,1.75),.62*cov);
  c+=sp*uMat.y*cov*(.25+.75*c+.10);
  c*=1.-.35*cov*ss(.30,.05,H.r)*min(uMat.x,1.);
  float tl=length(lp-vec2(0.,.0)),fl=.92+.08*sin(uTime*11.)*sin(uTime*7.3)+.05*noise(vec2(uTime*6.,1.));
  vec3 torch=vec3(1.28,.93,.62)*fl*1.55*exp(-tl*tl*1.35)+vec3(.050,.040,.050);
  c*=mix(vec3(1.),torch,uFx.x);
  vec3 bl=texture(uB,vUV).rgb*.75+texture(uB2,vUV).rgb*1.1;c+=bl*uFx.y;
  c*=1.-uMat.w*ss(.55,1.9,length(p*vec2(.82,1.05)));
  c=c*(1.+uFlash*1.6)+uFlash*uFlash*vec3(.62,.70,.90)*.55;
  c+=(hash(gl_FragCoord.xy+fract(uTime)*61.)-.5)*.022;
  o=vec4(c*uFade,1.);
}`;

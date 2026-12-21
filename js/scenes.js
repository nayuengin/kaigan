// 絵はすべて関数。p は縦 -1..1 の画面座標で、返すのは色・筆の向き・奥行き・筆の大きさ。
export const LIB = `
uint pcg(uint v){uint s=v*747796405u+2891336453u;uint w=((s>>((s>>28u)+4u))^s)*277803737u;return (w>>22u)^w;}
float h1(uint n){return float(pcg(n))/4294967295.;}
float hash(vec2 p){uvec2 q=uvec2(ivec2(floor(p)))+4096u;return h1(q.x*1973u+q.y*9277u);}
float noise(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*noise(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s/.9375;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
float ss(float a,float b,float x){return smoothstep(a,b,x);}
`;

export const BAKE = `#version 300 es
precision highp float;precision highp int;
in vec2 vUV;layout(location=0) out vec4 oC;layout(location=1) out vec4 oG;
uniform int uScene;uniform float uTime,uAsp,uOpen,uPupil,uOver;uniform vec2 uGaze;
${LIB}
struct O{vec3 c;float a,g;vec2 f;float d,s;};
float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
float cap(vec2 p,vec2 a,vec2 b,float r){vec2 q=p-a,e=b-a;return length(q-e*clamp(dot(q,e)/dot(e,e),0.,1.))-r;}
float dep(float d){return clamp(log(d/3.)/log(8.),0.,1.);} // 実距離 3..24 を 0..1 へ

/* 0 — 目 */
float lid(float x,float u){float e=max(0.,1.-pow(abs(x)/1.62,2.));return u>0.?.80*pow(e,.72):.60*pow(e,.92);}
float lidField(vec2 p){float Y=p.y>0.?lid(p.x+.1,1.):lid(p.x-.06,-1.);return abs(p.y)-Y*uOpen;}
O eye(vec2 p){
  O o;o.g=0.;o.a=1.;
  p=rot(.05)*p;
  float e=lidField(p);
  vec2 q=p-uGaze*vec2(.24,.13)-vec2(0.,.05);float r=length(q);vec2 u=q/max(r,1e-3);
  float R=.67,rp=uPupil;
  if(e<0.){
    float k=(r-rp)/(R-rp);
    float fi=fbm(u*11.+r*1.4),fj=noise(u*34.+r*2.);
    if(r<R){
      vec3 c=mix(vec3(1.,.80,.30),vec3(.96,.45,.08),ss(.0,.26,k+(fi-.5)*.35));
      c=mix(c,vec3(.10,.60,.50),ss(.28,.52,k+(fi-.5)*.55));
      c=mix(c,vec3(.05,.24,.55),ss(.55,.85,k+(fj-.5)*.3));
      c=mix(c,vec3(1.,.86,.42),ss(.62,.86,fj)*ss(.95,.3,k)*.75);
      c*=mix(.62,1.2,fi);
      c*=1.-.92*ss(.84,1.02,k);
      c*=mix(1.,.5,ss(-.02,.55,p.y)*.8);                       // 上まぶたの影
      c+=vec3(.95,.55,.18)*pow(max(0.,dot(u,normalize(vec2(.45,-.9)))),3.)*ss(.1,.5,k)*ss(1.,.6,k)*.5; // 透過光
      o.c=c;o.f=rot((fi-.5)*.9+.12*sin(uTime*.4+r*6.))*u;
      o.d=dep(mix(10.5,7.2,sqrt(clamp(k,0.,1.))));o.s=mix(.32,.55,k);
      o.g=ss(.3,.05,k)*.22;
      if(r<rp){o.c=vec3(.012,.010,.02);o.d=1.;o.s=.7;o.g=0.;o.f=rot(1.4)*u;}
    }else{
      float sh=ss(0.,-.42,e);
      vec3 c=mix(vec3(.26,.10,.20),vec3(.70,.68,.74),sh);
      c=mix(c,vec3(.62,.20,.20),ss(.85,1.5,abs(p.x))*.75);
      c*=mix(.55,1.1,ss(R,R+.35,r))*mix(.75,1.15,fbm(p*5.));
      c*=mix(1.,.45,ss(.0,.5,p.y));
      o.c=c;o.f=rot(1.57)*u;o.d=dep(6.9+.4*sh);o.s=.6;
    }
    vec2 h=q-vec2(-.21,.27);float w=max(abs(h.x*1.1+h.y*.2)-.085,abs(h.y)-.115);
    if(w<0.){o.c=vec3(1.,.98,.93);o.g=1.;o.d=dep(6.);o.s=.45;o.f=vec2(.2,1.);}
    vec2 h2=q-vec2(.25,-.30);if(length(h2*vec2(1.,1.7))<.06){o.c=vec3(.75,.92,1.);o.g=.7;o.d=dep(6.);o.s=.35;}
  }else{
    float E=.004;vec2 g=vec2(lidField(p+vec2(E,0.))-e,lidField(p+vec2(0.,E))-e);g=normalize(g+1e-5);
    float n=fbm(vec2(p.x*2.2,e*9.)),b=.5+.5*sin(e*30.-n*7.);
    vec3 c=mix(vec3(.80,.24,.16),vec3(.36,.09,.24),ss(.03,.2,e+n*.08));
    c=mix(c,vec3(.13,.09,.30),ss(.14,.42,e+n*.12));
    c=mix(c,vec3(.03,.035,.10),ss(.34,.85,e+n*.1));
    c=mix(c,vec3(.98,.56,.22),pow(b,5.)*ss(.55,.05,e)*.85);
    c=mix(c,vec3(.10,.42,.52),pow(1.-b,6.)*ss(.05,.3,e)*ss(1.,.3,e)*.7);
    c*=mix(.08,1.,ss(.0,.055,e));
    o.c=c;o.f=vec2(-g.y,g.x);if(o.f.x<0.)o.f=-o.f;
    o.d=dep(mix(6.4,3.3,ss(0.,.9,e)));o.s=mix(.5,1.,ss(0.,.3,e));
    float la=noise(vec2(p.x*17.+p.x*p.x*3.*sign(p.x),3.));
    float len=(p.y>0.?.30:.13)*(.5+.5*la);
    if(e<len&&la>.5){o.c=vec3(.02,.012,.03);o.f=normalize(vec2(p.x*.85,p.y>0.?1.:-1.));o.d=dep(4.6-e*4.);o.s=.42;}
  }
  return o;
}

/* 1 — 手 */
float hand(vec2 p){
  float d=cap(p,vec2(-.02,-.12),vec2(.03,.02),.2);
  d=smin(d,cap(p,vec2(.02,-.2),vec2(.05,-.8),.115),.08);
  d=smin(d,cap(p,vec2(-.15,.08),vec2(-.25,.46),.050),.03);
  d=smin(d,cap(p,vec2(-.04,.1),vec2(-.07,.62),.055),.03);
  d=smin(d,cap(p,vec2(.07,.1),vec2(.11,.57),.053),.03);
  d=smin(d,cap(p,vec2(.17,.04),vec2(.29,.40),.045),.03);
  return smin(d,cap(p,vec2(-.16,-.14),vec2(-.45,.12),.055),.05);
}
O cave(vec2 p){
  O o;o.a=1.;o.g=0.;
  float n=fbm(p*1.7+3.),m=fbm(p*6.),k=fbm(p*vec2(9.,22.));
  vec3 c=mix(vec3(.33,.22,.14),vec3(.74,.57,.38),n*1.2-.1);
  c=mix(c,vec3(.86,.75,.58),ss(.55,.8,m)*.55);c*=mix(.72,1.12,k);
  c*=1.-.6*ss(.06,.0,abs(n-.47))*ss(.4,.7,m);                 // 岩の亀裂
  float E=.02;vec2 g=vec2(fbm((p+vec2(E,0.))*1.7+3.)-n,fbm((p+vec2(0.,E))*1.7+3.)-n);
  vec2 f=normalize(vec2(-g.y,g.x)+vec2(.012,.002));
  o.d=.42+.5*(n-.5);o.s=.75;
  for(int i=0;i<13;i++){
    float a=h1(uint(i)*7u+3u),b=h1(uint(i)*13u+5u),w=h1(uint(i)*31u+1u);
    vec2 ctr=i==0?vec2(0.,.02):vec2(cos(float(i)*2.4),sin(float(i)*2.4)*.72)*(.56+.105*float(i));
    float sc=i==0?.80:mix(.30,.46,b);
    vec2 q=rot((a-.5)*(i==0?.1:1.9))*(p-ctr)/sc;if(w>.5&&i>0)q.x=-q.x;
    float d=hand(q)*sc;
    float edge=ss(.34,.0,d/sc+(fbm(p*7.+float(i))-.5)*.34)*ss(-.004,.010,d);
    vec3 pig=mix(vec3(.60,.11,.05),vec3(.28,.045,.03),b);if(i%5==3)pig=vec3(.07,.045,.04);if(i%5==4)pig=vec3(.80,.42,.12);
    c=mix(c,pig*mix(.7,1.25,m),edge*.94);
    if(d<0.){c=mix(c,vec3(.93,.80,.60)*mix(.72,1.08,k),.72);o.d=mix(o.d,.30,.6);}
    float near=ss(.12,.0,abs(d));o.s=mix(o.s,.16,near);
    f=normalize(mix(f,normalize(p-ctr),edge*.9));
  }
  o.c=c;o.f=f;return o;
}

/* 2 — 墨 */
float ridge(float x,float i){float s=i*17.3;return (fbm(vec2(x*(1.1+i*.22)+s,s))-.5)*(1.5-i*.16)+.30*exp(-pow((x-(i-2.)*.55)*1.6,2.));}
O ink(vec2 p){
  O o;o.c=vec3(.1);o.a=0.;o.g=0.;o.f=vec2(1.,.15);o.d=1.;o.s=.6;
  for(int i=0;i<5;i++){
    float fi=float(i),h=.42-fi*.17+ridge(p.x,fi),e=h-p.y;
    if(e>0.){
      float t=fbm(vec2(p.x*7.+e*3.,e*3.+fi*9.)),dens=exp(-e*(3.4+fi*.3))*mix(.25,1.25,t);
      float mist=fbm(vec2(p.x*1.4+uTime*.04+fi,p.y*2.6));dens*=ss(.70,.30,mist*.8+e*.5);
      float dark=mix(.30,.95,fi/4.);
      o.a=ss(.10,.32,dens);o.c=mix(vec3(.62,.66,.69),vec3(.055,.06,.075),clamp(dens*dark*1.5,0.,1.));
      o.f=normalize(vec2(.55*sign(t-.5),-1.));o.d=dep(20.-fi*2.6);o.s=.55;
      if(e<.03){o.c*=.5;o.a=ss(.2,.5,t+.2);o.f=vec2(1.,(ridge(p.x+.01,fi)-ridge(p.x,fi))*100.);o.s=.35;}
    }
  }
  for(int i=0;i<9;i++){ // 松
    float a=h1(uint(i)*91u+7u),b=h1(uint(i)*57u+2u),fi=float(i);
    float x0=(fi-4.)*.40+(a-.5)*.22;if(abs(x0)<.36)x0+=sign(x0+.01)*.32;
    float near=ss(.35,1.,b),H=mix(.55,1.45,near),y0=-1.25+.25*(1.-near);
    float y=(p.y-y0)/H;if(y<0.||y>1.)continue;
    float sway=.02*sin(uTime*.6+fi)*y,cx=x0+sin(y*2.2+a*6.)*.07*(b>.5?1.:-1.)+sway;
    float dx=p.x-cx;
    float cl=noise(vec2(fi*9.+sign(dx)*3.,y*8.5)),w=(.05+.21*sin(min(1.,(1.-y)*1.25)*3.1))*mix(.25,1.2,cl)*ss(.16,.42,y)*mix(.7,1.1,near);
    float nd=ss(w,w*.25,abs(dx))*ss(.28,.62,fbm(vec2(dx*24.,p.y*15.+fi*3.)));
    float tr=ss(.011+.012*near,.0,abs(dx))*ss(1.,.6,y);
    float ink=max(nd,tr)*mix(.35,1.,near)*ss(0.,.30,y+.12*near);
    if(ink>.12){o.a=ss(.10,.3,ink);o.c=mix(vec3(.45,.49,.53),vec3(.02,.022,.035),clamp(ink*1.25,0.,1.));
      o.f=tr>nd?vec2(.05,1.):normalize(vec2(dx*5.+.25*sign(dx),1.));o.d=dep(mix(9.,3.6,near));o.s=tr>nd?.55:.40;}
  }
  vec2 q=p-vec2(min(uAsp*.62,1.02),-.60);float b=max(abs(q.x),abs(q.y))-.052;
  if(b<0.){o.a=1.;float g=step(.5,noise(q*62.+3.))*step(b,-.012);o.c=mix(vec3(.80,.13,.07),vec3(.93,.84,.76),g);o.f=vec2(1.,0.);o.d=dep(3.4);o.s=.10;}
  return o;
}

/* 3 — 波 */
O sea(O o,vec2 p,float h,float slope,float k,float dd,float foam){
  float e=h-p.y;if(e<0.)return o;
  float b=sin((e*22.+fbm(vec2(p.x*2.4+k,e*3.))*5.-uTime*.35)+k);
  vec3 c=mix(vec3(.045,.13,.30),vec3(.16,.38,.60),ss(-.2,.35,b));c=mix(c,vec3(.80,.86,.84),ss(.72,.98,b));
  c*=mix(1.05,.7,ss(0.,.9,e));
  float fo=foam*ss(.13,.02,e+(fbm(p*9.+uTime*.12)-.5)*.22);if(fo>.5)c=mix(vec3(.94,.94,.89),vec3(.62,.78,.86),ss(.55,.75,noise(p*22.)));
  o.c=c;o.a=1.;o.g=0.;o.f=normalize(vec2(1.,slope));o.d=dd;o.s=fo>.5?.32:.62;return o;
}
O wave(vec2 p){
  O o;o.a=1.;o.g=0.;
  float n=fbm(p*vec2(1.6,5.));
  o.c=mix(vec3(.90,.83,.68),vec3(.55,.56,.56),ss(-.25,.95,p.y+n*.35));o.c=mix(o.c,vec3(.36,.40,.46),ss(.0,-.5,p.y)*.8);
  o.f=normalize(vec2(1.,(n-.5)*.7));o.d=1.;o.s=1.;
  vec2 q=p-vec2(.60,-.30);float fj=.40-pow(abs(q.x),.78)*.62;               // 富士
  if(q.y<fj&&q.y>-.3){float sn=step(fj*.42+.04*sin(q.x*70.)+.05*noise(q*30.),q.y);o.c=mix(vec3(.12,.20,.34)*mix(.8,1.3,n),vec3(.95,.94,.90),sn);o.f=normalize(vec2(sign(q.x)*.8,-1.));o.d=dep(19.);o.s=.28;}
  float br=.02*sin(uTime*.5);
  float s0=-.52+.10*sin(p.x*3.2+uTime*.35);o=sea(o,p,s0,.32*cos(p.x*3.2+uTime*.35),1.,dep(13.),.6);
  vec2 c=vec2(.10+br,.08+br);vec2 w=p-c;float r=length(w),th=atan(w.y,-w.x);  // th: 左=0, 上=π/2, 先端へ増える
  float tip=2.45+br*3.,u=(th+1.15)/(tip+1.15);
  if(u>0.&&u<1.){
    float th2=mix(1.05,.0,pow(u,1.35)),ri=.50-.10*u+.02*sin(th*5.+uTime);
    float cl=fbm(vec2(th*7.,r*5.-uTime*.1)),claw=abs(fract(th*5.2+cl*.8)-.5)*2.;
    float foamIn=ss(.34,.95,u);
    float inner=ri-foamIn*.15*pow(claw,2.2)*(.6+cl),outer=ri+th2*1.02+foamIn*.07*claw*cl*2.;
    float x=(r-inner)/max(outer-inner,.001);
    if(x>0.&&x<1.){
      float b=sin(x*mix(30.,9.,u)+cl*2.4+th*1.2-uTime*.5);
      vec3 cc=mix(vec3(.035,.11,.29),vec3(.13,.36,.62),ss(-.3,.3,b));cc=mix(cc,vec3(.76,.86,.86),ss(.70,.97,b));
      cc*=mix(.72,1.1,x);
      float fo=max(ss(.80,.93,x+(cl-.5)*.5)*ss(.12,.4,u),foamIn*ss(.58,.25,x+(cl-.5)*.6));fo=max(fo,ss(.70,.9,u));
      if(fo>.5)cc=mix(vec3(.97,.96,.91),vec3(.52,.73,.86),ss(.52,.72,noise(p*24.+3.)));
      o.c=cc;o.g=0.;vec2 tg=normalize(vec2(w.y,-w.x));o.f=fo>.5?rot((cl-.5)*2.6-.5)*tg:tg;
      o.d=dep(mix(9.5,4.2,ss(.0,.95,u)));o.s=fo>.5?.30:.60;
    }
  }
  float sp=noise(p*30.+vec2(-uTime*.5,uTime*.7));vec2 z=p-vec2(.42,.30);           // しぶき
  if(sp>.80&&length(z*vec2(.8,1.))<.52&&p.y>s0&&o.d>.75){o.c=vec3(.98,.97,.93);o.d=dep(4.5+5.*hash(p*9.));o.s=.22;o.f=vec2(1.,-.6);}
  float s1=-.62+.30*exp(-pow((p.x-1.05)*1.8,2.))+.08*sin(p.x*4.-uTime*.5);
  o=sea(o,p,s1,-1.1*(p.x-1.05)*exp(-pow((p.x-1.05)*1.8,2.))*1.9+.2*cos(p.x*4.-uTime*.5),4.,dep(6.),1.);
  float s2=-.80+.10*sin(p.x*2.6+1.2+uTime*.4)+.18*ss(.4,-1.4,p.x);o=sea(o,p,s2,.26*cos(p.x*2.6+1.2+uTime*.4),8.,dep(3.6),1.);
  return o;
}

/* 4 — 光 */
O light(vec2 p){
  O o;o.a=1.;o.g=0.;
  float hz=.12;vec2 sun=vec2(.18,.44);float n=fbm(p*vec2(2.2,4.)+vec2(uTime*.02,0.)),m=fbm(p*7.);
  if(p.y>hz){
    float t=(p.y-hz)/1.1;
    vec3 c=mix(vec3(.96,.62,.42),vec3(.55,.56,.72),ss(.0,.42,t+(n-.5)*.35));c=mix(c,vec3(.28,.42,.62),ss(.35,.95,t+(n-.5)*.4));
    float sd=length(p-sun);
    c=mix(c,vec3(1.,.70,.36),exp(-sd*sd*5.)*.85);c=mix(c,vec3(.98,.82,.62),ss(.52,.75,n)*.6);
    c=mix(c,vec3(.74,.50,.66),ss(.55,.8,m)*.35);
    o.c=c;o.f=normalize(vec2(1.,.5*(n-.5)*4.+.25));o.d=dep(20.+3.*n);o.s=.85;
    float far=hz+.10*fbm(vec2(p.x*5.,2.))+.05*step(.62,noise(vec2(p.x*22.,1.)));
    if(p.y<far){o.c=mix(vec3(.42,.46,.62),vec3(.72,.55,.58),m);o.d=dep(17.);o.s=.35;o.f=vec2(.1,1.);}
    for(int i=0;i<9;i++){float x=-1.6+float(i)*.39+.1*h1(uint(i)+40u),H=.20+.34*h1(uint(i)+9u);if(abs(x-sun.x)<.2)continue;
      if(abs(p.x-x-.02*(p.y-hz))<.007&&p.y<hz+H){o.c=vec3(.30,.33,.48);o.d=dep(13.);o.s=.30;o.f=vec2(.03,1.);}
      float yy=hz+H*.72;if(abs(p.y-yy)<.006&&abs(p.x-x)<.07){o.c=vec3(.33,.36,.50);o.d=dep(13.);o.s=.25;o.f=vec2(1.,.1);}}
    if(sd<.108){o.c=mix(vec3(1.,.42,.12),vec3(1.,.62,.22),m);o.g=.95;o.d=dep(18.);o.s=.42;o.f=rot(1.57)*normalize(p-sun);}
  }else{
    float d=clamp(1.25/(hz-p.y+.045),2.8,24.);
    float w=noise(vec2(p.x*d*.55,d*3.2-uTime*.55)),w2=noise(vec2(p.x*d*1.3+4.,d*6.-uTime*.9));
    vec3 c=mix(vec3(.13,.30,.42),vec3(.42,.58,.68),w);c=mix(c,vec3(.66,.56,.72),ss(.55,.85,w2)*.75);
    c=mix(c,vec3(.10,.42,.42),ss(.62,.9,noise(vec2(p.x*d*.4,d*2.)+9.))*.6);
    c=mix(c,vec3(.93,.70,.58),ss(-.28,.10,p.y)*.62);
    float path=exp(-pow((p.x-sun.x+(w2-.5)*.10)/(.055+.17*(hz-p.y)),2.));
    if(path*ss(.36,.60,w2*.65+w*.45)>.34){c=mix(vec3(1.,.44,.14),vec3(1.,.76,.38),w2);o.g=.72;}
    o.c=c;o.f=normalize(vec2(1.,(w-.5)*.28));o.d=dep(d);o.s=mix(.9,.3,ss(5.,18.,d));
    for(int i=0;i<3;i++){vec2 b=i==0?vec2(-.36,-.30):i==1?vec2(-.72,-.10):vec2(.80,-.05);float s=i==0?1.:i==1?.52:.38;
      b.y+=.008*sin(uTime*.9+float(i)*2.);vec2 q=(p-b)/s;
      float hull=max(abs(q.x)-.21+.6*max(0.,-q.y),abs(q.y+.012*cos(q.x*12.))-.034);
      float man=min(cap(q,vec2(.05,.02),vec2(.06,.16),.017),length(q-vec2(.063,.195))-.021);man=min(man,cap(q,vec2(-.10,.02),vec2(-.09,.09),.02));man=min(man,cap(q,vec2(.07,.13),vec2(.21,-.05),.006));
      if(min(hull,man)<0.){o.c=mix(vec3(.05,.10,.17),vec3(.12,.18,.28),m);o.g=0.;o.d=dep(i==0?5.:i==1?8.5:10.);o.s=.22;o.f=hull<man?vec2(1.,0.):vec2(.1,1.);}
      else if(q.y<-.03&&q.y>-.34&&abs(q.x)<.17&&w2>.5){o.c=mix(o.c,vec3(.06,.13,.20),.85);o.g*=.2;}}
  }
  return o;
}

/* 5 — 渦 */
const vec4 ST[10]=vec4[10](vec4(-1.32,.70,.13,1.),vec4(-.86,.30,.10,2.),vec4(-.98,.86,.09,3.),vec4(-.40,.80,.13,4.),vec4(.10,.90,.08,5.),vec4(.46,.62,.10,6.),vec4(.80,.34,.12,7.),vec4(-.52,.10,.13,8.),vec4(.55,.98,.08,9.),vec4(1.62,.22,.09,10.));
float psi(vec2 p){
  float s=p.y*1.0+.10*sin(p.x*2.1+.6)+.05*sin(p.x*4.7+p.y*3.);
  vec2 a=p-vec2(-.05,.42),b=p-vec2(.52,.28);
  s+=.62*exp(-dot(a,a)*7.)-.50*exp(-dot(b,b)*11.);
  vec2 m=p-vec2(1.22,.66);s+=.42*exp(-dot(m,m)*9.);
  for(int i=0;i<10;i++){vec2 q=p-ST[i].xy;s+=.20*exp(-dot(q,q)/(ST[i].z*ST[i].z*3.2));}
  return s;
}
O swirl(vec2 p){
  O o;o.a=1.;o.g=0.;
  float E=.006,s=psi(p);vec2 g=vec2(psi(p+vec2(E,0.))-s,psi(p+vec2(0.,E))-s)/E;
  vec2 f=normalize(vec2(g.y,-g.x)+1e-4);
  float n=fbm(p*3.+f*.4),b=.5+.5*sin(s*46.+n*5.),k=noise(vec2(s*30.,dot(p,f)*2.));
  vec3 c=mix(vec3(.035,.09,.32),vec3(.10,.30,.66),b);c=mix(c,vec3(.36,.66,.80),ss(.72,.95,k)*.85);c=mix(c,vec3(.02,.05,.20),ss(.35,.1,k)*.6);
  float gal=exp(-pow((s-.62-.06*sin(p.x*3.))*4.2,2.))*ss(1.5,.9,abs(p.x-.2));c=mix(c,vec3(.72,.82,.72),gal*ss(.35,.8,b)*.75);
  o.d=dep(15.+3.*n);o.s=.72;
  for(int i=0;i<10;i++){float r=length(p-ST[i].xy),z=ST[i].z*(1.+.05*sin(uTime*1.6+ST[i].w*2.));
    float ring=.5+.5*sin(r/z*9.-uTime*.8+ST[i].w),gl=exp(-r*r/(z*z*2.6));
    c=mix(c,mix(vec3(.98,.74,.16),vec3(.99,.94,.60),ring),ss(.10,.45,gl)*mix(.55,1.,ring));
    if(r<z*.42){c=vec3(1.,.97,.78);o.g=1.;o.s=.35;}else o.g=max(o.g,gl*.55);o.d=mix(o.d,dep(12.),ss(.1,.6,gl));}
  {vec2 q=p-vec2(1.22,.66);float r=length(q),cr=length(q-vec2(-.045,.035));float ring=.5+.5*sin(r*44.-uTime*.7);
    c=mix(c,mix(vec3(.97,.66,.12),vec3(1.,.90,.48),ring),ss(.46,.10,r)*mix(.5,1.,ring));o.g=max(o.g,ss(.45,.1,r)*.5);
    if(r<.135&&cr>.085){c=vec3(1.,.83,.25);o.g=1.;o.s=.35;}}
  o.c=c;o.f=f;
  float h1_=-.28+.13*sin(p.x*2.3+2.4)+.09*sin(p.x*4.1);
  for(int i=0;i<3;i++){float fi=float(i),h=h1_-fi*.15+.06*sin(p.x*(3.+fi)+fi*2.);float e=h-p.y;
    if(e>0.){float q=.5+.5*sin(e*46.+fbm(p*4.)*6.);o.c=mix(vec3(.03,.10,.24),vec3(.14,.34,.52),q);o.c=mix(o.c,vec3(.10,.26,.20),.35*fi/2.+.2);o.c=mix(o.c,vec3(.55,.72,.70),ss(.03,.0,e)*.7);
      o.g=0.;o.f=normalize(vec2(1.,.3*cos(p.x*2.3+2.4)+.37*cos(p.x*4.1)));o.d=dep(11.-fi*1.8);o.s=.6;}}
  for(int i=0;i<13;i++){float a=h1(uint(i)*3u+70u),w=.050+.035*a;vec2 q=p-vec2(-.62+float(i)*.145+a*.05,-.62-.05*sin(float(i)*1.7));
    float roof=.075-abs(q.x)*.8;bool in_=abs(q.x)<w&&q.y>-.10&&q.y<roof;
    if(i==6)in_=in_||(abs(q.x)<.012+.02*ss(.36,.0,q.y)&&q.y>0.&&q.y<.40);
    if(in_){o.c=q.y>0.03?mix(vec3(.10,.12,.24),vec3(.40,.20,.16),a):mix(vec3(.12,.20,.34),vec3(.24,.34,.44),a);o.g=0.;o.d=dep(6.6);o.s=.24;o.f=vec2(1.,.1);
      if(abs(q.x)<.017&&abs(q.y+.035)<.020){o.c=vec3(1.,.80,.26);o.g=.9;o.s=.14;}}}
  {float ax=min(uAsp*.62,1.06);float y=(p.y+1.3)/2.05;float wv=.05*sin(p.y*7.+uTime*.7)+.03*sin(p.y*15.-uTime);  // 糸杉
    float w=.25*pow(max(0.,1.-y),.62)*(.75+.35*noise(vec2(p.y*9.,2.)));float dx=p.x+ax-wv*y;
    if(y<1.&&abs(dx)<w){float q=.5+.5*sin(dx*70.+p.y*9.+fbm(p*6.)*5.);o.c=mix(vec3(.02,.05,.06),vec3(.10,.22,.13),q);o.c=mix(o.c,vec3(.34,.24,.10),ss(.85,1.,q)*.7);o.g=0.;o.f=normalize(vec2(-dx*1.4+.30*sin(p.y*9.+uTime),1.));o.d=dep(3.9);o.s=.72;}}
  return o;
}

/* 6 — 金地の雲（竜は筆致の側で組む） / 7 — 嵐 */
O clouds(vec2 p,bool storm){
  O o;o.g=0.;
  vec2 q=p*1.25+vec2(uTime*(storm?.10:.02),0.);
  vec2 w=vec2(fbm(q+3.),fbm(q+9.));float n=fbm(q*1.2+w*2.2+uTime*(storm?.05:.01));
  float E=.02;vec2 g=vec2(fbm((q+vec2(E,0.))*1.2+w*2.2)-fbm(q*1.2+w*2.2),fbm((q+vec2(0.,E))*1.2+w*2.2)-fbm(q*1.2+w*2.2));
  o.f=normalize(vec2(g.y,-g.x)+vec2(.002,0.));
  float edge=ss(.10,.0,abs(fract(n*5.)-.5));
  if(storm){
    o.a=1.;o.c=mix(vec3(.012,.018,.04),vec3(.07,.12,.21),ss(.35,.75,n));o.c=mix(o.c,vec3(.20,.31,.42),edge*ss(.45,.8,n)*.75);
    o.c+=vec3(.20,.10,.03)*ss(.2,-1.,p.y)*ss(.4,.8,n);o.d=dep(19.+4.*n);o.s=1.;
  }else{
    float body=ss(.50,.62,n)*ss(.25,1.15,length(p*vec2(.62,1.)));
    o.a=max(edge*.9*ss(.3,1.1,length(p*vec2(.7,1.))),body);o.a=ss(.3,.6,o.a);o.c=mix(vec3(.36,.27,.13),vec3(.05,.045,.05),max(edge,body*.55));o.d=dep(mix(18.,13.,n));o.s=.8;
  }
  return o;
}
void main(){
  vec2 p=(vUV*2.-1.)*vec2(uAsp,1.)*uOver;p*=max(1.,.86/uAsp);
  O o;
  if(uScene==0)o=eye(p);else if(uScene==1)o=cave(p);else if(uScene==2)o=ink(p);else if(uScene==3)o=wave(p);
  else if(uScene==4)o=light(p);else if(uScene==5)o=swirl(p);else o=clouds(p,uScene==7);
  oC=vec4(clamp(o.c,0.,1.),clamp(o.a,0.,1.)*.5+(o.a>.02?clamp(o.g,0.,1.)*.5:0.));
  vec2 f=normalize(o.f+1e-5);oG=vec4(f*.5+.5,clamp(o.d,0.,1.),clamp(o.s,0.,1.));
}`;

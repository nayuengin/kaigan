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
    vec2 h=q-vec2(-.21,.27);float w=max(abs(h.x*1.1+h.y*.2)-.066,abs(h.y)-.098);
    if(w<0.){o.c=vec3(1.,.98,.93);o.g=.55;o.d=dep(6.);o.s=.30;o.f=vec2(.2,1.);}
    vec2 h2=q-vec2(.25,-.30);if(length(h2*vec2(1.,1.7))<.06){o.c=vec3(.75,.92,1.);o.g=.35;o.d=dep(6.);o.s=.35;}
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
    float up=p.y>0.?1.:-1.,lx=(p.x-e*p.x*(1.0+.5*abs(p.x)))*(up>0.?23.:19.),id=floor(lx),la=hash(vec2(id+60.,up+5.));
    float len=(up>0.?.36:.15)*(.45+.55*la),dx=abs(fract(lx)-.5+(la-.5)*.4);
    if(e<len&&dx<.27*(1.-e/len)+.05&&la>.18){o.c=mix(vec3(.015,.010,.03),vec3(.16,.07,.20),ss(.3,1.,e/len));o.f=normalize(vec2(p.x*(1.1+e*2.),up));o.d=dep(4.9-e*4.5);o.s=.26;}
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
  const vec2 HP[16]=vec2[16](vec2(0.,.02),vec2(-.80,.40),vec2(.84,.44),vec2(-1.34,.02),vec2(1.36,.0),vec2(-.72,-.48),vec2(.70,-.50),vec2(-1.62,.66),vec2(1.70,.62),vec2(-1.26,-.74),vec2(1.24,-.76),vec2(-.34,1.22),vec2(.36,1.34),vec2(.24,-1.30),vec2(-.40,-1.42),vec2(1.84,-.52));
  for(int i=0;i<16;i++){
    float a=h1(uint(i)*7u+3u),b=h1(uint(i)*13u+5u),w=h1(uint(i)*31u+1u);
    vec2 ctr=HP[i];float sc=i==0?.86:mix(.36,.50,b);
    vec2 q=rot((a-.5)*(i==0?.1:1.1))*(p-ctr)/sc;if(w>.5&&i>0)q.x=-q.x;
    float d=hand(q)*sc;
    float edge=ss(.34,.0,d/sc+(fbm(p*7.+float(i))-.5)*.34)*ss(-.004,.010,d);
    vec3 pig=mix(vec3(.60,.11,.05),vec3(.28,.045,.03),b);if(i%5==3)pig=vec3(.07,.045,.04);if(i%5==4)pig=vec3(.80,.42,.12);
    c=mix(c,pig*mix(.7,1.25,m),edge*.94);
    if(d<0.){c=mix(c,vec3(.93,.80,.60)*mix(.72,1.08,k),.72);o.d=mix(o.d,.30,.6);}
    float near=ss(.10,.0,abs(d));o.s=mix(o.s,.10,near);
    f=normalize(mix(f,normalize(p-ctr),edge*.9));
  }
  o.c=c;o.f=f;return o;
}

/* 2 — 墨 */
float ridge(float x){float d=x-.70;return .66-abs(d)*(d<0.?.62:.95)+.16*exp(-pow((x+.35)*2.6,2.))+(fbm(vec2(x*3.1,4.))-.5)*.30;}
O ink(vec2 p){
  O o;o.c=vec3(.1);o.a=0.;o.g=0.;o.f=vec2(1.,.12);o.d=1.;o.s=.6;
  float mist=fbm(vec2(p.x*1.1+uTime*.035,p.y*2.4-uTime*.01));
  float e=ridge(p.x)-p.y;                                                   // 遠山はほとんど紙の色
  if(e>0.){float t=noise(vec2(p.x*30.+e*6.,e*5.)),q=exp(-e*6.5)*mix(.30,1.15,t);
    o.a=ss(.20,.50,q)*ss(.15,.45,noise(vec2(p.x*2.3+5.,2.)));o.c=mix(vec3(.82,.83,.82),vec3(.60,.63,.66),q);o.f=normalize(vec2(p.x<.70?-.55:.5,-1.));o.d=dep(20.);o.s=.50;}
  for(int i=0;i<19;i++){                                                    // 松: 奥から手前へ
    float fi=float(i),a=h1(uint(i)*91u+7u),b=h1(uint(i)*57u+12u),near=pow(fi/18.,1.7);
    float cl=fi<7.?-.12+a*.62:fi<12.?-1.70+a*.80:.80+a*.80;if(i==18)cl=-.92;if(i==17)cl=1.24;if(i==16)cl=-1.38;if(i==15)cl=.90;if(i==14)cl=1.52;cl*=mix(.56,1.,ss(.8,1.5,uAsp));
    float H=mix(.55,1.62,near)*(.86+.28*b),y0=mix(-.40,-1.18,near),y=(p.y-y0)/H;if(y<0.||y>1.06)continue;
    float lean=(b-.5)*.62,cx=cl+lean*y*y*.55+sin(y*4.+a*6.)*.032*near+.018*sin(uTime*.7+fi)*y*y,dx=p.x-cx,sg=dx<0.?-1.:1.;
    float lay=y*mix(6.,8.5,b)+sg*.27+a*3.,fr=fract(lay),tier=ss(.0,.30,fr)*ss(1.,.42,fr),rn=hash(vec2(floor(lay)+20.,fi*3.+sg+5.));
    float env=ss(.36,.60,y)*pow(max(0.,1.05-y)*1.5,.5),w=(.018+.27*env*tier*(.30+.9*rn))*mix(.55,1.1,near);   // 段になった枝葉
    vec2 fd=normalize(vec2(sg*(.35+1.1*abs(dx)/max(w,.02)*.5),1.));                 // 針葉は上と外へ
    float ac=dot(vec2(dx,p.y),vec2(fd.y,-fd.x)),al=dot(vec2(dx,p.y),fd),dash=noise(vec2(ac*85.,al*11.+fi*3.));
    float nd=ss(w,w*.35,abs(dx))*env*ss(.30,.62,dash+.10*near),tr=ss(.006+.012*near*(1.1-y),.0015,abs(dx))*ss(1.04,.75,y)*step(.18,noise(vec2(p.y*14.,fi)));
    float k=max(nd,tr)*mix(.26,1.2,near)*mix(1.,ss(.0,.45,y+.06),.80)*mix(1.,ss(.74,.36,mist),.8*(1.-near*.65));
    if(k>.09){o.a=ss(.07,.22,k);o.c=mix(vec3(.74,.76,.77),vec3(.012,.014,.022),clamp(k*1.35,0.,1.));
      o.f=tr>nd?normalize(vec2(lean*.5,1.)):fd;o.d=dep(mix(12.5,3.7,near));o.s=mix(.26,.62,near);}
  }
  float g=-.86+.05*sin(p.x*2.+1.)-p.y;if(g>0.&&g<.16&&noise(vec2(p.x*3.,p.y*16.))>.56){o.a=.8;o.c=vec3(.66,.68,.69);o.f=vec2(1.,.04);o.d=dep(4.2);o.s=.6;}
  vec2 q=p-vec2(min(max(uAsp,.86)*.80,1.44),-.54);float bx=max(abs(q.x),abs(q.y))-.052;  // 落款
  if(bx<0.){o.a=1.;float st=step(.55,noise(q*70.+3.))*step(bx,-.012);o.c=mix(vec3(.80,.13,.07),vec3(.93,.84,.76),st*.8);o.f=vec2(1.,0.);o.d=dep(3.3);o.s=.05;}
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
      for(int j=0;j<3;j++){float jj=float(j),xx=x+(jj-1.)*.045,hh=H*(1.-.28*abs(jj-1.)),y=p.y-hz;   // 停泊する船の影
        if(y<hh&&min(abs(p.x-xx-.03*y),abs(abs(p.x-xx)-(hh-y)*.16))<.0045){o.c=mix(vec3(.36,.37,.52),o.c,.25+.45*y/hh);o.d=dep(14.);o.s=.12;o.f=vec2(.04,1.);}}
      if(p.y<hz+.045&&abs(p.x-x)<.10-.6*(p.y-hz)){o.c=vec3(.33,.36,.50);o.d=dep(14.);o.s=.2;o.f=vec2(1.,0.);}}
    if(sd<.108){o.c=mix(vec3(1.,.42,.12),vec3(1.,.62,.22),m);o.g=.95;o.d=dep(18.);o.s=.42;o.f=rot(1.57)*normalize(p-sun);}
  }else{
    float dd=1.25/(hz-p.y+.045),d=clamp(dd,2.8,24.),lg=log(dd)*13.;
    float w=noise(vec2(p.x*dd*.75,lg*1.0-uTime*.45)),w2=noise(vec2(p.x*dd*1.7+4.,lg*2.1-uTime*.8));
    vec3 c=mix(vec3(.13,.30,.42),vec3(.42,.58,.68),w);c=mix(c,vec3(.66,.56,.72),ss(.55,.85,w2)*.75);
    c=mix(c,vec3(.10,.42,.42),ss(.62,.9,noise(vec2(p.x*dd*.5,lg*.6)+9.))*.6);
    c=mix(c,vec3(.93,.70,.58),ss(-.28,.10,p.y)*.62);
    float path=exp(-pow((p.x-sun.x+(w2-.5)*.10)/(.055+.17*(hz-p.y)),2.));
    if(path*ss(.40,.74,w2*.75+w*.35)>.36){c=mix(vec3(1.,.44,.14),vec3(1.,.76,.38),w2);o.g=.55;o.s=mix(.75,.3,ss(5.,18.,d));}
    o.c=c;o.f=normalize(vec2(1.,(w-.5)*.28));o.d=dep(d);o.s=mix(.9,.3,ss(5.,18.,d));
    for(int i=0;i<3;i++){vec2 b=i==0?vec2(-.30,-.36):i==1?vec2(-.74,-.12):vec2(.72,-.06);float s=i==0?1.25:i==1?.62:.42;
      b.y+=.008*sin(uTime*.9+float(i)*2.);vec2 q=(p-b)/s;
      float hull=max(abs(q.x)-.21+.6*max(0.,-q.y),abs(q.y+.012*cos(q.x*12.))-.034);
      float man=min(cap(q,vec2(.05,.02),vec2(.06,.16),.017),length(q-vec2(.063,.195))-.021);man=min(man,cap(q,vec2(-.10,.02),vec2(-.09,.09),.02));man=min(man,cap(q,vec2(.07,.13),vec2(.21,-.05),.006));
      if(min(hull,man)<0.){o.c=mix(vec3(.05,.10,.17),vec3(.12,.18,.28),m);o.g=0.;o.d=dep(.94*clamp(1.25/(hz-b.y+.045),2.8,24.));o.s=.07;o.f=hull<man?vec2(1.,0.):vec2(.1,1.);}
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
  vec2 m=p-vec2(1.22,.66);s+=.66*exp(-dot(m,m)*10.);
  for(int i=0;i<10;i++){vec2 q=p-ST[i].xy;s+=ST[i].z*3.4*exp(-dot(q,q)/(ST[i].z*ST[i].z*2.4));}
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
  for(int i=0;i<10;i++){float r=length(p-ST[i].xy),z=ST[i].z*(.70+.05*sin(uTime*1.6+ST[i].w*2.));
    float ring=.5+.5*sin(r/z*5.6-uTime*.8+ST[i].w),gl=exp(-r*r/(z*z*2.6));
    c=mix(c,mix(vec3(.55,.72,.62),vec3(1.,.88,.38),ring),ss(.06,.40,gl)*mix(.40,1.,ring));
    if(r<z*.42){c=vec3(1.,.97,.78);o.g=1.;o.s=.35;}else o.g=max(o.g,gl*.55);o.d=mix(o.d,dep(12.),ss(.1,.6,gl));}
  {vec2 q=p-vec2(1.22,.66);float r=length(q),cr=length(q-vec2(-.045,.035));float ring=.5+.5*sin(r*44.-uTime*.7);
    c=mix(c,mix(vec3(.97,.66,.12),vec3(1.,.90,.48),ring),ss(.46,.10,r)*mix(.5,1.,ring));o.g=max(o.g,ss(.45,.1,r)*.5);
    if(r<.135&&cr>.085){c=vec3(1.,.83,.25);o.g=1.;o.s=.35;}}
  o.c=c;o.f=f;
  float h1_=-.28+.13*sin(p.x*2.3+2.4)+.09*sin(p.x*4.1);
  for(int i=0;i<3;i++){float fi=float(i),h=h1_-fi*.15+.06*sin(p.x*(3.+fi)+fi*2.);float e=h-p.y;
    if(e>0.){float q=.5+.5*sin(e*46.+fbm(p*4.)*6.);o.c=mix(vec3(.03,.10,.24),vec3(.14,.34,.52),q);o.c=mix(o.c,vec3(.10,.26,.20),.35*fi/2.+.2);o.c=mix(o.c,vec3(.55,.72,.70),ss(.03,.0,e)*.7);
      o.g=0.;o.f=normalize(vec2(1.,.3*cos(p.x*2.3+2.4)+.37*cos(p.x*4.1)));o.d=dep(11.-fi*1.8);o.s=.6;}}
  for(int i=0;i<9;i++){float a=h1(uint(i)*3u+70u),w=.074+.030*a;vec2 q=p-vec2(-.44+float(i)*.205+a*.05,-.60-.10*sin(float(i)*1.7+.4));   // 村
    float roof=.110-abs(q.x)*1.05;bool st=i==4&&q.y>0.&&q.y<.50&&abs(q.x)<.040*(1.-q.y/.50)+.004;
    if(st||(abs(q.x)<w&&q.y>-.085&&q.y<roof)){bool rf=q.y>.022;
      o.c=st?mix(vec3(.20,.30,.46),vec3(.52,.62,.68),step(0.,q.x)):rf?mix(vec3(.46,.17,.11),vec3(.24,.26,.42),step(.5,fract(a*7.3)))*(q.x>0.?1.15:.8):mix(vec3(.17,.27,.42),vec3(.46,.55,.56),a)*(q.x>w*.25?.62:1.1);
      o.g=0.;o.d=dep(6.6);o.s=.15;o.f=st?vec2(0.,1.):rf?normalize(vec2(1.,q.x>0.?-1.05:1.05)):vec2(.05,1.);
      if(!st&&!rf&&abs(abs(q.x+w*.2)-.024)<.0125&&abs(q.y+.030)<.021){o.c=vec3(1.,.80,.26);o.g=.8;o.s=.06;}}}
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
    o.a=1.;o.c=mix(vec3(.010,.014,.035),vec3(.075,.13,.24),ss(.32,.72,n));o.c=mix(o.c,vec3(.30,.44,.56),edge*ss(.45,.75,n)*.80);
    o.c+=vec3(.52,.21,.05)*ss(.25,-1.15,p.y+(n-.5)*.9)*ss(.34,.72,n);o.c+=vec3(.16,.06,.20)*ss(.1,1.2,p.y+(w.x-.5))*ss(.4,.75,n);o.d=dep(19.+4.*n);o.s=1.;
  }else{
    float body=ss(.50,.62,n)*ss(.25,1.15,length(p*vec2(.62,1.)));
    o.a=ss(.35,.6,body);o.c=mix(vec3(.30,.21,.10),vec3(.045,.04,.045),ss(.50,.80,n)*.8+edge*.35);o.d=dep(mix(18.,13.,n));o.s=.8;
  }
  return o;
}
void main(){
  vec2 p=(vUV*2.-1.)*vec2(uAsp,1.)*uOver;p*=max(1.,.86/uAsp);
  float W=ss(1.05,1.6,uAsp);p.x-=W*(uScene==1?.26:uScene==3?.20:uScene==4?.24:0.);              // 横長では解説の分だけ主題を右へ
  O o;
  if(uScene==0)o=eye(p);else if(uScene==1)o=cave(p);else if(uScene==2)o=ink(p);else if(uScene==3)o=wave(p);
  else if(uScene==4)o=light(p);else if(uScene==5)o=swirl(p);else o=clouds(p,uScene==7);
  oC=vec4(clamp(o.c,0.,1.),clamp(o.a,0.,1.)*.5+(o.a>.02?clamp(o.g,0.,1.)*.5:0.));
  vec2 f=normalize(o.f+1e-5);oG=vec4(f*.5+.5,clamp(o.d,0.,1.),clamp(o.s,0.,1.));
}`;

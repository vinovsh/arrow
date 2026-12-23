// An articulated rig. Body-relative transforms keep the eyes, bill and crest
// attached during turns. The two scarf tips have continuous skin weights.
precision highp float;
attribute vec3 pos;
attribute vec3 normal;
attribute vec3 tint;
attribute vec2 joint;
attribute vec3 local;
uniform vec4 clock;   // seconds, action progress, action id, motion enabled
uniform vec4 scene;   // aspect, home, one heart, pulse idle duration
varying mediump vec3 N;
varying mediump vec3 pigment;
varying mediump vec4 tex;
varying mediump vec2 gaze;
const float PI=3.14159265;
const float TAU=6.28318531;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
float bell(float x){return exp(-x*x);}
float event(float i){return 1.-step(.45,abs(clock.z-i));}
void main(){
  float time=clock.x, p=clock.y, moving=clock.w, home=scene.y;
  float u=clamp((p-.105)/.714,0.,1.);
  float jump=4.*u*(1.-u);
  float compress=bell((p-.087)*26.)+.75*bell((p-.838)*32.);
  float pulse=(1.-smoothstep(.72,1.,p))*smoothstep(0.,.104,p);
  float hop=event(1.), spin=event(2.), curious=event(3.), flap=event(4.);
  float shock=event(5.), dance=event(6.), win=event(7.), think=event(8.), worry=event(9.);
  float lively=hop+spin+dance+win;
  float beats=sin(TAU*2.*p);
  float soft=sin(p*PI);
  float idle=moving*sin(time*2.8), inhale=moving*sin(time*2.34);
  float lift=moving*(jump*(hop+spin+win)+dance*abs(beats)*soft);
  float delight=(hop+dance+win+spin*(1.-moving))*pulse;
  float surprise=(shock+curious)*pulse;
  float concern=max(scene.z*(1.-pulse),worry*pulse);
  float ponder=max(smoothstep(8.,10.,scene.w)*(.5+.5*sin(time*1.8))*moving*(1.-pulse),think*pulse);
  float blink=bell((mod(time+1.1,3.85)-.16)*15.)*moving;
  float smile=clamp(delight+flap*pulse*.28,0.,1.);
  float shut=max(blink,delight);
  float openEye=max(.001,1.-shut);
  float side=sign(pos.x);
  float id=joint.x;
  vec3 P=pos, n=normal;
  float squash=1.+moving*lively*(.041*jump-.112*compress);
  float wing=home*.11+idle*.066;
  float wiggle=pulse*sin(TAU*3.*p)*moving;
  float pitch=.08+.032*idle+moving*pulse*(.13*beats*lively+.147*shock);
  float yaw=.345+.05*moving*sin(time*1.5)+.1*ponder+moving*spin*TAU*smoothstep(.095,.865,p);
  float lean=.035+home*.105+idle*.02+moving*(.1*shock*wiggle+.217*dance*beats*soft+.12*lift);
  float tilt=.043*inhale+.044+.32*curious*pulse+.217*ponder-.106*concern;
  float turn=.045*moving*sin(1.16*time)+.115*pulse*curious-.27*ponder;
  if(id==2.||id==3.){
    P.y=.406+(P.y-.406)*(openEye*(1.+.094*surprise));
    if(openEye<.18) P.z-=.34;
  }else if(id==4.){
    if(shut<=.65)P.z-=.34;
  }else if(id==5.){
    P.y+=surprise*.065-.04*shut;
    P.y+=concern*(.345-abs(P.x))*.52;
    P.z-=.043*surprise;
  }else if(id==6.||id==7.){
    side=(id-6.5)*2.;
    float spread=pulse*(1.226*flap+1.849*lively+1.083*surprise+.38*worry)+.12*ponder;
    float beat=wiggle*(.295*lively+.26*flap+.06*shock);
    float a=mix(-1.844,-.072,home)+wing+spread*(1.-home*.836)+beat;
    mat2 r=rot(side*a);
    vec2 base=vec2(.558*side,-.371);
    P.xy=base+r*(P.xy-base)*(.80+.20*home+.138*pulse*(1.-home));
    n.xy=r*n.xy;
    P.z+=.145*(1.-home)*(1.-pulse);
  }else if(id==8.||id==9.){
    float k=(id-8.5)*2.;
    P.y+=lift*(.086+.079*k)+.025*home*(1.+k);
    P.z+=lift*(.15-.16*k);
    P.x+=.066*k*lift;
  }else if(id>=10. && id<=13.){
    float mouth=clamp(.008+.96*smile+.94*surprise+.693*home*(1.-pulse)+.22*pulse*spin,.0,1.);
    P.x*=(1.-.368*surprise-.123*concern);
    if(id==10.||id==11.)P.x*=1.+.322*local.y;
    if(id==12.){
      P.y+=.024*mouth-.036*surprise+.018*concern;
      P.y-=.035*pow(abs(local.x),2.)*(1.-surprise);
      P.z-=.028*surprise;
    }else if(id==13.){
      P.y+=.172*(1.-mouth);
    }else{
      P.y=.212+(P.y-.212)*(.068+.932*mouth);
      if(id==11.) P.z-=.025*surprise;
    }
  }else if(id==14.||id==15.){
    float k=local.z;
    float s=k*k*(3.-2.*k);
    P.x+=k*(.526-.466*home);
    P.y+=s*(moving*(.104*sin(time*3.17-6.2*k+id)+.164*pulse*sin(p*TAU*2.-k*3.))-.241*(1.-home)-.16*lift);
    // The tails lag behind a leftward lean, so they stay clear of the feet.
    P.y+=s*max(0.,lean-.12)*1.26;
    P.z+=s*(.088*idle-.143*lift);
  }
  if((id>=1. && id<=5.) || (id>=10. && id<=13.)){
    mat2 t=rot(tilt),r=rot(-turn);
    P.y-=.056;
    P.xy=t*P.xy; n.xy=t*n.xy;
    P.xz=r*P.xz; n.xz=r*n.xz;
    P.y+=.056+.019*inhale+.038*surprise;
  }
  P.y+=1.21;
  P.y*=squash+.006*inhale;
  P.y-=1.21;
  P.xz*=1.-(squash-1.)*.37;
  mat2 y=rot(-yaw),x=rot(pitch),z=rot(lean);
  P.xz=y*P.xz; n.xz=y*n.xz;
  P.yz=x*P.yz; n.yz=x*n.yz;
  P.xy=z*P.xy; n.xy=z*n.xy;
  P.y+=-.218-.003*home+lift*(.192-.059*home)+.056*idle*home+.038*shock*wiggle;
  P.x+=.08-.215*home;
  // Curl the trailing fabric gently as it approaches the bottom of the frame.
  if((id==14.||id==15.) && P.y < -1.48){
    float drop=-1.48-P.y;
    P.y=-1.48-.22*drop/(.22+drop);
  }
  if(id==16.){
    if(home<.5)P=vec3(20.);
    else{
      mat2 r=rot(.145+.072*inhale+.15*pulse*beats*moving);
      P.xy=r*pos.xy; n.xy=r*normal.xy;
      P*=1.+.06*idle+.128*smile;
      P+=vec3(1.492,.986+.057*idle,-.348);
    }
  }else if(id>=17.){
    float a=id-17.;
    float b=mod(.32*clock.x+.249*a,1.);
    float size=home*.86*mix(.76,abs(sin(b*PI)),moving);
    size+=pulse*(lively+flap)*(.64+.48*abs(sin(p*PI*3.+a)));
    P*=size;
    P+=vec3((a<1.5?-1.:1.)*(1.00+.27*mod(a,2.)),.734-.985*mod(a,2.)+.37*lift,.917);
  }
  N=n; tex=vec4(local,joint.y); pigment=tint;
  gaze=vec2(.078*home+.093*ponder,.092*home+surprise*.031+.11*ponder);
  float zoom=mix(.557,.560,home)-.035*lift;
  gl_Position=vec4(P.x*zoom/scene.x,P.y*zoom,-P.z*.355,1.);
}

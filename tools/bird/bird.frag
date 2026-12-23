precision mediump float;
varying mediump vec3 N;
varying mediump vec3 pigment;
varying mediump vec4 tex;
varying mediump vec2 gaze;
float disc(vec2 p,float r,float softness){return 1.-smoothstep(r-softness,r,length(p));}
void main(){
  vec3 n=normalize(N);
  vec2 q=tex.xy;
  float mat=tex.w;
  float key=clamp(dot(n,vec3(-.43,.729,.53))*.66+.477,0.,1.);
  float rim=pow(1.-clamp(n.z,0.,1.),3.);
  float shine=max(0.,dot(n,vec3(-.316,.502,.805)));
  vec3 albedo=pigment;
  float occ=1.;
  if(abs(mat-1.)<.3 || abs(mat-3.)<.3){
    float head=1.-step(2.,mat);
    if(head>.5){
      albedo=mix(vec3(.018,.277,.913),vec3(.036,.834,1.),smoothstep(-.86,.78,q.y+.085));
      q.x=abs(q.x);
      vec2 uv=vec2(q.x-.337,q.y+.02);
      float mask=disc(uv*vec2(1.,.847),.521,.014);
      float point=(1.-smoothstep(.779,.796,q.x*.635-q.y))*(1.-smoothstep(.084,.24,q.y));
      mask=max(mask,point);
      mask*=smoothstep(.403,.425,tex.z);
      albedo=mix(albedo,vec3(1.,1.,1.),mask);
      float blush=disc((q-vec2(.63,-.196))*vec2(1.,1.17),.121,.04)*mask;
      albedo=mix(albedo,vec3(1.,.535,.48),blush*.92);
      occ-=.22*disc((q-vec2(.388,.1))*vec2(1.23,1.),.41,.226)*mask;
      occ-=.22*disc((q-vec2(0.,-.25))*vec2(1.,1.08),.279,.208)*mask;
      occ-=.12*disc((q-vec2(.176,.97)),.296,.186);
      occ-=.19*(1.-smoothstep(-.825,-.609,q.y));
    }else{
      float belly=disc(q*vec2(1.28,.71),.83,.031)*smoothstep(.44,.5,tex.z);
      albedo=mix(albedo,vec3(.926,.964,1.),belly);
      occ-=.29*smoothstep(-.35,.23,q.y);
    }
  }
  bool gold=albedo.r>.8 && albedo.b<.32;
  vec3 shade=gold ? vec3(.898,.502,.17) : vec3(.46,.531,.823);
  vec3 c=albedo*mix(shade,vec3(1.05,1.038,1.016),sqrt(key));
  c+=pow(shine,24.)*.088*vec3(1.,.982,.88);
  c+=pow(shine,95.)*.155;
  c+=rim*(.107+.26*max(dot(n,vec3(.452,.78,-.39)),0.))*vec3(.64,.872,1.);
  c+=vec3(.18,.21,.206)*pow(max(0.,dot(n,vec3(.643,.745,-.171))),8.);
  if(gold){
    c.g+=key*.061;
    c+=pow(shine,16.)*vec3(.08,.099,.154);
  }
  if(abs(mat-2.)<.3){
    // Spherical eye caps with an inset iris, deep pupil and fixed catchlights.
    vec2 p=q-gaze;
    float d=length(p);
    vec3 iris=mix(vec3(.013,.032,.184),vec3(.001,.573,1.),smoothstep(.02,.855,-p.y));
    iris+=disc((p+vec2(.06,.738))*vec2(.635,1.),.235,.2)*vec3(.107,.438,.544);
    vec3 sclera=mix(vec3(.71,.777,.917),vec3(1.),smoothstep(-.36,.84,-q.y+.4));
    c=mix(sclera,vec3(.024,.044,.142),smoothstep(.946,.992,length(q)));
    c=mix(c,vec3(.012,.023,.136),1.-smoothstep(.895,.932,d));
    c=mix(c,iris,1.-smoothstep(.828,.879,d));
    c=mix(c,vec3(.018,.024,.105),disc(p*vec2(1.,.91),.573,.038));
    c+=vec3(.092,.121,.197)*smoothstep(.02,.995,q.y);
    c=mix(c,vec3(1.),disc(p-vec2(-.224,.376),.252,.03));
    c=mix(c,vec3(.909,.99,1.),disc(p-vec2(.251,.096),.102,.024));
    c+=vec3(.287,.52,.5)*disc(p+vec2(.266,.715),.08,.042);
  }
  if(mat>3.5 && mat<4.5)c=albedo*(.831+.157*key);
  if(mat>4.5 && mat<5.5)c*=.965-.092*max(0.,n.y);
  if(mat>5.5)c+=vec3(.096,.071,.027);
  gl_FragColor=vec4(c*occ,1.);
}

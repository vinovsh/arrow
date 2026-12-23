// Build an indexed, articulated mesh for the Android companion. Distances are in
// model units, Y up, looking at +Z. The rig and material IDs match bird.vert.
const fs = require('node:fs');
const {join} = require('node:path');
const {sin, cos, PI, abs, sqrt, pow, max, min} = Math;
const tau = 2 * PI;
const verts = [], tris = [];
const stride = 14;
const rgb = hex => [hex >> 16, (hex >> 8) & 255, hex & 255].map(x => x / 255);
const add = (a,b) => a.map((n,i) => n+b[i]);
const sub = (a,b) => a.map((n,i) => n-b[i]);
const scale = (a,f) => a.map(n => n*f);
const cross = ([x,y,z],[r,s,t]) => [y*t-z*s, z*r-x*t, x*s-y*r];
const unit = a => scale(a,1/max(1e-12,Math.hypot(...a)));
const mix = (a,b,t) => add(scale(a,1-t),scale(b,t));
const curve = (a,b,c,d) => t => {
  const x=mix(a,b,t), y=mix(b,c,t), z=mix(c,d,t);
  return mix(mix(x,y,t),mix(y,z,t),t);
};

function patch(nx,ny,bone,mat,color,point,params=()=>[0,0,0]) {
  const base=verts.length/stride;
  for(let y=0;y<=ny;y++) for(let x=0;x<=nx;x++) {
    const u=x/nx, v=y/ny, p=point(u,v);
    const a=min(1-.0001,max(.0001,u)), b=min(1-.0001,max(.0001,v)), eps=.00005;
    const tangent=sub(point(a+eps,b),point(a-eps,b));
    const normal=unit(cross(tangent,sub(point(a,b+eps),point(a,b-eps))));
    const col=typeof color==='function'?color(u,v,p):rgb(color);
    verts.push(...p,...normal,...col,bone,mat,...params(u,v,p));
    if(x&&y){
      const i=base+y*(nx+1)+x;
      tris.push(i-nx-2,i-nx-1,i,i-nx-2,i,i-1);
    }
  }
}
function ball(bone,mat,color,c,r,nx=20,ny=14,angle=0,tilt=0) {
  const xyz=(u,v)=>[cos((v-.5)*PI)*sin(u*tau),sin((v-.5)*PI),cos((v-.5)*PI)*cos(u*tau)];
  patch(nx,ny,bone,mat,color,(u,v)=>{
    const [x,y,z]=xyz(u,v).map((a,i)=>a*r[i]);
    const a=x*cos(tilt)-y*sin(tilt), b=x*sin(tilt)+y*cos(tilt);
    return add(c,[a*cos(angle)+z*sin(angle),b,z*cos(angle)-a*sin(angle)]);
  },(u,v)=>xyz(u,v));
}
// Sweep an elliptical cross section along a cubic centerline. The third
// extra attribute is each scarf tip's blend weight relative to the neck.
function feather(bone,mat,color,knots,width,depth,shape=t=>pow(max(0,sin(PI*t)),.58),n=22,m=12) {
  const axis=curve(...knots);
  patch(m,n,bone,mat,color,(u,v)=>{
    const d=unit(sub(axis(v+.0001),axis(v-.0001)));
    const left=unit(cross(d,[0,0,1])), front=cross(d,left);
    const off=add(scale(left,width*cos(u*tau)),scale(front,depth*sin(u*tau)));
    return add(axis(v),scale(off,shape(v)));
  },(u,v)=>[sin(tau*u),cos(tau*u),v]);
}
const blue=0x079bff, ink=0x052052;
const side=(s,points)=>points.map(([x,y,z])=>[s*x,y,z]);
const full=t=>sqrt(max(0,4*t*(1-t)));
const plumage=t=>full(t)*(1.26-.58*t);

// Torso, head and facial surface. Mask and blush follow the curved surface.
ball(0,3,0x0089fa,[0,-.52,-.055],[.664,.62,.621],32,20);
ball(1,1,0x05baff,[0,.34,0],[.9,.844,.838],56,36);
for(const s of [-1,1]){
  const bone=s<0?2:3;
  ball(bone,2,ink,[.355*s,.406,.765],[.231,.268,.068],32,20,.45*s,.05*s);
  feather(4,0,ink,side(s,[[.16,.356,.831],[.24,.55,.81],[.414,.56,.772],[.529,.33,.674]]),.036,.037,full,20,10);
  feather(5,0,0x044691,side(s,[[.183,.73,.747],[.23,.82,.691],[.372,.866,.626],[.479,.809,.565]]),.032,.032,plumage,15,8);
  // Three rounded lobes on the wing share a shoulder joint.
  const wing=s<0?6:7;
  const plume=(points,r,h,c)=>feather(wing,0,c,side(s,points),r,h,full,24,12);
  plume([[.48,-.39,.07],[.86,-.325,.18],[1.37,-.03,.265],[1.6,.21,.32]],.202,.151,0x0db4ff);
  plume([[.51,-.42,.061],[.84,-.39,.137],[1.23,-.213,.177],[1.526,-.091,.22]],.19,.135,0x0097f9);
  plume([[.52,-.457,.0],[.8,-.466,.069],[1.073,-.416,.079],[1.362,-.32,.111]],.174,.11,0x0083ef);
  ball(wing,0,blue,[s*.871,-.296,.131],[.361,.266,.148],18,10,0,s*.344);
  const foot=s<0?8:9;
  ball(foot,0,0xff9200,[s*.239,-1.095,.065],[.132,.131,.163],14,10);
  for(let i=-1;i<=1;i++)ball(foot,0,0xffa400,[s*(.237+i*.079),-1.145,.168-.034*abs(i)],[.077,.081,.132],12,9,i*s*.32);
}
// Mouth cavity, orange bill and coral tongue are animated at different rates.
ball(10,0,0xf87900,[0,.131,.839],[.163,.156,.073],22,15);
ball(10,4,0x681322,[0,.133,.882],[.149,.143,.059],22,14);
ball(11,4,0xff5e50,[0,.057,.921],[.099,.055,.022],16,10);
ball(12,0,0xffa000,[0,.246,.895],[.163,.077,.109],28,16);
ball(13,0,0xff8e00,[0,.015,.866],[.11,.04,.087],18,10);
// Swept blue tufts running behind the crest.
feather(1,0,0x0261d8,[[-.035,1.064,-.04],[-.28,1.379,-.08],[-.639,1.322,-.149],[-.954,1.078,-.21]],.125,.13,plumage);
feather(1,0,0x074dc2,[[-.085,1.04,.063],[-.405,1.253,.047],[-.794,1.105,-.05],[-1.082,.87,-.045]],.139,.156,plumage);
feather(1,0,0x097ce6,[[-.085,1.056,.095],[-.253,1.306,.179],[-.608,1.208,.178],[-.748,1.03,.134]],.106,.095,plumage);
// Crown tuft: a curved golden stem with a soft bevelled triangular point.
feather(1,0,0xffc300,[[-.068,1.087,.14],[-.056,1.24,.15],[.102,1.407,.18],[.267,1.418,.146]],.09,.082,t=>min(1,full(t)*1.8));
function emblem(bone,mat,color,origin,outline,thickness,bevel) {
  const n=outline.length;
  const outlinePoint=t=>{
    const k=t*n, i=Math.floor(k), a=k-i;
    const at=j=>outline[((j%n)+n)%n];
    const v=at(i);
    return mix(mix(mix(v,at(i-1),bevel),v,a),mix(v,mix(v,at(i+1),bevel),a),a);
  };
  patch(6*n,16,bone,mat,color,(u,v)=>{
    const [x,y]=outlinePoint(1-u);
    const z=sin(PI*(v-.5)), f=pow(max(0,sin(v*PI)),.19);
    return add(origin,[x*f,y*f,z*thickness]);
  },(u,v)=>[0,0,v]);
}
emblem(1,0,0xffcf00,[.202,1.388,.161],[[-.312,.13],[.302,.241],[.082,-.291]],.088,.146);
// Two wraps of the scarf; the two ribbons bend with their own phase.
for(let i=0;i<2;i++){
  patch(40,12,0,5,i?0xffc000:0xffab00,(u,v)=>{
    const a=u*tau,b=v*tau;
    const r=(i?.646:.604)+.087*cos(b);
    return [r*sin(a),-.485+.107*i+.099*sin(b)+.056*sin(a+.13*i)+.031*cos(2*a+1.2*i),r*cos(a)-.021];
  },(u,v)=>[0,sin(v*tau),0]);
}
feather(14,5,0xffc500,[[-.49,-.37,-.243],[-1.064,-.836,-.36],[-1.473,-.221,-.469],[-1.98,-.717,-.483]],.14,.065,t=>full(t)*(.65+1.32*t*t),32,10);
feather(15,5,0xffa900,[[-.449,-.424,-.233],[-1.034,-1.083,-.22],[-1.406,-.467,-.32],[-1.796,-1.024,-.288]],.119,.056,t=>full(t)*(.75+1.16*t*t),32,10);
for(const s of [-1,1]){
  feather(0,0,0x087ae5,[[0,-.632,-.425],[.157*s,-.632,-.855],[.286*s,-.473,-1.018],[.319*s,-.256,-1.318]],.176,.096,full,14,8);
}
function star(bone,points,outer,inner,depth,mat) {
  const p=Array.from({length:2*points},(_,i)=>{
    const r=i%2===0?outer:inner,a=PI/2-i*PI/points;
    return [r*cos(a),r*sin(a)];
  });
  emblem(bone,mat,0xffce08,[0,0,0],p,depth,points===5?.185:.116);
}
star(16,5,.434,.236,.119,6);
for(let i=17;i<21;i++)star(i,4,.105,.034,.021,7);

if(!verts.every(Number.isFinite)||verts.length/stride>65535) throw Error('Invalid bird mesh');
const mesh=Buffer.alloc(8+verts.length*4+tris.length*2);
mesh.writeInt32LE(verts.length/stride,0);
mesh.writeInt32LE(tris.length,4);
verts.forEach((v,i)=>mesh.writeFloatLE(v,8+i*4));
tris.forEach((v,i)=>mesh.writeUInt16LE(v,8+verts.length*4+i*2));
const out=process.argv[2];
fs.mkdirSync(out,{recursive:true});
fs.writeFileSync(join(out,'bird.mesh'),mesh);
for(const name of ['bird.vert','bird.frag'])fs.copyFileSync(join(__dirname,name),join(out,name));
console.log('Arrow Escape bird:',verts.length/stride,'vertices,',tris.length/3,'triangles');

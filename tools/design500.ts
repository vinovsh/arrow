/** Reproducible campaign. No generation or solving runs in the app. */
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import type {ArrowPath, Band, GridPoint, Level} from '../src/game/models/types.ts';
import {directionFromCells, headFacesOwnBody} from '../src/game/models/types.ts';
import {analyse, validate} from '../src/game/engine/LevelValidator.ts';
import {packLevel} from '../src/game/levels/codec.ts';
import {createRng, hashSeed} from '../src/utils/rng.ts';
import {carve, fillLanes, type Design} from './designFirst20.ts';

const root = join(import.meta.dirname, '..');
type Drawing = [string, number, [number, number][][]];
const drawn: Record<number, Drawing> = {
  1: ['First flight', 12, [[[2,8],[2,4]],[[4,4],[4,8]],[[7,8],[7,4]],[[9,4],[9,8]]]],
  2: ['Clear the lane', 9, [
    [[1,1],[6,1]], [[7,0],[7,4]], [[1,3],[5,3]],
    [[0,7],[0,4]], [[2,7],[7,7]],
  ]],
  3: ['The elbow', 10, [
    [[0,4],[0,0],[4,0]], [[2,4],[2,2],[5,2]], [[6,4],[6,0]],
    [[8,0],[8,6],[5,6]], [[3,4],[3,7],[0,7]], [[1,9],[8,9]],
  ]],
  4: ['Open the gate', 11, [
    [[0,0],[4,0],[4,3]], [[2,4],[2,2],[0,2],[0,5]],
    [[3,5],[8,5],[8,2]], [[6,3],[6,0],[10,0]],
    [[10,2],[10,9],[6,9]], [[0,7],[4,7],[4,10]],
    [[2,10],[2,9],[0,9]], [[8,7],[5,7],[5,10]],
  ]],
  5: ['Twin release', 11, [
    [[1,3],[1,1],[4,1]],[[2,2],[2,3],[4,3]],[[5,4],[5,0]],
    [[7,0],[9,0],[9,4],[7,4]],[[8,3],[7,3],[7,1]],
    [[0,5],[4,5],[4,8],[1,8]],[[0,6],[0,10],[3,10]],
    [[6,6],[9,6],[9,10]],[[5,10],[5,8],[8,8]],
  ]],
  // Four removable outside rails lead into the 16-arrow UI review layout.
  12: ['Star rails', 13, [[[5,2],[5,0],[1,0],[1,3],[3,3]],[[2,2],[2,1],[4,1],[4,4],[1,4]],[[6,3],[6,0],[9,0]],[[10,0],[11,0],[11,4],[8,4]],[[10,3],[10,1],[7,1],[7,4],[5,4]],[[9,3],[9,2],[8,2],[8,3]],[[4,7],[6,7],[6,5],[1,5],[1,8]],[[2,7],[2,6],[5,6]],[[7,7],[7,5],[10,5]],[[11,8],[11,6],[8,6],[8,8],[3,8]],[[3,11],[5,11],[5,9],[1,9],[1,12]],[[4,10],[2,10],[2,12],[7,12]],[[10,7],[9,7],[9,9],[6,9],[6,11]],[[7,11],[7,10],[10,10],[10,8]],[[11,9],[11,11],[8,11]],[[8,12],[11,12]],[[0,5],[0,0]],[[0,7],[0,12]],[[12,5],[12,0]],[[12,7],[12,12]]]],
};
function trace(corners: [number,number][], index: number): ArrowPath {
  let [x,y] = corners[0];
  const cells:GridPoint[] = [{x,y}];
  for(const [a,b] of corners.slice(1)) {
    if(x!==a && y!==b) throw Error('Diagonal segment');
    while(x!==a || y!==b) {
      x+=Math.sign(a-x); y+=Math.sign(b-y);
      cells.push({x,y});
    }
  }
  return {id:'a'+index, color:'white', cells, direction:directionFromCells(cells)!};
}

const motifs: [string,(x:number,y:number)=>boolean][] = [
  ['Switchback', () => true],
  ['Moon disk', (x,y) => x*x+y*y<1.08],
  ['Crossroads', (x,y) => Math.abs(x)<0.53 || Math.abs(y)<0.53],
  ['Twin towers', (x,y) => Math.abs(x)>.14 || Math.abs(y)<.29],
  ['Courtyard', (x,y) => Math.max(Math.abs(x),Math.abs(y))>.35],
  ['Kite', (x,y) => Math.abs(x)+Math.abs(y)<1.32],
  ['Butterfly', (x,y) => Math.abs(x)+.44>Math.abs(y) && Math.abs(y)+.54>Math.abs(x)],
  ['Hourglass', (x,y) => Math.abs(x)<Math.abs(y)+.42],
  ['Castle', (x,y) => y>-.46 || Math.abs(x)>.69 || Math.abs(x)<.25],
  ['Archway', (x,y) => y<-.33 || Math.abs(x)>.31],
  ['Staircase', (x,y) => Math.abs(x+y)<1.11],
  ['Four rooms', (x,y) => Math.min(Math.abs(x),Math.abs(y))>.10 || Math.max(Math.abs(x),Math.abs(y))<.32],
  ['Orbit', (x,y) => x*x+y*y<1.19 && x*x+y*y>.14],
  ['Lantern', (x,y) => Math.abs(y)<.61 || Math.abs(x)<.64],
  ['Heart', (x,y) => Math.abs(x)<1.15-.81*y && y>-.68-Math.min(.33,Math.abs(x)) && x*x+(y+.4)**2<1.99],
  ['Zigzag', (x,y) => Math.abs(y)>.39 || Math.abs(x+y)<.53],
  ['Hour hand', (x,y) => Math.abs(x)<.54 || Math.abs(y)<.52 || x*y>.1],
  ['Clover', (x,y) => Math.min((Math.abs(x)-.53)**2+y*y, x*x+(Math.abs(y)-.53)**2)<.31],
  ['Wings', (x,y) => y<.56 || Math.abs(x)>.53 || Math.abs(x)<.18],
  ['Crown', (x,y) => y>.12 || Math.abs(Math.abs(x)-.49)>.12-.15*y],
];
export function planFor(id:number) {
  const chapter=Math.floor((id-1)/25), pos=(id-1)%25;
  const finale=pos===24, relief=pos===0||pos===5||pos===11||pos===17||pos===22;
  const high=finale||pos===9||pos===14||pos===20;
  const grid=drawn[id]?.[1] ?? (id<=10 ? 10+Math.floor((id-6)/2) :
    Math.min(32,14+Math.floor(chapter*.75)+(finale?4:high?2:relief?-2:pos%3)));
  const variant=finale?chapter:(chapter*7+pos*3+Math.floor(pos/5))%motifs.length;
  const [name,shape]=motifs[variant];
  const allows=(x:number,y:number)=>!!drawn[id]||id<=10||shape(2*(x+.5)/grid-1,2*(y+.5)/grid-1);
  const tier:Band = id===1?'Tutorial':id<=8?'Easy':id<=20?'Medium':finale && chapter>=15?'Master':
    grid>=28?'Expert':grid>=24?'Very Hard':grid>=20?'Hard':grid>=17?'Medium+':'Medium';
  const title=drawn[id]?.[0] ?? (id<=10?['Side door','The hook','In and out','Cross paths','Ladder'][id-6]:name);
  return {grid,allows,title,tier,high,relief,chapter,finale};
}

function compose(id:number):ArrowPath[] {
  if(drawn[id]) return drawn[id][2].map(trace);
  const {grid,allows,title,tier,high,relief,chapter,finale}=planFor(id);
  let best:ArrowPath[]=[];
  let bestRating=-Infinity;
  const narrow=id<=10, quick=relief || narrow;
  const minCount=narrow?7:Math.max(8,Math.round(grid*(quick?.5:.57)));
  const maxCount=narrow?14:id<=25?25:Math.min(65, Math.round(grid*(high?2:1.8)));
  const idealDepth= Math.round(grid*(finale?.76:high?.66:quick?.33:.5));
  const area=Array.from({length:grid*grid},(_,k)=>allows(k%grid,Math.floor(k/grid))).filter(Boolean).length;
  const options:Design={id,title,grid,allows,tier,minDepth:0,minBlocked:0,minFill:0,maxFree:1,
    minLength:4,meanLength:8,maxLength:high?44:30,straightRun:2+(id%5),trials:12,
    pathSpan:narrow?7:Math.ceil(grid*.56)+(high?6:3)};
  const count=finale?15:7;
  for(let i=0;i<90 && (i<count || !best.length);i++) {
    const rng=createRng(hashSeed('flight-v3/'+id+'/'+i));
    let arrows=carve(options,rng);
    if(arrows.length<minCount||arrows.length>maxCount) continue;
    if (high || (!quick && id%3!==0)) arrows=fillLanes(arrows,options,rng);
    // Accept orientation changes only if the entire board can still be cleared.
    let last=-Infinity;
    for(let pass=0;pass<arrows.length*(high?6:3)+1;pass++){
      const k=rng.int(arrows.length);
      const old=arrows[k];
      if(pass){
        const cells=[...old.cells].reverse();
        const turned={...old,cells,direction:directionFromCells(cells)!};
        if(headFacesOwnBody(turned)) continue;
        arrows[k]=turned;
      }
      const v=analyse({gridSize:grid,arrows}), s=v.signals;
      if(!v.solvable||!s){arrows[k]=old; continue;}
      const available=v.freeCounts[0];
      const forks=v.freeCounts.filter((n,j)=>j>0&&n>v.freeCounts[j-1]).length;
      const target=high? (chapter>6?1:2) : quick?Math.max(3, Math.round(arrows.length*.32)):3;
      const coverage=s.occupancy*grid*grid/area;
      const merit=10*Math.min(forks,high?3:2)-2.3*Math.abs(s.depth-idealDepth)
        -4*Math.abs(available-target)+35*coverage+Math.min(3,s.turns);
      if(merit<last){arrows[k]=old;continue;}
      last=merit;
      if(merit>bestRating && coverage>=.60 && s.depth>=Math.max(3,Math.floor(idealDepth*.5)) &&
        available>=(id<26?2:1) && available<=arrows.length*.56 &&
        forks>=1 && ((!finale||available<=Math.ceil(arrows.length*.34)))){
        best=arrows.slice();bestRating=merit;
      }
    }
  }
  if(!best.length) throw Error('Failed design '+id+' '+title+' '+grid);
  return best;
}

export function buildLevel(id:number): Level {
  const {grid,title,tier}=planFor(id), arrows=compose(id);
  const v=validate({gridSize:grid,arrows});
  if(!v.solvable||v.errors.length||arrows.some(headFacesOwnBody)) throw Error(id+' '+v.errors);
  return {id,gridSize:grid,theme:title,band:tier,arrows,difficulty:v.difficulty,parTime:v.parTime};
}
if(import.meta.url===new URL('file://'+process.argv[1]).href){
  const report=[];
  for(let from=1;from<=500;from+=25){
    const levels=[];
    for(let id=from;id<from+25;id++) {
      const level=buildLevel(id);
      const v=validate(level);
      report.push({id,title:level.theme,grid:level.gridSize,arrows:level.arrows.length,depth:v.signals!.depth,open:v.freeCounts[0]});
      levels.push(packLevel(level));
    }
    const pad=(n:number)=>String(n).padStart(3,'0');
    writeFileSync(join(root,'src/game/levels/packs/pack_'+pad(from)+'_'+pad(from+24)+'.json'),JSON.stringify({v:1,from,to:from+24,levels})+'\n');
    console.log('Pack', (from+24)/25,report.at(-1));
  }
  writeFileSync(join(root,'tools/campaign-500-report.json'),JSON.stringify(report)+'\n');
}

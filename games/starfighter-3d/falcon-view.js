import * as THREE from "three";
import { glow, loft, makeCraftBatch, paintedMetal, plate } from "./craft-geometry.js";

const RADIUS = 7.55;
const HALF_WIDTH = 8.08535; // 1.5 × the Rebel's 5.39023 half-span
const ARC = 1.02;
const deck = new THREE.Color("#d5cfc0"), frost = new THREE.Color("#eee6d6");
const gray = new THREE.Color("#a2988b"), alloy = new THREE.Color("#777779");
const trim = new THREE.Color("#933e32"), dark = new THREE.Color("#38363a");
const well = new THREE.Color("#171a23");
const across = [0,0,Math.PI/2], lengthwise = [Math.PI/2,0,0];

function disc(top,bottom,height,n=24) {
  return new THREE.CylinderGeometry(top,bottom,height,n);
}

function engineBand(radius,height,segments) {
  return new THREE.CylinderGeometry(radius,radius,height,segments,1,true,-ARC,2*ARC);
}

export function createFalcon() {
  const armor = paintedMetal();
  armor.roughness=.66;
  const b = makeCraftBatch(armor,.22), running = glow("#ffba72");
  const glass = glow("#172738"), drive = glow("#348cff");
  const tube = (color,r,h,at,rot,sides=8)=>b.put(color,disc(r,r,h,sides),at,rot);
  const flat = (color,points,depth,y=0)=>b.put(color,plate(points,depth).rotateX(Math.PI/2),[0,y,0]);
  // Recess the mechanical belt between two beveled saucer halves.
  b.put(dark,new THREE.CylinderGeometry(7.4,7.4,1.05,40,1,true));
  for (const side of [-1,1]) {
    const section = (top,bottom,h,y,color)=>{
      const ring=new THREE.CylinderGeometry(top,bottom,h,40,1,true);
      b.put(side>0 ? color : gray,ring,[0,side*y,0],side>0 ? undefined : [Math.PI,0,0]);
    };
    section(7.52,7.55,.18,.49,deck);
    section(2.04,7.52,.92,1.04,alloy);
    // Narrow gaps between radial plates expose the darker underlying shell.
    for (let i=0;i<24;i++) {
      const arc = Math.PI/12;
      const color = i===3 || i===17 ? trim : [deck,gray,deck,frost,deck,deck][i%6];
      const panel = new THREE.CylinderGeometry(2.06,7.5,.94,3,1,true,i*arc+.012,arc-.024);
      b.put(color,panel,[0,1.09*side,0],side>0 ? undefined : [Math.PI,0,0]);
    }
    tube(dark,2.08,.26,[0,1.52*side,0],undefined,20);
    tube(deck,1.93,.26,[0,1.69*side,0],undefined,20);
    tube(well,1.13,.21,[0,1.86*side,0],undefined,12);
    tube(gray,.81,.35,[0,2.04*side,0]);
    b.box(alloy,[1.14,.52,1.37],[0,side*2.27,-.28]);
    for (const dx of [-.26,.26]) {
      tube(dark,.135,2.29,[dx,side*2.38,-1.71],lengthwise,6);
      tube(deck,.18,.56,[dx,side*2.38,-1.12],lengthwise,6);
    }
    // Split bow, open center channel and armored inner rails.
    const wing = (color,points,h,y=0)=>flat(color,points.map(([x,z])=>[x*side,z]),h,y);
    wing(dark,[[1.13,-4],[6.45,-3.17],[2.37,-10.93],[1.16,-11.08]],.81);
    for (const face of [-1,1]) {
      wing(deck,[[1.15,-4.72],[6.35,-3.18],[2.37,-10.99],[1.14,-11.11]],.19,.48*face);
      wing(alloy,[[1.12,-5.4],[1.42,-5.5],[1.4,-10.83],[1.1,-10.98]],.14,.6*face);
    }
    wing(trim,[[1.45,-8.3],[2.66,-8.24],[2.26,-8.9],[1.46,-8.96]],.06,.6);
    b.box(well,[.84,.47,.28],[side*1.8,0,-11]);
    b.box(running,[.51,.1,.15],[side*1.8,0,-11.16]);
    for (const z of [-7.35,-8.75]) tube(dark,.35,.09,[side*2.14,.62,z]);
    // Armored docking collars determine the exact span.
    tube(gray,1.07,1.62,[side*(HALF_WIDTH-.81),0,-1.1],across,12);
    tube(dark,.82,.12,[side*(HALF_WIDTH-.06),0,-1.1],across,12);
    tube(alloy,.55,.12,[side*(HALF_WIDTH-.06),0,-1.1],across,8);
    b.beam(deck,[side*1.89,1.19,-.52],[side*6.87,.65,-1.12],.52,.83);
    for (let i=0;i<6;i++) {
      const a=1.08+i*.21;
      b.box(i%2?gray:alloy,[1,.51,.28],[side*Math.sin(a)*7.36,0,Math.cos(a)*7.36],[0,side*a,0]);
    }
  }

  b.put(deck,loft([[-8.07,0,.24,.98,.32],[-5.8,0,.47,1.08,.4],[-1.55,0,.91,.77,.61]],8,.38));
  b.box(dark,[1.87,.55,1.76],[0,-.21,-7.23]);
  b.beam(trim,[-.63,.82,-6.45],[-.63,1.02,-5.36],.25);
  // Starboard cockpit, segmented glazing and the angled access tube.
  b.beam(deck,[3.4,.69,.14],[6.12,.41,-3.72],1.84,1.82);
  b.put(deck,loft([[-6.65,6.1,.5,.89,.91],[-3.1,6.1,.5,1.12,1.13],[-1.84,5.6,.46,.77,.8]],12));
  b.put(glass,loft([[-7.84,6.1,.5,.48,.47],[-6.63,6.1,.5,.89,.9]],12));
  tube(alloy,.96,.21,[6.1,.5,-6.62],lengthwise,12);
  tube(gray,.57,.13,[6.1,.5,-7.82],lengthwise,12);
  tube(glass,.4,.07,[6.1,.5,-7.88],lengthwise);
  for (let i=0;i<8;i++) {
    const x=Math.cos(i*Math.PI/4), y=Math.sin(i*Math.PI/4);
    b.beam(deck,[6.1+x*.92,.5+y*.92,-6.62],[6.1+x*.54,.5+y*.54,-7.86],.072);
  }
  // Six recessed heat exchangers, with grilles pitched to match the deck.
  for (const z of [3.22,5.09]) for (const x of [-1.96,0,1.96]) {
    const y=1.98-Math.hypot(x,z)*.17;
    const tilt = [.16,0,-x*.038];
    tube(alloy,.84,.23,[x,y-.09,z],tilt,12);
    tube(well,.70,.18,[x,y,z],tilt,12);
    for (let k=-1;k<=1;k++) b.box(gray,[1.17,.04,.065],[x,y+.099-k*.046,z+k*.28],tilt);
  }
  for (const s of [-1,1]) {
    for (const offset of [0,.26]) {
      b.beam(alloy,[s*(2.76+offset),1.35,1.52],[s*(3.18+offset),.91,5.41],.11);
    }
    b.box(dark,[.9,.16,1.38],[s*4.14,1.11,2.48],[.1,0,-s*.15]);
    for (let i=0;i<4;i++) b.box(gray,[.72,.12,.11],[s*4.14,1.22-i*.033,2+i*.29],[.1,0,-s*.15]);
    b.box(running,[.29,.16,.33],[s*6.52,0,3.6]);
  }
  // Offset sensor dish with a recessed face and a feed horn.
  tube(dark,.79,.34,[-4.56,1.16,-1.14]);
  b.box(gray,[.52,.88,.47],[-4.56,1.71,-1.14]);
  const tilt=[-1.22,-.32,0,"YXZ"];
  b.put(gray,disc(1.05,.38,.53,14),[-4.56,2.24,-1.14],tilt);
  tube(dark,.9,.05,[-4.48,2.34,-1.4],tilt,14);
  tube(alloy,.13,1.28,[-4.38,2.43,-1.65],tilt,6);
  b.put(drive,engineBand(RADIUS,.74,32));
  for (let i=-14;i<=14;i++) {
    const a=i*ARC/14;
    b.put(alloy,new THREE.PlaneGeometry(.05,.82),[(RADIUS+.025)*Math.sin(a),0,(RADIUS+.025)*Math.cos(a)],[0,a,0]);
  }
  const ship=b.compile();
  ship.name="The Falcon";
  ship.children.find(mesh=>mesh.material===armor).name="Falcon armor";
  for (const s of [-1,1]) {
    const socket=new THREE.Object3D();
    socket.name=s>0 ? "Pulse_Top" : "Pulse_Bottom";
    socket.position.set(0,s*2.38,-2.88);
    ship.add(socket);
  }
  return ship;
}


// Add these only to the pilot, after the wingmen and wreck are built.
// Both ribbons follow the actual curve of the engine, without a bloom pass.
export function createFalconDrive(fighter) {
  const uniforms={boost:{value:0},clock:{value:0},power:{value:1}};
  const settings={uniforms, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    toneMapped:false, side:THREE.DoubleSide, forceSinglePass:true};
  const wash=new THREE.Mesh(engineBand(RADIUS+.11,3.8,32),new THREE.ShaderMaterial({
    ...settings,
    vertexShader:`varying vec2 v;
      void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v; uniform float boost; uniform float power;
      void main(){
        float y=abs(2.*v.y-1.);
        float edge=smoothstep(0.,.055,min(v.x,1.-v.x));
        float haze=(1.-y)*(1.-y);
        float core=1.-smoothstep(.04,.21,y);
        vec3 c=vec3(.08,.46,1.)*haze*(.57+boost*1.9);
        c+=vec3(.79,1.,1.)*core*(.34+boost);
        gl_FragColor=vec4(c,edge*power);
      }`
  }));
  const trails=new THREE.Mesh(new THREE.PlaneGeometry(1,1,48,1),new THREE.ShaderMaterial({
    ...settings,
    vertexShader:`varying vec2 v; uniform float boost;
      void main(){
        v=uv;
        float a=(uv.x-.5)*2.04;
        float d=uv.y*boost;
        vec3 p=vec3(7.58*sin(a)*(1.+d*.085),-.04-d*.8,7.58*cos(a)+d*9.5);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`varying vec2 v; uniform float clock;
      void main(){
        float lane=v.x*48.;
        float seed=fract(floor(lane)*.618);
        float ray=1.-smoothstep(.01,.21,abs(fract(lane)-.5));
        float fade=1.-smoothstep(.06,.43+seed*.56,v.y);
        float flicker=.83+.17*sin(37.*clock+seed*54.-v.y*13.);
        vec3 c=mix(vec3(.03,.33,1.),vec3(.54,.95,1.),ray);
        gl_FragColor=vec4(c,(.43+ray*.65)*fade*flicker);
      }`
  }));
  wash.name="Ion field";
  trails.name="Boost streaks";
  trails.visible=trails.frustumCulled=false;
  fighter.add(wash,trails);
  return (time,drive,output=1)=>{
    uniforms.clock.value=time;
    uniforms.power.value=output;
    uniforms.boost.value=Number(drive)*output;
    trails.visible=drive>.03;
  };
}

import * as T from 'three'

export const runwayEnd = 1800
export const gates = Array.from({length:10},(_,i)=>-360+i*80)
export const bridgeX = 1360
export const city = {x:-2200,z:-1700,blocks:14,step:76}

type Piece = {x:number;y:number;z:number;w:number;h:number;d:number;color:number;angle:number}
export const structures:Piece[] = []
const detail:Piece[] = []
function box(x:number,y:number,z:number,w:number,h:number,d:number,color:number,solid=true,angle=0) {
  const list = solid ? structures : detail
  list.push({x,y,z,w,h,d,color,angle})
}
const white = 0xe4e7df, steel = 0x708799, glass = 0x275572, red = 0xce4230
// Terminal canopy, glass concourse and raised boarding corridors.
box(-334,12,0,88,24,860,glass)
box(-334,25,0,104,3,872,white)
for (const z of gates) {
  box(-334,29,z,76,6,42,steel)
  box(-286,11,z,11,22,23,white)
  box(-260,7,z,44,5,6,steel)
  box(-260,7,z,44,2,6.2,glass,false)
  box(-238,6,z,9,8,10,white)
  box(-246,2,z,2,5,3,steel,false)
  for (let i=0;i<5;i++) box(-289,12,z+8+i*14,2,24,1,white,false)
}
box(-218,30,570,15,60,15,white)
box(-218,59,570,26,5,26,steel)
box(-218,66,570,31,10,31,glass)
box(-218,72,570,34,2,34,white)
box(-218,80,570,1,16,1,steel,false)

// Suspension bridge across the eastern inlet. The open spans allow fly-throughs.
const mid = -1350
box(bridgeX,35,mid,38,6,3300,steel)
box(bridgeX,38.1,mid,1,.2,3300,0xffcd53,false)
for (const s of [-1,1]) {
  box(bridgeX,16,mid+s*1850,38,6,Math.hypot(400,38),steel,true,s*Math.atan2(38,400))
  const z = mid+s*825
  for (const y of [76,165,224]) box(bridgeX,y,z,52,9,14,red)
  for (const side of [-1,1]) {
    box(bridgeX+side*23,113,z,12,236,20,red)
    box(bridgeX+side*23,5,z,20,20,32,steel)
  }
  for (const offset of [1470,1600]) box(bridgeX,15,mid+s*offset,32,40,12,steel)
  const x = bridgeX+s*19
  box(x,39,mid,1,2,3300,red,false)
  function height(t:number) {
    return Math.abs(t)<=825 ? 62+162*(t/825)**2 : 224-186*(Math.abs(t)/825-1)
  }
  for (let t=-1650;t<1650;t+=55) {
    const a = height(t), b = height(t+55)
    box(x,(a+b)/2,mid+t+27.5,2.8,2.8,Math.hypot(55,b-a)+1,red,true,Math.atan2(a-b,55))
    if (a>38) box(x,(a+38)/2,mid+t,.95,a-38,.95,steel,false)
  }
}
// Quays, warehouses and stacked shipping containers on the south bank.
for (let i=0;i<4;i++) {
  const x = 1840+i*250
  box(x,0,100,105,10,620,steel)
  box(x,17,355,92,24,96,white)
  for (let j=0;j<9;j++) for (let k=0;k<3;k++) {
    const h = 6+((i+j*3+k)%4)*4
    box(x+24*(k-1),5+h/2,30+j*30,16,h,26,[red,glass,white,0xd89932][(i+j+k)%4])
  }
}

export function landmarks(scene:T.Scene) {
  const pieces = structures.concat(detail)
  const batch = new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({
    metalness:.36,roughness:.35,
  }),pieces.length)
  const matrix = new T.Matrix4(), color = new T.Color(), scale = new T.Vector3()
  pieces.forEach(({x,y,z,w,h,d,color:tint,angle},i)=>{
    batch.setMatrixAt(i,matrix.makeRotationX(angle).scale(scale.set(w,h,d)).setPosition(x,y,z))
    batch.setColorAt(i,color.set(tint))
  })
  batch.castShadow = batch.receiveShadow = true
  scene.add(batch)
}

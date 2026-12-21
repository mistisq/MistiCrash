import * as T from 'three'
import { airport } from './airport'
import { island, seaLevel } from './island'

import { bridgeX, city, gates, runwayEnd } from './landmarks'

export const spacing = 60
const n = 320
export const half = spacing * n / 2
function elevation(x:number,z:number) {
  const smooth = T.MathUtils.smoothstep
  const coast = (1-Math.hypot((x+1380)/6370,z/7640))*6300
    + 220*Math.sin(z*.002+x*.001)+95*Math.cos(x*.006-z*.004)
  const inlet = Math.hypot(Math.min(0,x-2400)*.65,z+1350)-1280+42*Math.sin(x*.005)
  const dry = smooth(Math.min(coast,inlet),0,170)
  if (!dry) return seaLevel
  // Preserve a level approach, waterfront, city and both bridge abutments.
  const west = -x+180*Math.sin(.002*z)+85*Math.cos(.005*z)
  const north = Math.abs(z)+280*Math.sin(.0017*x)+120*Math.cos(.004*x)
  const relief = Math.max(smooth(west,2490,4150),smooth(north,3740,5400),smooth(x,3200,4400))
  const ridge = Math.abs(Math.sin(.0013*x+.0008*z+Math.cos(.0016*z)))
  const crags = 85*Math.sin(.009*x+.004*z)+48*Math.cos(.018*z-.012*x)+22*Math.sin(x*.041+z*.037)
  const valley = .5+.5*Math.cos(.002*x-.0012*z)
  const peaks = 45+valley*240+ridge**3*(510+720*valley+crags)
  return seaLevel+dry*(-seaLevel+relief*peaks*smooth(coast,0,1100))
}

export const heights = Array.from({ length: n+1 }, (_, i) =>
  Array.from({ length: n+1 }, (_, j) => elevation(i*spacing-half, half-j*spacing)))

// Use the same diagonal as the heightfield triangles for trees and loose metal.
export function groundHeight(x: number,z: number) {
  const u = T.MathUtils.clamp((x+half)/spacing,0,n)
  const v = T.MathUtils.clamp((half-z)/spacing,0,n)
  const i = Math.min(Math.floor(u),n-1), j = Math.min(Math.floor(v),n-1)
  const a = u-i, b = v-j
  if (a+b <= 1) return heights[i][j]*(1-a-b) + heights[i+1][j]*a + heights[i][j+1]*b
  return heights[i+1][j+1]*(a+b-1) + heights[i][j+1]*(1-a) + heights[i+1][j]*(1-b)
}

export function terrain(scene: T.Scene,sunlight:T.Vector3) {
  const advanceWater = island(scene,heights,spacing,sunlight)
  const updateLights = airport(scene)
  const positions: number[] = []
  const colors: number[] = []
  const uvs: number[] = []
  const color = new T.Color()
  const forest = new T.Color(0x355f52), rock = new T.Color(0x626969), summit = new T.Color(0xb1b5b5)
  const stone = new T.Color(0x726f68)
  function triangle(i: number, j: number, sign: number) {
    const a = heights[i][j], b = heights[i+sign][j], c = heights[i][j+sign]
    if (Math.max(a,b,c) <= seaLevel) return
    const x = i*spacing-half, z = half-j*spacing
    positions.push(x,a,z, x+sign*spacing,b,z, x,c,z-sign*spacing)
    const u = (x+half)/(2*half), v = (half-z)/(2*half)
    uvs.push(u,v,u+sign/n,v,u,v+sign/n)
    const h = (a+b+c)/3
    color.set(0x80ac60).lerp(forest,T.MathUtils.smoothstep(h,0,230))
      .lerp(rock,T.MathUtils.smoothstep(h,320,780))
      .lerp(summit,T.MathUtils.smoothstep(h,940,1420))
    if (h<-.01) color.set(0xf2d59e)
    const slope = Math.hypot(a-b,a-c)/spacing
    color.lerp(stone,T.MathUtils.smoothstep(slope,.65,2))
    color.multiplyScalar(.94 + .08*Math.sin(x*.018)*Math.cos(z*.024) + .04*Math.cos(i*17+j*5))
    for (let k=0; k<3; k++) colors.push(color.r,color.g,color.b)
  }
  for (let i=0; i<n; i++) for (let j=0; j<n; j++) {
    triangle(i,j,1)
    triangle(i+1,j+1,-1)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2))
  geo.computeVertexNormals()
  // Bake static forest shadows into a single ground texture, outside the moving shadow frustum.
  const surface = document.createElement('canvas')
  surface.width = surface.height = 2048
  const ctx = surface.getContext('2d')!
  const noise = ctx.createImageData(2048,2048)
  const rand = T.MathUtils.seededRandom
  for (let i=0;i<noise.data.length;i+=4) {
    const value = 184+Math.floor(rand()*72)
    noise.data[i] = noise.data[i+1] = noise.data[i+2] = value
    noise.data[i+3] = 255
  }
  ctx.putImageData(noise,0,0)
  ctx.scale(2048/(2*half),2048/(2*half))
  ctx.translate(half,half)
  ctx.strokeStyle = 'rgba(18,34,58,.35)'
  ctx.lineCap = 'round'
  const map = new T.CanvasTexture(surface)
  map.anisotropy = 4
  const land = new T.Mesh(geo, new T.MeshLambertMaterial({map,vertexColors:true}))
  land.receiveShadow = true
  scene.add(land)

  const pine = new T.LatheGeometry([[1,-.43],[.52,-.12],[.82,-.16],[0,.5]]
    .map(([r,y])=>new T.Vector2(r,y)),5)
  const foliage = new T.MeshLambertMaterial()
  const leaf = new T.Color(0x8c9942)
  const trees = new T.InstancedMesh(pine,foliage,5500)
  const broadleaf = new T.InstancedMesh(new T.IcosahedronGeometry(1),foliage,5500)
  const trunks = new T.InstancedMesh(new T.CylinderGeometry(.17,.27,1,4,1,true),new T.MeshLambertMaterial({color:0x593f33}),5500)
  const matrix = new T.Matrix4()
  trees.count = broadleaf.count = trunks.count = 0
  for (let trial=0; trial<16000 && trunks.count<5500; trial++) {
    const x = rand()*12000-7500, z = rand()*14200-7100
    if (x > city.x-40 && x < -1080 && z < -580 && z > city.z-40) continue
    if (x > -450 && x < 110 && Math.abs(z)<runwayEnd+500) continue
    if (Math.abs(x-bridgeX)<70 && z>-3100 && z<380) continue
    if (x>1700 && x<2750 && z<470 && z>-260) continue
    const height = 6 + rand()*14
    const y = groundHeight(x,z)
    if (y<0 || y>540 || Math.abs(groundHeight(x+20,z)-y)>14) continue
    const h = height*(.78+.26*rand())
    ctx.lineWidth = h*.38
    ctx.beginPath()
    ctx.moveTo(x,z)
    ctx.lineTo(x-h*.72*sunlight.x/sunlight.y,z-h*.72*sunlight.z/sunlight.y)
    ctx.stroke()
    matrix.makeScale(h*.2,h*.66,h*.2).setPosition(x,y+h*.22,z)
    trunks.setMatrixAt(trunks.count++,matrix)
    if (rand()<.64 || y>95) {
      matrix.makeScale(h*.23,h*.88,h*.23).setPosition(x,y+h*.56,z)
      trees.setMatrixAt(trees.count,matrix)
      trees.setColorAt(trees.count++,color.set(0x113f36).lerp(leaf,rand()*.46))
    } else {
      matrix.makeScale(h*.34,h*.39,h*.32).setPosition(x,y+h*.61,z)
      broadleaf.setMatrixAt(broadleaf.count,matrix)
      broadleaf.setColorAt(broadleaf.count++,color.set(0x385d30).lerp(leaf,rand()))
    }
  }
  trees.receiveShadow = broadleaf.receiveShadow = true
  scene.add(trees,broadleaf,trunks)

  const runway = new T.InstancedMesh(new T.PlaneGeometry().rotateX(-Math.PI/2),
    new T.MeshLambertMaterial({polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4}),2500)
  runway.count = 0
  runway.receiveShadow = true
  scene.add(runway)
  function stripe(x: number,z: number,w: number,l: number,y=.14,tint=0xfffbea) {
    matrix.makeScale(w,1,l).setPosition(x,y,z)
    runway.setMatrixAt(runway.count,matrix)
    runway.setColorAt(runway.count++,color.set(tint))
  }
  // City blocks, apron, parallel taxiway and connecting exits.
  const length = city.blocks*city.step
  const cx = city.x+length/2, cz = city.z+length/2
  stripe(cx,cz,length+14,length+14,.03,0x83918c)
  for (let i=0;i<=city.blocks;i++) {
    const x = city.x+city.step*i, z = city.z+city.step*i
    stripe(x,cz,13,length,.06,0x48555e)
    stripe(cx,z,length,13,.075,0x48555e)
    for (let j=10;j<length;j+=19) {
      stripe(x,city.z+j,.42,7,.12,0xffd886)
      stripe(city.x+j,z,7,.42,.13)
    }
  }
  // Access roads link the terminal to downtown and the harbor approach.
  stripe(-785,-750,700,14,.04,0x48555e)
  stripe(-435,-195,14,1124,.04,0x48555e)
  stripe(-405,0,60,14,.04,0x48555e)
  stripe(2010,700,1310,16,.04,0x48555e)
  for (let i=0;i<4;i++) stripe(1840+i*250,550,16,300,.04,0x48555e)
  stripe(-256,300,310,1720,.035,0x899397)
  stripe(-90,0,28,2*runwayEnd,.045,0x515c65)
  stripe(-90,0,.85,2*runwayEnd-80,.09,0xffc254)
  for (const z of gates) {
    stripe(-158,z,136,1,.1,0xffc254)
    stripe(-219,z,1,14,.11,0xffc254)
    for (const side of [-1,1]) {
      stripe(-193,z+side*30,94,.85,.09,0xfffbea)
      stripe(-149,z+side*24,.9,12,.1,0xe85e40)
    }
  }
  for (const z of [-1750,-1320,-850,-440,0,440,850,1320,1750]) {
    stripe(-59,z,72,26,.055,0x515c65)
    stripe(-59,z,62,.8,.1,0xffc254)
    for (const dx of [-2,2]) stripe(-64+dx,z,.65,24,.11,0xffc254)
  }
  for (const s of [-1,1]) stripe(s*30.25,0,4.5,2*runwayEnd,.04,0x666e70)
  for (let z=-1666; z<=1666; z+=34) stripe(0,z,1.2,17)
  for (const side of [-1,1]) {
    stripe(side*26,0,.7,2*runwayEnd-20)
    for (const end of [-1,1]) {
      for (let i=0;i<6;i++) stripe(side*(3+i*3.8),end*(runwayEnd-30),2,35)
      for (const offset of [180,300,450,600]) stripe(side*12,end*(runwayEnd-offset),offset===300 ? 6 : 3,38)
    }
  }
  for (const end of [-1,1]) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 256
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 178px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(end>0 ? '36' : '18',128,192)
    const sign = new T.Mesh(new T.PlaneGeometry(24,44),
      new T.MeshLambertMaterial({map:new T.CanvasTexture(canvas),alphaTest:.5,polygonOffset:true,polygonOffsetUnits:-6}))
    sign.rotation.x = -Math.PI/2
    if (end<0) sign.rotateZ(Math.PI)
    sign.position.set(0,.16,end*(runwayEnd-90))
    sign.receiveShadow = true
    scene.add(sign)
  }
  return (dt:number,position:T.Vector3)=>{
    advanceWater(dt)
    updateLights(position)
  }
}

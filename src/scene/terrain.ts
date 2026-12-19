import * as T from 'three'
import { airport } from './airport'
import { island, seaLevel } from './island'

export const spacing = 24
const n = 200
const half = spacing * n / 2
function elevation(x: number, z: number) {
  const coast = 182 + 64*Math.sin(z*.007) + 32*Math.cos(z*.017)
  const radius = Math.hypot((x+680)/1150,z/1590) + .035*Math.sin(.011*x+.004*z)
  const waterfront = Math.min(x+900,235-x,z+1200,-z-800)
  const inland = Math.max(waterfront,Math.min(coast-x,(1-radius)*1100))
  const hills = T.MathUtils.smoothstep(-x,800,1200)
  const ridge = 180 + 80*Math.sin(.009*x+.001*z) + 64*Math.cos(.008*z)
  return seaLevel + T.MathUtils.smoothstep(inland,0,78)*(5 + hills*ridge)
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
  const stone = new T.Color(0x726f68)
  function triangle(i: number, j: number, sign: number) {
    const a = heights[i][j], b = heights[i+sign][j], c = heights[i][j+sign]
    if (Math.max(a,b,c) <= seaLevel) return
    const x = i*spacing-half, z = half-j*spacing
    positions.push(x,a,z, x+sign*spacing,b,z, x,c,z-sign*spacing)
    const u = (x+half)/(2*half), v = (half-z)/(2*half)
    uvs.push(u,v,u+sign/n,v,u,v+sign/n)
    const h = (a+b+c)/3
    color.set(h < -.01 ? 0xf2d59e : h > 235 ? 0x708198 : h > 95 ? 0x355f52 :
      h > 0 ? 0x48815c : 0x80ac60)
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

  const pine = new T.LatheGeometry([[0,-.5],[1,-.43],[.53,-.14],[.83,-.18],[.36,.14],[.61,.08],[0,.5]]
    .map(([r,y])=>new T.Vector2(r,y)),6)
  const foliage = new T.MeshLambertMaterial()
  const leaf = new T.Color(0x8c9942)
  const trees = new T.InstancedMesh(pine,foliage,5500)
  const broadleaf = new T.InstancedMesh(new T.DodecahedronGeometry(1),foliage,5500)
  const trunks = new T.InstancedMesh(new T.CylinderGeometry(.17,.27,1,5),new T.MeshLambertMaterial({color:0x593f33}),5500)
  const matrix = new T.Matrix4()
  trees.count = broadleaf.count = trunks.count = 0
  for (let trial=0; trial<8500 && trunks.count<5500; trial++) {
    const x = 130-rand()*1610, z = rand()*2750-1375
    if (x > -797 && x < 155 && z < -280 && z > -1100) continue
    if (x > -266 && x < 70 && z > -710 && z < 710) continue
    const height = 6 + rand()*14
    const y = groundHeight(x,z)
    if (y<0) continue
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
    new T.MeshLambertMaterial(),1200)
  runway.count = 0
  runway.receiveShadow = true
  scene.add(runway)
  function stripe(x: number,z: number,w: number,l: number,y=.14,tint=0xfffbea) {
    matrix.makeScale(w,1,l).setPosition(x,y,z)
    runway.setMatrixAt(runway.count,matrix)
    runway.setColorAt(runway.count++,color.set(tint))
  }
  // City blocks, apron, parallel taxiway and connecting exits.
  stripe(-405,-703,740,760,.03,0x83918c)
  for (let i=0; i<=10; i++) {
    stripe(-766.5+73*i,-703,12,760,.06,0x48555e)
    stripe(-405,-1077.5+75*i,740,12,.075,0x48555e)
    for (let j=0;j<40;j++) {
      stripe(-766.5+73*i,-1068+j*18.75,.32,6,.12,0xffd886)
      stripe(-758+j*18.25,-1077.5+75*i,6,.32,.13)
    }
  }
  stripe(-174,180,144,500,.035,0x899397)
  stripe(-90,0,26,1170,.045,0x515c65)
  stripe(-90,0,.85,1150,.09,0xffc254)
  for (const z of [-570,-250,0,250,570]) {
    stripe(-59,z,72,24,.055,0x515c65)
    stripe(-59,z,62,.8,.1,0xffc254)
  }
  stripe(0,0,65,1250,.04,0x666e70)
  for (let z=-510; z<=510; z+=34) stripe(0,z,1.2,17)
  for (const side of [-1,1]) {
    stripe(side*26,0,.7,1230)
    for (const end of [-1,1]) for (let i=0; i<6; i++) stripe(side*(3+i*3.8),end*595,2,35)
    for (const z of [460,345,-345,-460]) stripe(side*12,z,5,32)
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
      new T.MeshLambertMaterial({map:new T.CanvasTexture(canvas),alphaTest:.5}))
    sign.rotation.x = -Math.PI/2
    if (end<0) sign.rotateZ(Math.PI)
    sign.position.set(0,.16,end*548)
    sign.receiveShadow = true
    scene.add(sign)
  }
  return (dt:number,position:T.Vector3)=>{
    advanceWater(dt)
    updateLights(position)
  }
}

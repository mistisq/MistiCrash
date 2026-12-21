import * as T from 'three'

import { runwayEnd } from './landmarks'

function pavement() {
  const canvas = document.createElement('canvas')
  canvas.width=512
  canvas.height=4096
  const ctx = canvas.getContext('2d')!
  const pixels = ctx.createImageData(canvas.width,canvas.height)
  const rand = T.MathUtils.seededRandom
  for (let i=0; i<pixels.data.length; i+=4) {
    const v = 56 + rand()*39
    pixels.data[i] = v
    pixels.data[i+1] = v+4
    pixels.data[i+2] = v+8
    pixels.data[i+3] = 255
  }
  ctx.putImageData(pixels,0,0)
  ctx.fillStyle='#151c2450'
  for (let x=0;x<512;x+=64) ctx.fillRect(x,0,1,4096)
  for (let y=0;y<4096;y+=42) ctx.fillRect(0,y,512,1)
  for (const end of [-1,1]) {
    ctx.save()
    ctx.translate(256,2048)
    ctx.scale(1,end)
    for (let i=0;i<450;i++) {
      const x = (rand()-.5)*57+(i%2 ? 32 : -32)
      const y = 985 + rand()*726
      const length = 48 + rand()*380
      const mark = ctx.createLinearGradient(0,y,0,y-length)
      mark.addColorStop(0,'rgba(10,12,15,.26)')
      mark.addColorStop(1,'rgba(10,12,15,0)')
      ctx.fillStyle = mark
      ctx.fillRect(x,y,1+rand()*4,-length)
    }
    ctx.restore()
  }
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

export function airport(scene:T.Scene) {
  const asphalt = new T.Mesh(new T.PlaneGeometry(56,2*runwayEnd).rotateX(-Math.PI/2),
    new T.MeshStandardMaterial({map:pavement(),roughness:.84,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}))
  asphalt.position.y = .085
  asphalt.receiveShadow = true
  scene.add(asphalt)
  const lights = new T.InstancedMesh(new T.SphereGeometry(1,8,6),new T.MeshBasicMaterial(),512)
  lights.count = 0
  scene.add(lights)
  const matrix = new T.Matrix4()
  function lamp(x:number,z:number,tint:T.Color,size=.78) {
    lights.setMatrixAt(lights.count,matrix.makeScale(size,size*.68,size).setPosition(x,.46,z))
    lights.setColorAt(lights.count++,tint)
  }
  const white = new T.Color(13,12,10), amber = new T.Color(10,4,.3)
  const red = new T.Color(14,.06,.02), green = new T.Color(.03,7,2), blue = new T.Color(.1,1.5,9)
  for (const side of [-1,1]) {
    for (let z=30-runwayEnd; z<runwayEnd; z+=30) lamp(side*29,z,Math.abs(z)>runwayEnd-450 ? amber : white)
    for (let x=-24; x<=24; x+=4) lamp(x,side*(runwayEnd-6),green)
    for (let z=90-runwayEnd; z<runwayEnd-60; z+=45) lamp(-90+side*12,z,blue,.38)
  }
  const first = lights.count
  for (const end of [-1,1]) for (let i=0;i<4;i++) lamp(-end*(40+i*6),end*(runwayEnd-300),red,1)
  return (position:T.Vector3)=>{
    // Four PAPI lamps straddle a three-degree glide slope at each approach.
    for (let i=0;i<8;i++) {
      const end = i<4 ? -1 : 1
      const distance = Math.max(1,position.z*end-(runwayEnd-300))
      const angle = T.MathUtils.radToDeg(Math.atan2(position.y,distance))
      lights.setColorAt(first+i,angle > 3.5-(i%4)/3 ? white : red)
    }
    lights.instanceColor!.needsUpdate = true
  }
}

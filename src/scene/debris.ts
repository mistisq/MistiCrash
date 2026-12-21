import * as T from 'three'
import type { Body } from 'cannon-es'
import { groundHeight } from './terrain'

export function debris(scene: T.Scene) {
  const chunks = Array.from({length:120},()=>({
    position:new T.Vector3(), velocity:new T.Vector3(), spin:new T.Vector3(),
    rotation:new T.Euler(), size:new T.Vector3(), life:0,
  }))
  // Thin, buckled scraps with an uneven shear line instead of solid chunks.
  const scrap = new T.BufferGeometry()
  scrap.setAttribute('position',new T.Float32BufferAttribute([
    -1,0,-.6, -.44,.6,-.86, .33,-.2,-.65, .98,.35,-.29,
    -.86,-.26,.74, -.27,.94,.43, .12,.23,.98, .84,.49,.28,
  ],3))
  scrap.setIndex([0,4,1,1,4,5,1,5,2,2,5,6,2,6,3,3,6,7])
  scrap.computeVertexNormals()
  const metal = new T.InstancedMesh(scrap,new T.MeshStandardMaterial({
    metalness:.52,roughness:.42,flatShading:true,side:T.DoubleSide,
  }),chunks.length)
  metal.count = 0
  metal.frustumCulled = false
  metal.castShadow = true
  scene.add(metal)
  const transform = new T.Object3D()
  const inherited = new T.Vector3()
  const color = new T.Color()
  for (let i=0; i<chunks.length; i++) {
    metal.setColorAt(i,color.set([0x9da8ad,0x534f4e,0xff6322,0xe1e6ec][i%4]))
  }
  let index = 0
  function scatter(body: Body) {
    inherited.copy(body.velocity).multiplyScalar(.72)
    for (let i=0; i<16; i++) {
      const p = chunks[index++ % chunks.length]
      p.life = 5 + Math.random()*3
      p.position.copy(body.position)
      p.velocity.randomDirection().multiplyScalar(8 + Math.random()*19)
      p.velocity.y = Math.abs(p.velocity.y) + 4
      p.velocity.add(inherited)
      p.spin.randomDirection().multiplyScalar(5 + Math.random()*13)
      p.size.set(.3 + Math.random()*.78,.07 + Math.random()*.15,.23 + Math.random()*.38)
    }
  }
  function update(dt: number) {
    metal.count = 0
    for (const p of chunks) {
      p.life -= dt
      if (p.life <= 0) continue
      p.velocity.y -= 9.81*dt
      p.velocity.multiplyScalar(Math.exp(-.35*dt))
      p.position.addScaledVector(p.velocity,dt)
      const floor = groundHeight(p.position.x,p.position.z) + .23
      if (p.position.y <= floor) {
        p.position.y = floor
        p.velocity.y = Math.abs(p.velocity.y)*.33
        p.velocity.multiplyScalar(.7)
        p.spin.multiplyScalar(.6)
      }
      p.rotation.x += p.spin.x*dt
      p.rotation.y += p.spin.y*dt
      p.rotation.z += p.spin.z*dt
      transform.position.copy(p.position)
      transform.rotation.copy(p.rotation)
      transform.scale.copy(p.size).multiplyScalar(Math.min(1,p.life*2))
      transform.updateMatrix()
      metal.setMatrixAt(metal.count++,transform.matrix)
    }
    if (metal.count) metal.instanceMatrix.needsUpdate = true
  }
  function clear() {
    for (const p of chunks) p.life = 0
    metal.count = index = 0
  }
  return { scatter,update,clear }
}

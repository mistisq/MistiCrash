import * as T from 'three'
import type { Vec3 } from 'cannon-es'

export function particles(scene: T.Scene) {
  const pool = Array.from({length:120},(_,i)=>{
    const mesh = new T.Mesh(new T.IcosahedronGeometry(1),
      new T.MeshBasicMaterial({color:[0xff7226,0xffcf61,0x46505a][i%3]}))
    mesh.visible = false
    scene.add(mesh)
    return { mesh, velocity:new T.Vector3(), life:0 }
  })
  let index = 0
  function burst(point: Vec3) {
    for (let i=0; i<20; i++) {
      const p = pool[index++ % pool.length]
      p.mesh.position.copy(point)
      p.velocity.randomDirection().multiplyScalar(18)
      p.velocity.y += 12
      p.life = 1 + Math.random()
    }
  }
  function update(dt: number) {
    for (const p of pool) {
      p.life -= dt
      p.mesh.visible = p.life > 0
      if (!p.mesh.visible) continue
      p.mesh.position.addScaledVector(p.velocity,dt)
      p.velocity.y -= 14*dt
      p.mesh.scale.setScalar(p.life*.55)
    }
  }
  return { burst,update }
}

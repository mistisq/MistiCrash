import { Body, Box, Material, GSSolver, Heightfield, Quaternion, Vec3, World } from 'cannon-es'

import { structures } from '../scene/landmarks'
import { buildings } from '../scene/island'

export function createWorld(heights: number[][], spacing: number) {
  const solver = new GSSolver()
  solver.iterations = 24
  const world = new World({ gravity: new Vec3(0, -9.81, 0), solver })
  const half = (heights.length - 1) * spacing / 2
  const ground = new Body({
    material: new Material({friction:.4}),
    shape: new Heightfield(heights, { elementSize: spacing }),
    position: new Vec3(-half, 0, half),
  })
  ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0)
  world.addBody(ground)
  // Group nearby static shapes so broadphase cost follows districts, not windows or cables.
  const cells = new Map<string,Body>()
  function solid(x:number,y:number,z:number,w:number,h:number,d:number,angle=0) {
    const key = Math.floor(x/320)+','+Math.floor(z/320)
    let cell = cells.get(key)
    if (!cell) {
      cell = new Body({position:new Vec3(x,y,z)})
      cells.set(key,cell)
    }
    const offset = new Vec3(x,y,z).vsub(cell.position)
    cell.addShape(new Box(new Vec3(w/2,h/2,d/2)),offset,new Quaternion().setFromEuler(angle,0,0))
  }
  for (const {x,z,w,d,h,base} of buildings) solid(x,base+h/2,z,w,h,d)
  for (const {x,y,z,w,h,d,angle} of structures) solid(x,y,z,w,h,d,angle)
  for (const body of cells.values()) world.addBody(body)
  return world
}

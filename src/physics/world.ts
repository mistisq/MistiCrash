import { Body, Box, Material, GSSolver, Heightfield, Vec3, World } from 'cannon-es'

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
  for (const {x,z,w,d,h,base} of buildings) {
    world.addBody(new Body({
      shape:new Box(new Vec3(w/2,h/2,d/2)), position:new Vec3(x,base+h/2,z),
    }))
  }
  return world
}

import { Body, GSSolver, Heightfield, Vec3, World } from 'cannon-es'

export function createWorld(heights: number[][], spacing: number) {
  const solver = new GSSolver()
  solver.iterations = 24
  const world = new World({ gravity: new Vec3(0, -9.81, 0), solver })
  const half = (heights.length - 1) * spacing / 2
  const ground = new Body({
    shape: new Heightfield(heights, { elementSize: spacing }),
    position: new Vec3(-half, 0, half),
  })
  ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0)
  world.addBody(ground)
  return world
}

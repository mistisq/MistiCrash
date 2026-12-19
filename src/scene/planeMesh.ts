import * as T from 'three'
import { parts, type Part } from '../types'

export function planeMesh(scene: T.Scene) {
  const groups = {} as Record<Part,T.Group>
  for (const name of parts) {
    groups[name] = new T.Group()
    groups[name].name = name
    scene.add(groups[name])
  }
  const white = 0xf8fafc, orange = 0xff5016, dark = 0x12263b
  function add(group: T.Group, geometry: T.BufferGeometry, color: number, x=0,y=0,z=0) {
    const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial({color}))
    mesh.position.set(x,y,z)
    group.add(mesh)
    return mesh
  }
  function tube(group: T.Group, profile: [number,number][], color: number) {
    const shape = profile.map(([z,r]) => new T.Vector2(r,z))
    add(group,new T.LatheGeometry(shape,40),color).rotation.x = Math.PI/2
  }
  const { fuselage, tail } = groups
  tube(fuselage,[[-18,0],[-17.6,.9],[-16,1.65],[-13,2],[9,2],[12,1.7],[16,.65],[17,0]],white)
  tube(fuselage,[[8,2.01],[9,2.01],[12,1.71],[16,.66],[17,.01]],orange)
  tube(fuselage,[[7,2.015],[7.65,2.015]],dark)
  add(fuselage,new T.SphereGeometry(1,24,14),dark,0,.72,-15.7).scale.set(1.55,1,1.25)

  function panel(group: T.Group, points: number[][], thickness: number, color: number) {
    const shape = new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)))
    const geometry = new T.ExtrudeGeometry(shape,{depth:thickness,bevelEnabled:false})
    geometry.translate(0,0,-thickness/2)
    return add(group,geometry,color)
  }
  const fin = panel(tail,[[-5,-1],[1,5.4],[3,5.4],[2,-2]],.46,orange)
  fin.rotation.y = -Math.PI/2
  panel(tail,[[-3,-1],[1.6,4],[2.9,3],[.3,-1]],.48,white).rotation.y = -Math.PI/2

  for (const s of [-1,1]) {
    const wing = s<0 ? groups.leftWing : groups.rightWing
    const engine = s<0 ? groups.leftEngine : groups.rightEngine
    for (let z=-12; z<7; z+=.85)
      add(fuselage,new T.BoxGeometry(.1,.45,.32),dark,s*1.97,.35,z)
    add(fuselage,new T.BoxGeometry(.1,.28,20),orange,s*1.97,-.48,-2)
    panel(wing,[[-9*s,-5],[8*s,2.6],[8*s,4.1],[-9*s,2]],.52,white).rotation.x = Math.PI/2
    panel(wing,[[-7*s,1],[7.9*s,3.3],[8*s,4.1],[-7*s,2.35]],.54,0x98aabb).rotation.x = Math.PI/2
    const tip = panel(wing,[[2.5,0],[4,2],[4.8,2],[4.1,-.2]],.22,orange)
    tip.rotation.y = -Math.PI/2
    tip.position.x = 8*s
    panel(tail,[[0,-3],[7*s,.6],[7*s,2],[0,.6]],.32,white).rotation.x = Math.PI/2
    tube(engine,[[-2.3,1.22],[-2,1.32],[.8,1.3],[2,.9]],orange)
    tube(engine,[[-2.32,0],[-2.32,1.23],[-2,1.34]],0xaebccc)
    tube(engine,[[-2.34,0],[-2.34,1.07]],dark)
    tube(engine,[[1.6,.91],[2.5,.66],[2.5,0]],dark)
    add(engine,new T.BoxGeometry(.48,1.8,2.6),white,0,1.25,1)
  }
  return groups
}

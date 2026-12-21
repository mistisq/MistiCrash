import { gearMounts, type Vector } from './index'

export const models = ['airliner','fighter','cargo','business','bush'] as const
export type Model = typeof models[number]

// Shared design coordinates for the mesh, colliders, gear and camera.
// Scale converts to metres. Speeds are in m/s and mass is relative to the airliner.
type Design = {
  name:string; scale:number; radius:number; span:number; wingY:number; wingZ:number
  engine:Vector; engineSize:Vector; mounts:Vector[]; eye:Vector
  mass:number; idle:number; max:number; cruise:number; lift:number
  response:number; pitch:number; roll:number; acceleration:number
}

export const fleet:Record<Model,Design> = {
  airliner:{
    name:'Airliner',scale:1,radius:2,span:18,wingY:0,wingZ:1,
    engine:[7,-1.8,-2],engineSize:[2.5,2.5,4],mounts:gearMounts,eye:[-.18,.59,-16.25],
    mass:1,idle:28,max:128,cruise:68,lift:22,response:5,pitch:.58,roll:1.15,acceleration:.55,
  },
  fighter:{
    name:'Fighter',scale:.54,radius:1.45,span:12,wingY:0,wingZ:2,
    engine:[1.5,-.37,6],engineSize:[2.35,2.4,17],mounts:[[0,-1.1,-9],[-3.6,0,2.6],[3.6,0,2.6]],eye:[0,1.88,-7.8],
    mass:.34,idle:42,max:430,cruise:112,lift:29,response:8,pitch:1.02,roll:2.55,acceleration:.38,
  },
  cargo:{
    name:'Cargo',scale:1.56,radius:2.65,span:20,wingY:1.85,wingZ:0,
    engine:[7,-.65,-2.7],engineSize:[3.1,3.1,5.4],mounts:[[0,-2.2,-11],[-2.65,-1.55,2],[2.65,-1.55,2]],eye:[-.4,1.25,-15.5],
    mass:3.8,idle:31,max:139,cruise:74,lift:18,response:2.1,pitch:.35,roll:.67,acceleration:.24,
  },
  business:{
    name:'Business',scale:.56,radius:1.68,span:16,wingY:-.7,wingZ:2,
    engine:[2.95,.65,8.75],engineSize:[2.15,2.15,5.1],mounts:[[0,-1.35,-10],[-3.6,-.8,3],[3.6,-.8,3]],eye:[-.27,.68,-15.1],
    mass:.24,idle:30,max:246,cruise:88,lift:30,response:5.7,pitch:.82,roll:1.42,acceleration:.71,
  },
  bush:{
    name:'Bush',scale:.295,radius:2.2,span:22,wingY:2.08,wingZ:-2,
    engine:[0,-.18,-14],engineSize:[3.65,3.5,5],mounts:[[0,-1.6,-10],[-3.85,-1.42,1],[3.85,-1.42,1]],eye:[-.46,1.98,-6.84],
    mass:.065,idle:10,max:65,cruise:32,lift:32,response:6.6,pitch:.77,roll:1.78,acceleration:.6,
  },
}

export const cargoPodOffset:Vector = [6.1,.2,1.9]
export function wingCenter(model:Model) {
  const {span,radius} = fleet[model]
  return (span+radius)/2
}

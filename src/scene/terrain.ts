import * as T from 'three'

export const spacing = 24
const n = 200
const half = spacing * n / 2
function elevation(x: number, z: number) {
  const edge = Math.max(Math.abs(x) - 150, Math.abs(z) - 960, 0)
  const ridge = Math.sin(.007*x + .004*z) + Math.cos(.009*z - .003*x)
  const rock = Math.sin(.021*x + .013*z) + Math.cos(.031*z) + Math.sin(x*z)
  return Math.min(1, edge / 650) * (440 + ridge * 139 + rock * 36)
}

export const heights = Array.from({ length: n+1 }, (_, i) =>
  Array.from({ length: n+1 }, (_, j) => elevation(i*spacing-half, half-j*spacing)))

export function terrain(scene: T.Scene) {
  const positions: number[] = []
  const colors: number[] = []
  const color = new T.Color()
  function triangle(i: number, j: number, sign: number) {
    const a = heights[i][j], b = heights[i+sign][j], c = heights[i][j+sign]
    const x = i*spacing-half, z = half-j*spacing
    positions.push(x,a,z, x+sign*spacing,b,z, x,c,z-sign*spacing)
    const h = (a+b+c)/3
    color.set(h > 460 ? 0xf2f8ff : h > 275 ? 0x708198 : h > 95 ? 0x426863 :
      h > 0 ? 0x548352 : 0x91ad60)
    color.multiplyScalar(.94 + .06 * Math.cos(i*17+j*5))
    for (let k=0; k<3; k++) colors.push(color.r,color.g,color.b)
  }
  for (let i=0; i<n; i++) for (let j=0; j<n; j++) {
    triangle(i,j,1)
    triangle(i+1,j+1,-1)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors,3))
  geo.computeVertexNormals()
  scene.add(new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true })))

  const trees = new T.InstancedMesh(new T.ConeGeometry(1,1,6), new T.MeshStandardMaterial(), 5500)
  const matrix = new T.Matrix4()
  const rand = T.MathUtils.seededRandom
  for (let i=0; i<trees.count; i++) {
    const x = (85 + rand()**2 * 620) * (rand()>.5 ? 1 : -1)
    const z = rand()*2300 - 1150
    const height = 7 + rand()*16
    const y = heights[Math.round((x+half)/spacing)][Math.round((half-z)/spacing)]
    matrix.makeScale(height*.24,height,height*.24).setPosition(x,y+height*.34,z)
    trees.setMatrixAt(i,matrix)
    trees.setColorAt(i,color.set(rand()>.5 ? 0x205745 : 0x347454))
  }
  scene.add(trees)

  function stripe(x: number,z: number,w: number,l: number,y=.14,tint=0xfffbea) {
    const mesh = new T.Mesh(new T.PlaneGeometry(w,l), new T.MeshBasicMaterial({color:tint}))
    mesh.rotation.x = -Math.PI/2
    mesh.position.set(x,y,z)
    scene.add(mesh)
  }
  stripe(0,0,65,1250,.04,0x666e70)
  stripe(0,0,56,1240,.08,0x39424c)
  for (let z=-510; z<=510; z+=34) stripe(0,z,1.2,17)
  for (const side of [-1,1]) {
    stripe(side*26,0,.7,1230)
    for (let i=0; i<6; i++) stripe(side*(3+i*3.8),595,2,35)
    for (const z of [460,345,-345,-460]) stripe(side*12,z,5,32)
    for (let z=-600; z<=600; z+=40) stripe(side*30,z,2,2,.18,0xffcb62)
  }
}

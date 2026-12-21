import * as T from 'three'

// Follow the cut edge of the actual skin. The two halves have independent
// sections so the ribs and torn lips travel with their respective bodies.
export function fractureFace(edge:T.Vector3[], inward:T.Vector3, depth:number) {
  const positions:number[] = [], colors:number[] = []
  const center = edge.reduce((p,v)=>p.add(v),new T.Vector3()).divideScalar(edge.length)
  const metal = new T.Color(0x9da9ad), dark = new T.Color(0x28313b)
  const primer = new T.Color(0x9c8857), cavity = new T.Color(0x111922)
  function inset(p:T.Vector3,scale:number,z:number) {
    return p.clone().lerp(center,1-scale).addScaledVector(inward,z*depth)
  }
  function triangle(a:T.Vector3,b:T.Vector3,c:T.Vector3,color:T.Color) {
    for (const p of [a,b,c]) {
      positions.push(p.x,p.y,p.z)
      colors.push(color.r,color.g,color.b)
    }
  }
  function quad(a:T.Vector3,b:T.Vector3,c:T.Vector3,d:T.Vector3,color:T.Color) {
    triangle(a,b,c,color)
    triangle(a,c,d,color)
  }
  for (let i=0;i<edge.length;i++) {
    const a = edge[i], b = edge[(i+1)%edge.length]
    quad(a,b,inset(b,.88,1),inset(a,.88,1),dark)
    triangle(inset(a,.88,1),inset(b,.88,1),inset(center,0,1),cavity)
    for (const z of [.12,.68]) {
      quad(inset(a,1,z),inset(b,1,z),inset(b,.73,z),inset(a,.73,z),z<.5 ? metal : primer)
      quad(inset(a,.73,z),inset(b,.73,z),inset(b,.73,z+.09),inset(a,.73,z+.09),dark)
    }
    if (i%4===0) {
      quad(inset(a,.81,-.12),inset(b,.81,-.12),inset(b,.81,1),inset(a,.81,1),primer)
    }
    // Alternating curled shards leave gaps through which the web is visible.
    const length = .12+.38*Math.abs(Math.sin(i*13.7))
    const fold = .97+.13*Math.sin(i*9.1)
    const tip = inset(a.clone().lerp(b,.4),fold,-length)
    triangle(a,b,tip,i%3 ? metal : dark)
    if (i%3===0) triangle(b,tip,inset(b,.82,-length*.6),primer)
  }
  // Spar webs run across the opening between opposite sides of the contour.
  for (const f of [.16,.31,.5,.69,.84]) {
    const i = Math.round(f*edge.length/2)
    const a = edge[i], b = edge[edge.length-i]
    const width = edge[i+1].clone().sub(a).normalize().multiplyScalar(.045)
    const p = inset(a,.86,.32), q = inset(b,.86,.32)
    quad(p,q,q.clone().add(width),p.clone().add(width),metal)
    quad(p,q,inset(b,.86,.94),inset(a,.86,.94),primer)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.computeVertexNormals()
  const face = new T.Mesh(geometry,new T.MeshStandardMaterial({
    side:T.DoubleSide,vertexColors:true,roughness:.55,metalness:.53,
  }))
  face.visible = false
  return face
}

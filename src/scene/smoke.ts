import * as T from 'three'

// Bake soft, overlapping lobes once. Each billboard rotates and expands independently.
function puffTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  for (let i=0; i<65; i++) {
    const angle = i*2.4, distance = Math.sqrt(i/65)*43
    const x = 64 + Math.cos(angle)*distance, y = 64 + Math.sin(angle)*distance
    const radius = 19 + (43-distance)*.5
    const shade = Math.round(185-y*.92 + 22*Math.sin(i))
    const gradient = ctx.createRadialGradient(x,y,0,x,y,radius)
    gradient.addColorStop(0,`rgba(${shade},${shade},${shade},.84)`)
    gradient.addColorStop(1,`rgba(${shade},${shade},${shade},0)`)
    ctx.fillStyle = gradient
    ctx.fillRect(x-radius,y-radius,radius*2,radius*2)
  }
  return new T.CanvasTexture(canvas)
}

export function smoke(scene: T.Scene, vapor=false) {
  const clouds = Array.from({length:512},()=>({
    position:new T.Vector3(), velocity:new T.Vector3(), life:0, duration:0, angle:0, size:0,
  }))
  const geometry = new T.PlaneGeometry()
  const opacity = new T.InstancedBufferAttribute(new Float32Array(clouds.length),1)
  geometry.setAttribute('opacityFactor',opacity)
  const material = new T.ShaderMaterial({
    uniforms:{ puff:{value:puffTexture()}, tint:{value:vapor ? new T.Vector3(2.8,3.4,4) : new T.Vector3(.12,.13,.15)} },
    transparent:true, depthWrite:false,
    vertexShader:`
      attribute float opacityFactor;
      varying float alpha;
      varying vec2 tex;
      void main(){
        tex = uv;
        vec4 center = modelViewMatrix * instanceMatrix[3];
        alpha = opacityFactor * smoothstep(5.,32.,-center.z);
        center.xy += mat2(instanceMatrix) * position.xy;
        gl_Position = projectionMatrix * center;
      }`,
    fragmentShader:`
      uniform sampler2D puff;
      uniform vec3 tint;
      varying float alpha;
      varying vec2 tex;
      void main(){
        vec4 cloud = texture2D(puff,tex);
        gl_FragColor = vec4(cloud.rgb * tint,cloud.a * alpha);
        #include <colorspace_fragment>
      }`,
  })
  const batch = new T.InstancedMesh(geometry,material,clouds.length)
  batch.frustumCulled = false
  batch.count = 0
  scene.add(batch)
  const matrix = new T.Matrix4()
  const scale = new T.Vector3()
  let index = 0
  function emit(point: T.Vector3,size: number,fall=0) {
    const p = clouds[index++ % clouds.length]
    p.life = p.duration = vapor ? .85 : 3 + Math.random()*1.2
    p.position.copy(point)
    if (vapor) {
      p.velocity.set(0,-fall,0)
    } else {
      p.velocity.randomDirection().multiplyScalar(2)
      p.velocity.y += 6
      p.velocity.x += 2
    }
    p.angle = Math.random()*Math.PI*2
    p.size = vapor ? size : size*(.8 + Math.random()*.45)
  }
  function update(dt: number) {
    batch.count = 0
    for (const p of clouds) {
      p.life -= dt
      if (p.life <= 0) continue
      const age = 1-p.life/p.duration
      p.velocity.y += dt*(vapor ? -2 : 1.4)
      p.position.addScaledVector(p.velocity,dt)
      const diameter = p.size*(vapor ? 1.7+2.4*age : 4+13*Math.sqrt(age))
      matrix.makeRotationZ(p.angle + Math.sin(p.angle)*age*2)
      matrix.scale(scale.setScalar(diameter)).setPosition(p.position)
      batch.setMatrixAt(batch.count,matrix)
      opacity.setX(batch.count++,(vapor ? .45 : .75)*(1-age)**1.5)
    }
    if (batch.count) opacity.needsUpdate = batch.instanceMatrix.needsUpdate = true
  }
  function clear() {
    for (const p of clouds) p.life = 0
    batch.count = index = 0
  }
  return { emit,update,clear }
}

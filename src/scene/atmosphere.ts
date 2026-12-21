import * as T from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js'

export const sunlight = new T.Vector3(.33,.17,-1).normalize()
export const horizon = new T.Color(0xffd3b3)

function cloudBanks(scene:T.Scene) {
  // A bank has depth in world space. Each overlapping puff has a soft, noisy edge.
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const rand = T.MathUtils.seededRandom
  rand(351)
  for (let i=0;i<130;i++) {
    const angle = i*2.4, r = 45*Math.sqrt(rand())
    const x = 64+r*Math.cos(angle), y = 64+r*Math.sin(angle)
    const size = (60-r)*(.58+rand()*.42)
    const g = ctx.createRadialGradient(x,y,0,x,y,size)
    g.addColorStop(0,'rgba(255,255,255,.57)')
    g.addColorStop(1,'rgba(255,255,255,0)')
    ctx.fillStyle=g
    ctx.fillRect(x-size,y-size,size*2,size*2)
  }
  const material = new T.ShaderMaterial({
    uniforms:{puff:{value:new T.CanvasTexture(canvas)},horizon:{value:horizon}},
    transparent:true,depthWrite:false,
    vertexShader:`
      varying vec2 tex;
      varying float distanceToEye;
      void main() {
        vec4 p = modelViewMatrix * instanceMatrix[3];
        distanceToEye = length(p.xyz);
        p.xy += position.xy * vec2(instanceMatrix[0].x,instanceMatrix[1].y);
        tex = uv;
        gl_Position = projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec2 tex;
      varying float distanceToEye;
      uniform sampler2D puff;
      uniform vec3 horizon;
      void main() {
        float density = texture2D(puff,tex).a;
        vec3 c = mix(vec3(.39,.40,.49),vec3(2.,1.53,1.12),smoothstep(.15,.8,tex.y));
        c += vec3(.65,.35,.13)*(1.-density);
        c = mix(c,horizon,smoothstep(2400.,13200.,distanceToEye));
        float fade = smoothstep(14.,115.,distanceToEye)*(1.-smoothstep(11000.,16400.,distanceToEye));
        gl_FragColor = vec4(c,.68*density*fade);
        #include <colorspace_fragment>
      }`,
  })
  const clouds = new T.InstancedMesh(new T.PlaneGeometry(),material,320)
  const matrix = new T.Matrix4()
  for (let i=0;i<32;i++) {
    const x = rand()*20000-10000, y = 680+rand()*1250, z = rand()*20000-10000
    for (let j=0;j<10;j++) {
      const dx = rand()-.5, size = 130+rand()*150
      matrix.makeScale(size*1.6,size*.85,1)
      matrix.setPosition(x+dx*480,y+rand()*45-Math.abs(dx)*90,z+rand()*200)
      clouds.setMatrixAt(i*10+j,matrix)
    }
  }
  clouds.frustumCulled = false
  scene.add(clouds)
  return (dt:number)=>{
    if (!dt) return
    for (let i=0;i<clouds.count;i++) {
      clouds.getMatrixAt(i,matrix)
      matrix.elements[12] += dt*9
      if (matrix.elements[12]>12000) matrix.elements[12] -= 24000
      clouds.setMatrixAt(i,matrix)
    }
    clouds.instanceMatrix.needsUpdate = true
  }
}

export function atmosphere(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.PerspectiveCamera) {
  const mobile = matchMedia('(any-pointer: coarse)').matches
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  scene.fog = new T.FogExp2(horizon,.0001375)
  const sky = new T.Mesh(new T.SphereGeometry(18000,32,24), new T.ShaderMaterial({
    side:T.BackSide, depthWrite:false,
    uniforms:{horizon:{value:horizon},sunlight:{value:sunlight}},
    vertexShader:`
      varying vec3 direction;
      void main(){
        direction = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader:`
      uniform vec3 horizon,sunlight;
      varying vec3 direction;
      void main(){
        vec3 ray = normalize(direction);
        float sun = max(dot(ray,sunlight),0.);
        vec3 c = mix(horizon,vec3(.075,.29,.60),smoothstep(0.,.34,ray.y));
        c = mix(c,vec3(.065,.083,.095),smoothstep(0.,.15,-ray.y));
        c += vec3(1.,.46,.15)*(.33*pow(sun,12.)+1.35*pow(sun,280.)+32.*smoothstep(.99983,.99992,sun));
        gl_FragColor = vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  }))
  // Capture only the sky and ground gradient, before attaching moving objects.
  const environment = new T.Scene()
  environment.add(sky)
  const generator = new T.PMREMGenerator(renderer)
  scene.environment = generator.fromScene(environment,0,.1,20800,{size:mobile ? 128 : 256}).texture
  generator.dispose()
  scene.environmentIntensity = .68
  const sun = new T.DirectionalLight(0xffce93,3.35)
  sun.castShadow = true
  const resolution = mobile ? 1024 : 2048
  sun.shadow.mapSize.set(resolution,resolution)
  Object.assign(sun.shadow.camera,{left:-82,right:82,top:82,bottom:-82,near:1,far:1540})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias = .045
  sun.shadow.bias = -.000035
  scene.add(sky,sun,sun.target,new T.HemisphereLight(0xc5ddff,0xc99874,.92))
  const drift = cloudBanks(scene)

  const composer = new EffectComposer(renderer)
  const bloom = new UnrealBloomPass(new T.Vector2(1,1),.23,.38,.82)
  const fxaa = new ShaderPass(FXAAShader)
  composer.addPass(new RenderPass(scene,camera))
  composer.addPass(bloom)
  composer.addPass(new OutputPass())
  composer.addPass(fxaa)
  function resize() {
    const w = Math.max(1,innerWidth), h = Math.max(1,innerHeight)
    camera.aspect = w/h
    camera.updateProjectionMatrix()
    const ratio = Math.min(devicePixelRatio,1.5,Math.sqrt((mobile ? 1050000 : 3100000)/(w*h)))
    renderer.setPixelRatio(ratio)
    renderer.setSize(w,h,false)
    const size = renderer.getDrawingBufferSize(new T.Vector2())
    composer.setSize(size.x,size.y)
    const scale = Math.min(1,(mobile ? 640 : 1200)/Math.max(size.x,size.y))
    bloom.setSize(Math.round(size.x*scale),Math.round(size.y*scale))
    fxaa.uniforms.resolution.value.set(1/size.x,1/size.y)
  }
  resize()
  window.addEventListener('resize',resize)
  return (position:T.Vector3,dt:number)=>{
    sun.target.position.copy(position)
    sun.position.copy(position).addScaledVector(sunlight,285)
    sky.position.copy(camera.position)
    drift(dt)
    composer.render(dt)
  }
}

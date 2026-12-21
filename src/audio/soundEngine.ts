// Create the audio graph only after a user gesture.
function graph(ctx:AudioContext) {
  const master = ctx.createGain()
  master.gain.value = 0
  master.connect(ctx.destination)
  const noise = ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate)
  const samples = noise.getChannelData(0)
  for (let i=0; i<samples.length; i++) samples[i] = Math.random()*2-1

  function gain(value=0) {
    const node = ctx.createGain()
    node.gain.value = value
    node.connect(master)
    return node
  }
  function tone(hz:number,output:GainNode,type:OscillatorType='sine') {
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.value = hz
    osc.connect(output)
    osc.start()
    return osc
  }
  const jet = gain(), motor = gain(), warning = gain()
  const roar = ctx.createBufferSource()
  roar.buffer = noise
  roar.loop = true
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  roar.connect(filter).connect(jet)
  const hiss = gain()
  const highpass = ctx.createBiquadFilter()
  highpass.type = 'highpass'
  highpass.frequency.value = 2400
  roar.connect(highpass).connect(hiss)
  roar.start()
  const turbine = ctx.createGain()
  turbine.gain.value = .085
  turbine.connect(jet)
  const whine = tone(130,turbine)
  const servo = tone(340,motor,'triangle')
  const alarmTone = tone(850,warning)
  let cents = 0
  function slowMotion(enabled:boolean) {
    cents = enabled ? -300 : 0
    for (const source of [roar,whine,servo,alarmTone]) {
      source.detune.setTargetAtTime(cents,ctx.currentTime,.06)
    }
  }
  let lastBoom = -1
  function impact() {
    const now = ctx.currentTime
    if (now-lastBoom<.14) return
    lastBoom = now
    const envelope = gain(.58)
    envelope.gain.exponentialRampToValueAtTime(.001,now+1.1)
    const hit = ctx.createBufferSource()
    hit.buffer = noise
    hit.detune.value = cents
    hit.connect(envelope)
    hit.start(now,0,.45)
    for (const hz of [102,443,713]) {
      const note = tone(hz,envelope,'triangle')
      note.detune.value = cents
      note.frequency.exponentialRampToValueAtTime(hz<200 ? 28 : hz*.75,now+.4)
      note.stop(now+1.1)
    }
  }
  function mix(enabled:boolean,thrust:number,moving:boolean,alarm:boolean,vent=0) {
    const now = ctx.currentTime
    master.gain.setTargetAtTime(enabled ? .28 : 0,now,.022)
    jet.gain.setTargetAtTime(thrust<0 ? 0 : .32+.73*thrust,now,.2)
    thrust = Math.max(0,thrust)
    filter.frequency.setTargetAtTime(270+thrust*1050,now,.24)
    whine.frequency.setTargetAtTime(78+thrust*140,now,.25)
    servo.frequency.setTargetAtTime(360+40*Math.sin(now*12),now,.02)
    hiss.gain.setTargetAtTime(vent,now,.045)
    motor.gain.setTargetAtTime(moving ? .23 : 0,now,.03)
    warning.gain.setTargetAtTime(alarm && now%.74<.21 ? .24 : 0,now,.012)
  }
  function silence() { master.gain.setTargetAtTime(0,ctx.currentTime,.012) }
  return { mix,impact,silence,slowMotion }
}

export function soundEngine() {
  let ctx:AudioContext | undefined
  let audio:ReturnType<typeof graph> | undefined
  let muted = false, slow = false
  function unlock() {
    if (!window.AudioContext || muted) return
    if (!ctx) {
      ctx = new AudioContext()
      audio = graph(ctx)
      audio.slowMotion(slow)
    }
    if (ctx.state === 'suspended') void ctx.resume().catch(()=>{})
  }
  return {
    unlock,
    slowMotion(enabled:boolean) {
      slow = enabled
      audio?.slowMotion(enabled)
    },
    silence() { audio?.silence() },
    toggle() {
      muted = !muted
      if (muted) audio?.silence()
      else unlock()
      return muted
    },
    impact() { if (!muted) audio?.impact() },
    update(paused:boolean,thrust:number,moving:boolean,alarm:boolean,vent=0) {
      audio?.mix(!muted && !paused,thrust,moving,alarm,vent)
    },
  }
}

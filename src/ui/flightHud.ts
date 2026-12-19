import type { Controls } from '../types'
import './style.css'

export function flightHud(reset: () => void) {
  const root = document.querySelector('main')!
  root.innerHTML = `
    <header><strong><svg viewBox="0 0 32 32" width="30" height="30" fill="currentColor" aria-hidden="true">
    <path d="M14 11V5Q16 -3 18 5V11L30 19V22L18 18V26L23 29V31L16 30L9 31V29L14 26V18L2 22V19Z"/></svg>Misti<span>Crash</span></strong>
    <div><button id="pause">Start flight</button> <button id="reset" title="Reset (R)">↻ Reset</button></div></header>
    <aside><i></i><b>Alpine Valley</b> &nbsp; / &nbsp; RWY 36</aside>
    <footer><section>
      <label>Airspeed<output></output></label><label>Altitude<output></output></label>
      <label>Integrity<output></output></label>
    </section><nav><kbd>↑ ↓</kbd> Pitch <kbd>← →</kbd> Bank <kbd>W S</kbd> Speed <kbd>P</kbd> Pause</nav></footer>`
  const pause = root.querySelector<HTMLButtonElement>('#pause')!
  const status = root.querySelector('b')!
  const values = root.querySelectorAll('output')
  const keys = new Set<string>()
  let paused = true
  function toggle(value: boolean) {
    paused = value
    pause.textContent = paused ? 'Resume' : 'Ⅱ  Pause'
    keys.clear()
  }
  function restart() {
    reset()
    toggle(false)
  }
  pause.onclick = () => toggle(!paused)
  root.querySelector<HTMLButtonElement>('#reset')!.onclick = restart
  window.addEventListener('blur',()=>{ if (!paused) toggle(true) })
  window.addEventListener('keydown',e=>{
    if (e.altKey || e.metaKey || e.ctrlKey || e.repeat) return
    if (e.code === 'KeyP') toggle(!paused)
    if (e.code === 'KeyR') restart()
    if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyS'].includes(e.code)) {
      e.preventDefault()
      if (paused) toggle(false)
      keys.add(e.code)
    }
  })
  window.addEventListener('keyup',e=>keys.delete(e.code))
  const axis = (a:string,b:string) => Number(keys.has(a))-Number(keys.has(b))
  function controls(): Controls {
    return { pitch:axis('ArrowDown','ArrowUp'),roll:axis('ArrowRight','ArrowLeft'),throttle:axis('KeyW','KeyS') }
  }
  function update(speed:number, altitude:number, broken:number, crashed:boolean) {
    status.textContent = crashed ? 'Impact · R to reset' : 'Alpine Valley'
    values[0].textContent = Math.round(speed*1.944)+' kt'
    values[1].textContent = Math.round(altitude*3.281)+' ft'
    values[2].textContent = (100-20*broken)+'%'
  }
  return { controls,update,restart,get paused(){ return paused } }
}

export const parts = ['fuselage', 'leftWing', 'rightWing', 'tail', 'leftEngine', 'rightEngine'] as const
export type Part = typeof parts[number]
export type Vector = [number, number, number]
export type Controls = { pitch: number; roll: number; throttle: number }

export const failures = ['Engine Fire', 'Left Wing Snap', 'Tail Snap', 'Gear Failure', 'Bird Strike', 'Fuel Explosion', 'Nose Dive', 'Hydraulic Failure'] as const
export type Failure = typeof failures[number]

export const gearMounts: Vector[] = [[0,-1.6,-11],[-3.6,-.15,2.8],[3.6,-.15,2.8]]
export const axleY = -4.3, wheelRadius = .62

export const parts = ['fuselage', 'leftWing', 'rightWing', 'tail', 'leftEngine', 'rightEngine'] as const
export type Part = typeof parts[number]
export type Vector = [number, number, number]
export type Controls = { pitch: number; roll: number; throttle: number }

export const failures = ['Engine Fire', 'Detach Left Wing', 'Detach Tail', 'Bird Strike', 'Nose Dive'] as const
export type Failure = typeof failures[number]

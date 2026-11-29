import { LottieMotion } from './LottieMotion'

export function SuccessMark({ size = 22 }: { size?: number }) {
  return <LottieMotion asset="checkmark" size={size} fallback={
    <svg viewBox="-285 -215 590 425" width={size} height={size} fill="none">
      <path d="M-220 0 -80 150 240 -140" stroke="currentColor" strokeWidth="34" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  } />
}

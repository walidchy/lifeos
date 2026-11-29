export function SuccessMark({ size = 22 }: { size?: number }) {
  return <svg className="success-mark" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" aria-hidden="true">
    <circle cx="12" cy="12" r="9.25" strokeWidth="1.25" opacity=".55" />
    <path d="M7.75 12.25 10.5 15 16.25 9" pathLength="1" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
}

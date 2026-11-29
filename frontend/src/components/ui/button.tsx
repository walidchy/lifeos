import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import type { ComponentProps } from 'react'
import { cn } from '../../lib/utils'

const variants = cva('button', { variants: {
  variant: { default: 'button-primary', outline: 'button-outline', ghost: 'button-ghost', danger: 'button-danger' },
  size: { default: '', sm: 'button-sm', icon: 'button-icon' },
}, defaultVariants: { variant: 'default', size: 'default' } })

export function Button({ asChild, className, variant, size, busy = false, disabled, children, ...props }: ComponentProps<'button'> & VariantProps<typeof variants> & { asChild?: boolean; busy?: boolean }) {
  const Component = asChild ? Slot : 'button'
  const showProgress = busy && !asChild
  return <Component className={cn(variants({ variant, size }), className)} {...props} disabled={disabled || showProgress || undefined} aria-busy={showProgress || undefined}>
    {showProgress ? <><span className="button-spinner" aria-hidden="true" />{children}</> : children}
  </Component>
}

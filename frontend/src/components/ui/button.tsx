import { Slot } from '@radix-ui/react-slot'
import type { ComponentProps } from 'react'

type ButtonProps = ComponentProps<'button'> & {
  asChild?: boolean; busy?: boolean; variant?: 'default' | 'outline' | 'ghost' | 'danger'; size?: 'default' | 'sm' | 'icon';
}

export function Button({ asChild, className, variant = 'default', size = 'default', busy = false, disabled, children, ...props }: ButtonProps) {
  const Component = asChild ? Slot : 'button'
  const showProgress = busy && !asChild
  const classes = ['button', `button-${variant === 'default' ? 'primary' : variant}`, size !== 'default' && `button-${size}`, className].filter(Boolean).join(' ')
  return <Component className={classes} {...props} disabled={disabled || showProgress || undefined} aria-busy={showProgress || undefined}>
    {showProgress ? <><span className="button-spinner" aria-hidden="true" />{children}</> : children}
  </Component>
}

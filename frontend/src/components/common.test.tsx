// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Confirm, Empty, Progress } from './common'
import { minorUnits } from '../features/records/RecordEditor'

afterEach(cleanup)

describe('shared workspace components', () => {
  it('renders actionable empty states and bounds progress', () => {
    render(<><Empty title="Nothing planned" action={<button>Add an event</button>} /><Progress value={135} label="Project progress" /></>)
    expect(screen.getByText('Nothing planned')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Add an event' })).toBeTruthy()
    expect(screen.getByRole('progressbar', { name: 'Project progress' }).getAttribute('aria-valuenow')).toBe('100')
  })

  it('reports a failed confirmation and keeps the dialog open', async () => {
    const close = vi.fn()
    const action = vi.fn(async () => { throw new Error('Password is incorrect.') })
    render(<Confirm title="Delete record?" description="This removes the record." action={action} close={close} password />)
    fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'incorrect' } })
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Password is incorrect.'))
    expect(action).toHaveBeenCalledWith('incorrect')
    expect(close).not.toHaveBeenCalled()
  })

  it('parses money without floating point multiplication', () => {
    expect(minorUnits('10.29')).toBe(1029)
    expect(minorUnits('-0.07')).toBe(-7)
    expect(minorUnits(' 27,35 ')).toBe(2735)
    expect(minorUnits('-0,07')).toBe(-7)
    expect(() => minorUnits('12.105')).toThrow()
    expect(() => minorUnits('1,234.56')).toThrow()
  })
})

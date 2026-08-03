// Component-behaviour tests for the shared Button: rendering, interaction,
// and the loading/disabled states every form in the app depends on.
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Button } from './Button';

describe('Button', () => {
  it('renders its children and fires onClick', async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Save</Button>);
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('does not fire when disabled', async () => {
    const onClick = vi.fn();
    render(<Button disabled onClick={onClick}>Save</Button>);
    await userEvent.click(screen.getByRole('button'));
    expect(onClick).not.toHaveBeenCalled();
  });

  it('loading state disables the button and shows a spinner', () => {
    render(<Button loading>Uploading</Button>);
    const btn = screen.getByRole('button');
    expect(btn).toBeDisabled();
    expect(btn.querySelector('svg')).toBeInTheDocument();   // spinner is aria-hidden
  });

  it('passes through native button attributes', () => {
    render(<Button type="submit" aria-label="submit form">Go</Button>);
    expect(screen.getByRole('button', { name: 'submit form' })).toHaveAttribute('type', 'submit');
  });
});

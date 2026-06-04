import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RetractConfirmModal } from './retract-confirm-modal';

describe('RetractConfirmModal', () => {
  it('keeps submit disabled until "RETRACT" is typed exactly', async () => {
    const onConfirm = vi.fn();
    render(<RetractConfirmModal onConfirm={onConfirm} onCancel={vi.fn()} />);
    const input = screen.getByRole('textbox');
    const btn = screen.getByRole('button', { name: /confirm retraction/i });
    expect(btn).toBeDisabled();
    await userEvent.type(input, 'retract');
    expect(btn).toBeDisabled();
    await userEvent.clear(input);
    await userEvent.type(input, 'RETRACT');
    expect(btn).not.toBeDisabled();
  });

  it('calls onConfirm when submit clicked after typing RETRACT', async () => {
    const onConfirm = vi.fn();
    render(<RetractConfirmModal onConfirm={onConfirm} onCancel={vi.fn()} />);
    await userEvent.type(screen.getByRole('textbox'), 'RETRACT');
    await userEvent.click(screen.getByRole('button', { name: /confirm retraction/i }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});

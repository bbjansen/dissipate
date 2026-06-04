import { render, screen } from '@testing-library/react';
import LoginPage from './page';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

describe('LoginPage', () => {
  it('renders the welcome heading', () => {
    render(<LoginPage />);
    expect(screen.getByText(/welcome to dissipate/i)).toBeInTheDocument();
  });

  it('renders the Connect with X button', () => {
    render(<LoginPage />);
    expect(screen.getByRole('button', { name: /connect with x/i })).toBeInTheDocument();
  });

  it('shows the data-sharing disclosure', () => {
    render(<LoginPage />);
    expect(screen.getByText(/share your public X profile data/i)).toBeInTheDocument();
  });
});

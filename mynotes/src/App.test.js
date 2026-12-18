import '@testing-library/jest-dom';
import { render, screen, waitFor } from '@testing-library/react';
import App from './App';

beforeEach(() => {
  global.fetch = jest.fn(() =>
    Promise.resolve({
      json: () => Promise.resolve([]),
    })
  );
});

afterEach(() => {
  jest.restoreAllMocks();
  delete global.fetch;
});

test('renders the notes application header', async () => {
  render(<App />);

  await waitFor(() => {
    expect(screen.getByRole('heading', { name: /my notes/i })).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledWith('/api/notes/');
  });
});

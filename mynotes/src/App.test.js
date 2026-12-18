import { render, screen } from '@testing-library/react';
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
});

test('renders the notes application header', async () => {
  render(<App />);

  expect(await screen.findByRole('heading', { name: /my notes/i })).toBeInTheDocument();
  expect(global.fetch).toHaveBeenCalledWith('/api/notes/');
});

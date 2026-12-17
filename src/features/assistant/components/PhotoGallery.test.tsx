import { fireEvent, render, screen } from '@testing-library/react-native';
import { PhotoGallery } from './PhotoGallery';
import { photo } from '../data/plan.mock';

jest.mock('@expo/vector-icons', () => ({ Feather: () => null }));

const texts = { photo: (n: number, total: number) => `Photo ${n} of ${total}`, prev: 'Previous photo', next: 'Next photo', sample: 'Sample photo · Unsplash' };

it('shows the real sample photo with its note, and the drawn picture when it cannot load', async () => {
  await render(<PhotoGallery kind="hotel" texts={texts} photos={[{ icon: 'droplet', caption: 'Pool', uri: photo('1551882547-ff40c63fe5fa') }, { icon: 'moon', caption: 'Room' }]} />);
  const img = screen.getByTestId('photo-image-0');
  expect(img.props.source).toEqual({ uri: 'https://images.unsplash.com/photo-1551882547-ff40c63fe5fa?auto=format&fit=crop&w=900&q=70' });
  expect(screen.getByText('Sample photo · Unsplash')).toBeTruthy();
  expect(screen.queryByTestId('photo-image-1')).toBeNull(); // no uri: drawn
  await fireEvent(img, 'error');
  expect(screen.queryByTestId('photo-image-0')).toBeNull();
  expect(screen.getByText('Pool')).toBeTruthy();
});

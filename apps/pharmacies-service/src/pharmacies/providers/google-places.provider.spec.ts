import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { GooglePlacesProvider } from './google-places.provider';

describe('GooglePlacesProvider offline mode', () => {
  it('rejects sync without making a network call when disabled even if a key is set', async () => {
    const config = { get: jest.fn((key: string) => key === 'PHARMACIES_EXTERNAL_APIS_DISABLED' ? 'true' : 'synthetic-key') } as unknown as ConfigService;
    const get = jest.spyOn(axios, 'get').mockRejectedValue(new Error('unexpected network request'));
    await expect(new GooglePlacesProvider(config).fetchCityPharmacies('Fictionville')).rejects.toThrow('External pharmacy API calls are disabled');
    expect(get).not.toHaveBeenCalled();
    get.mockRestore();
  });
});

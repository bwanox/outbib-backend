import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { AiService } from './ai.service';
import { MemoryService } from './memory/memory.service';

jest.mock('axios');
const post = axios.post as jest.MockedFunction<typeof axios.post>;

describe('local model transport', () => {
  beforeEach(() => post.mockReset());

  it('sends anonymized messages only to the configured loopback endpoint', async () => {
    post.mockResolvedValue({ data: { choices: [{ message: { content: JSON.stringify({ answer: 'Local answer', stage: 'ENOUGH', keyPoints: [] }) } }] } } as any);
    const config = new ConfigService({ AI_PROVIDER: 'local', AI_LOCAL_BASE_URL: 'http://127.0.0.1:8089/v1', AI_MODEL_PRIMARY: 'local-model' });
    const service = new AiService(config, {} as MemoryService);
    const result = await service.getMedicalAdvice([{ role: 'user', content: 'Contact person@example.com' }]);
    expect(result.answer).toContain('Local answer');
    expect(post).toHaveBeenCalledWith('http://127.0.0.1:8089/v1/chat/completions', expect.objectContaining({ model: 'local-model', messages: expect.arrayContaining([{ role: 'user', content: 'Contact [EMAIL REDACTED]' }]) }), expect.objectContaining({ proxy: false, maxRedirects: 0 }));
  });

  it('rejects non-loopback local endpoints before transmitting', () => {
    const config = new ConfigService({ AI_PROVIDER: 'local', AI_LOCAL_BASE_URL: 'https://example.com/v1', AI_MODEL_PRIMARY: 'model' });
    expect(() => new AiService(config, {} as MemoryService)).toThrow(/loopback/i);
    expect(post).not.toHaveBeenCalled();
  });

  it('clearly reports offline when no model is configured', async () => {
    const config = new ConfigService({ AI_PROVIDER: 'local', AI_LOCAL_BASE_URL: 'http://127.0.0.1:8089/v1', AI_MODEL_PRIMARY: '' });
    const service = new AiService(config, {} as MemoryService);
    const result = await service.getMedicalAdvice([{ role: 'user', content: 'Synthetic test' }]);
    expect(result.answer).toMatch(/offline/i);
    expect(post).not.toHaveBeenCalled();
  });
});

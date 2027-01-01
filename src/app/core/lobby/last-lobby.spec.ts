import { TestBed } from '@angular/core/testing';
import { ApiClient, ApiError } from '../api/api-client';
import { LastLobby } from './last-lobby';
import { SeatSessions } from './seat-sessions';

describe('LastLobby', () => {
  const get = vi.fn();

  beforeEach(() => {
    localStorage.clear();
    get.mockReset();
    TestBed.configureTestingModule({ providers: [{ provide: ApiClient, useValue: { get } }] });
    TestBed.inject(SeatSessions).set('ABCD', { token: 'geheim', seatNo: 0 });
  });

  it('vindt een lopend spel terug, zonder het plaats-token mee te sturen', async () => {
    get.mockResolvedValue({ code: 'ABCD', status: 'playing' });
    const last = TestBed.inject(LastLobby);
    last.remember('ABCD');

    await last.refresh();

    expect(last.lobby()?.code).toBe('ABCD');
    expect(get).toHaveBeenCalledWith('lobbies/ABCD');
  });

  it('biedt een afgelopen of verdwenen spel niet meer aan', async () => {
    const last = TestBed.inject(LastLobby);
    last.remember('ABCD');
    get.mockResolvedValue({ code: 'ABCD', status: 'finished' });
    await last.refresh();
    expect(last.lobby()).toBeNull();

    get.mockRejectedValue(new ApiError(404, 'lobby_not_found', 'x'));
    await last.refresh();
    get.mockClear();
    await last.refresh();
    expect(get).not.toHaveBeenCalled();
  });
});

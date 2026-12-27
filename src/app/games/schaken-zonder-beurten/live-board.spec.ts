import {
  Standing,
  Track,
  positionAt,
  progressAt,
  restAt,
  standingAt,
  targetsOf,
} from './live-board';

const track = (overrides: Partial<Track> = {}): Track => ({
  id: 0,
  color: 'w',
  kind: 'r',
  square: 'a1',
  moved: false,
  frames: [],
  readyFrom: 0,
  readyAt: 0,
  goneAt: null,
  queenAt: null,
  ...overrides,
});
const at = (square: string, kind: Standing['kind'], overrides: Partial<Standing> = {}) => ({
  id: 0,
  color: 'w' as const,
  kind,
  moved: false,
  square,
  moving: false,
  ready: true,
  ...overrides,
});

describe('live-board', () => {
  it('rekent de plek onderweg uit, ook als een stuk terug moet', () => {
    const slide = track({
      frames: [
        [1000, 0, 0],
        [3500, 0, 2.5],
        [3650, 0, 2],
      ],
      readyFrom: 3500,
      readyAt: 6500,
    });
    expect(positionAt(slide, 500)).toEqual([0, 0]);
    expect(positionAt(slide, 2000)).toEqual([0, 1]);
    expect(positionAt(slide, 9000)).toEqual([0, 2]);
    expect(progressAt(slide, 9000)).toBeNull();
    expect(restAt(slide, 5000)).toBe(0.5);
    expect(restAt(slide, 7000)).toBe(1);
  });

  it('zegt waar elk stuk op een moment staat', () => {
    const tracks = [
      track({
        id: 1,
        frames: [
          [0, 0, 0],
          [4000, 0, 4],
        ],
        readyFrom: 4000,
        readyAt: 7000,
      }),
      track({
        id: 2,
        kind: 'n',
        square: 'b1',
        frames: [
          [0, 1, 0],
          [2000, 2, 2],
        ],
      }),
      track({ id: 3, color: 'b', square: 'h8', goneAt: 1000 }),
      track({ id: 4, kind: 'p', square: 'c7', queenAt: 1500 }),
    ];
    const early = standingAt(tracks, 900);
    expect(early.map((piece) => piece.square)).toEqual(['a2', null, 'h8', 'c7']);
    expect(early[0]).toMatchObject({ moving: true, ready: false });
    const later = standingAt(tracks, 5000);
    expect(later.map((piece) => piece.square)).toEqual(['a5', 'c3', 'c7']);
    expect(later[0]).toMatchObject({ moving: false, ready: false });
    expect(later[2].kind).toBe('q');
  });

  it('kent de zetten van elk stuk, door andere stukken heen', () => {
    const own = at('a2', 'p', { id: 1 });
    expect(targetsOf(at('a1', 'r'), [own])).toContain('a8');
    expect(targetsOf(at('d4', 'q'), [])).toHaveLength(27);
    expect([...targetsOf(at('a1', 'n'), [])].sort()).toEqual(['b3', 'c2']);
    expect(targetsOf(at('c1', 'b'), [])).toHaveLength(7);
    const enemy = at('b3', 'p', { id: 2, color: 'b' });
    expect(targetsOf(own, [own, enemy])).toEqual(['a3', 'a4', 'b3']);
    expect(targetsOf({ ...own, moved: true }, [own])).toEqual(['a3']);
    expect(targetsOf(at('a7', 'p', { color: 'b' }), [])).toEqual(['a6', 'a5']);
    expect(targetsOf(at('a1', 'r', { moving: true }), [])).toEqual([]);
  });

  it('laat rokeren alleen zien als het mag', () => {
    const king = at('e1', 'k');
    const rooks = [at('a1', 'r', { id: 1 }), at('h1', 'r', { id: 2 })];
    expect(targetsOf(king, [king, ...rooks])).toEqual(expect.arrayContaining(['c1', 'g1']));
    const knight = at('b1', 'n', { id: 3, color: 'b' });
    expect(targetsOf(king, [king, ...rooks, knight])).not.toContain('c1');
    expect(targetsOf(king, [king, { ...rooks[1], ready: false }])).not.toContain('g1');
    expect(targetsOf({ ...king, moved: true }, [king, ...rooks])).not.toContain('g1');
  });
});

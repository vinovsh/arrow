import {avatars, defaultProfile, nameLimit, nickname, playerName, readProfile} from '../src/atlas/profile';

it('stores only a player name and one of the eight built-in portraits', () => {
  expect(avatars).toHaveLength(8);
  for (const avatar of avatars) {
    const entry = {name: '  Star   Pilot ', avatar, photo: 'ignored'};
    expect(readProfile(entry)).toEqual({name: 'Star Pilot', avatar});
  }
  expect(readProfile()).toEqual(defaultProfile);
  expect(readProfile({name: '  ', avatar: 'Cat'})).toEqual({name: 'SkyDash', avatar: 'Cat'});
});

it('suggests another playable name even if the dice land on the existing one', () => {
  const seed = jest.spyOn(Math, 'random').mockReturnValue(0);
  try {
    const name = nickname('SkyDash');
    expect(name).not.toBe('SkyDash');
    expect(playerName(name)).toBe(name);
    expect(name.length).toBeLessThanOrEqual(nameLimit);
  } finally {
    seed.mockRestore();
  }
});

it('accepts local scripts and normalizes whitespace before displaying names in a row', () => {
  expect(playerName('  பவி   வினோ ')).toBe('பவி வினோ');
  expect(playerName('   \u200b  ')).toBe('');
  expect(playerName('Tap'.repeat(20))).toHaveLength(nameLimit);
});

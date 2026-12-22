export const avatars = ['Bird', 'Fox', 'Panda', 'Bunny', 'Lion', 'Dragon', 'Cat', 'Owl'] as const;
export type Avatar = typeof avatars[number];
export type Profile = {name: string; avatar: Avatar};
export const defaultProfile: Profile = {name: 'SkyDash', avatar: 'Bird'};
export const nameLimit = 18;
const starts = ['Sky', 'Star', 'Mango', 'Pixel', 'Nova', 'Cloud', 'Sunny', 'Luna', 'Mint', 'Comet'];
const ends = ['Dash', 'Wing', 'Spark', 'Pilot', 'Flash', 'Quest', 'Glide', 'Ace', 'Fox', 'Bolt'];

export function nickname(current: string): string {
  const i = Math.floor(Math.random() * starts.length);
  const j = Math.floor(Math.random() * ends.length);
  const name = starts[i] + ends[j];
  return name === current ? starts[i] + ends[(j + 1) % ends.length] : name;
}

export function playerName(raw: string) {
  return Array.from(raw.replace(/[\u200b\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/\s+/g, ' ').trim()).slice(0, nameLimit).join('').trim();
}

export function readProfile(saved?: Partial<Profile> | null): Profile {
  const name = typeof saved?.name === 'string' ? playerName(saved.name) : '';
  const avatar = saved?.avatar && avatars.includes(saved.avatar) ? saved.avatar : defaultProfile.avatar;
  return {name: name || defaultProfile.name, avatar};
}

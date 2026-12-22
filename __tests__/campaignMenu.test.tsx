import React from 'react';
import {TextInput} from 'react-native';
import {act, create} from 'react-test-renderer';
import type {ReactTestRenderer} from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {Session} from '../src/atlas/Session';
import {Home} from '../src/atlas/Home';
import {Levels} from '../src/atlas/Levels';
import {ProfileEditor} from '../src/atlas/Profile';

jest.mock('react-native-linear-gradient', () => 'LinearGradient');
jest.mock('../src/audio/AudioService', () => ({
  Audio: {preload: jest.fn().mockResolvedValue(undefined), startMusic: jest.fn()},
}));

let game: Session;
let ui: ReactTestRenderer;
function control(label: string) {
  return ui.root.findAllByProps({accessibilityLabel: label}).find(node => typeof node.props.onPress === 'function')!;
}
function tap(label: string) {
  act(() => control(label).props.onPress());
}
beforeEach(async () => {
  jest.useFakeTimers();
  await AsyncStorage.clear();
  game = new Session();
  await game.load();
});
afterEach(() => {
  act(() => ui?.unmount());
  jest.clearAllTimers();
  jest.useRealTimers();
});

it('lets a new player use their default immediately and never commits a cancelled edit', () => {
  game.toggle('motion');
  act(() => { ui = create(<Home game={game}/>); });
  expect(control('Continue')).toBeDefined();
  tap('Player profile, SkyDash, Bird');
  expect(game.panel).toBe('profile');
  act(() => ui.update(<ProfileEditor game={game}/>));
  tap('Fox avatar');
  tap('Suggest a name');
  expect(ui.root.findByType(TextInput).props.value).not.toBe('SkyDash');
  tap('Back');
  expect(game.panel).toBe('home');
  expect(game.profile).toEqual({name: 'SkyDash', avatar: 'Bird'});
});

it('accepts only a built-in avatar with a valid name and saves it across reloads', async () => {
  game.open('profile');
  act(() => { ui = create(<ProfileEditor game={game}/>); });
  expect(ui.root.findAllByProps({accessibilityLabel: 'Use photo'})).toHaveLength(0);
  tap('Panda avatar');
  const field = ui.root.findByType(TextInput);
  act(() => field.props.onChangeText('   '));
  expect(control('Save Profile').props.disabled).toBe(true);
  act(() => field.props.onChangeText('  Cloud   Five '));
  await act(async () => { control('Save Profile').props.onPress(); });
  const other = new Session();
  await other.load();
  expect(other.profile).toEqual({name: 'Cloud Five', avatar: 'Panda'});
  expect(game.panel).toBe('home');
});

it('blocks locked tile, search and group navigation while still allowing the current level', async () => {
  game.open('levels');
  act(() => { ui = create(<Levels game={game}/>); });
  tap('Level 2, locked');
  expect(game.panel).toBe('levels');
  act(() => ui.root.findByType(TextInput).props.onChangeText('4000'));
  tap('Go to level');
  expect(game.panel).toBe('levels');
  tap('Next group');
  tap('Level 26, locked');
  expect(game.panel).toBe('levels');
  await act(async () => { control('Play Level 1').props.onPress(); });
  expect(game.panel).toBe('play');
  expect(game.id).toBe(1);
});

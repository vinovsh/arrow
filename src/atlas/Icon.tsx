import React from 'react';
import Svg, {Circle, Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop} from 'react-native-svg';

// Reuse the artwork drawn for the approved preview, at device resolution.
const glyphs = {
  play: <Path d="M6 4Q6 2 8 3L20 11Q21.5 12 20 13L8 21Q6 22 6 20Z" fill="currentColor" strokeWidth="1.5"/>,
  lock: <G><Path d="M7 10V7a5 5 0 1 1 10 0v3"/><Rect x="4" y="10" width="16" height="11" rx="3" fill="currentColor"/><Path d="M12 14v3" stroke="#eff9ff" strokeWidth="2.6"/></G>,
  trophy: <G><Path d="M7 5H3Q2 12 9 12M17 5h4q1 7-6 7M12 15v5m-5 1h10" stroke="#ed9500"/><Path d="M6 3H18Q18 15 12 15Q6 15 6 3Z" fill="#ffcc12" stroke="#ffa100"/><Path d="M9 6l.4 2" stroke="white"/></G>,
  edit: <G><Path d="m3 21 1.3-5.4L17.5 2.5q1-1 3 1t1 3L8.4 19.7Z" fill="currentColor"/><Path d="m15.5 4.5 4 4" stroke="white"/></G>,
  dice: <G><Rect x="3" y="3" width="18" height="18" rx="5" fill="currentColor"/><Path d="M8 8h.1m7.8 0h.1m-4 4h.1m-4 4H8m8 0h-.1" strokeWidth="3" stroke="white"/></G>,
  chev: <G><Path d="m9 4 8 8-8 8"/></G>,
  back: <G><Path d="m15 4-8 8 8 8"/></G>,
  grid: <G><Rect x="2" y="2" width="7.8" height="7.8" rx="2"/><Rect x="14.2" y="2" width="7.8" height="7.8" rx="2"/><Rect x="2" y="14.2" width="7.8" height="7.8" rx="2"/><Rect x="14.2" y="14.2" width="7.8" height="7.8" rx="2"/></G>,
  go: <G><Path d="M3 12h17m-7-7 7 7-7 7"/></G>,
  restart: <G><Path d="M3 11a9 9 0 1 1 2 6M3 4v7h7"/></G>,
  tick: <G><Path d="m5 12 4 4L19 6"/></G>,
  close: <G><Path d="m6 6 12 12M18 6 6 18"/></G>,
  settings: <G><Path d="M10 2.8c.2-.9.6-1.2 1.4-1.2h1.2c.8 0 1.2.3 1.4 1.2l.3 1.1 2 .8 1-.6c.8-.5 1.3-.4 1.9.2l.7.7c.6.6.7 1.1.3 1.9l-.7 1.1.8 1.9 1.1.3c.8.2 1.1.6 1.1 1.4v1.1c0 .8-.3 1.3-1.1 1.5l-1.1.2-.8 2 .6 1.1c.5.7.4 1.2-.2 1.8l-.8.8c-.6.6-1 .6-1.8.2l-1.1-.6-1.9.8-.3 1c-.2.9-.6 1.2-1.4 1.2h-1.2c-.8 0-1.2-.3-1.4-1.2l-.3-1.1-1.9-.8-1.1.6c-.8.5-1.2.4-1.8-.2l-.8-.8c-.6-.6-.7-1.1-.2-1.8l.6-1.1-.8-2-1.1-.2c-.8-.2-1.1-.7-1.1-1.5v-1.1c0-.8.3-1.2 1.1-1.4l1.1-.3.8-1.9-.7-1.1c-.4-.8-.3-1.3.3-1.9l.7-.7c.6-.6 1.1-.7 1.9-.2l1 .6 2-.8Z"/><Circle cx="12" cy="12.1" r="3.65"/></G>,
  fit: <G><Path d="M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5"/><Path d="M8 12h8"/></G>,
  magnify: <G><Circle cx="10" cy="10" r="7"/><Path d="M15 15l6 6M7 10h6m-3-3v6"/></G>,
  search: <G><Circle cx="10" cy="10" r="7"/><Path d="m15 15 6 6"/></G>,
  down: <G><Path d="m6 9 6 6 6-6"/></G>,
  done: <G><Circle cx="12" cy="12" r="10"/><Path d="m7 12 3.5 3.5L17 9"/></G>,
};

export type IconName = keyof typeof glyphs | 'logo' | 'heart' | 'bulb' | 'ruler' | 'arrow';

function Vector({name, size = 24, color = '#167df3'}: {
  name: IconName;
  size?: number;
  color?: string;
}): React.JSX.Element {
  switch (name) {
    case 'logo':
      return (
        <Svg width={size} height={size} viewBox="0 0 42 42">
          <Defs><LinearGradient id="brand" x1="30%" y1="0" x2="70%" y2="100%"><Stop offset="0" stopColor="#3fb5ff"/><Stop offset="1" stopColor="#116bf8"/></LinearGradient></Defs>
          <Rect width="42" height="42" rx="13" fill="url(#brand)"/><Path d="M10 31V12h10M31 11v19H20" stroke="white" strokeWidth="3.2" fill="none" strokeLinecap="round" strokeLinejoin="round"/><Path d="M19 6.5 27 12 19 17.5Z M23 24.5 15 30l8 5.5Z" fill="white" stroke="white" strokeWidth="1.5" strokeLinejoin="round"/>
        </Svg>
      );
    case 'heart':
      return (
        <Svg width={size} height={size} viewBox="0 0 32 30" fill={color === 'lost' ? '#dee7f1' : 'url(#red)'}>
          <Defs><LinearGradient id="red" x2="0" y2="100%"><Stop offset="0" stopColor="#ffabab"/><Stop offset=".52" stopColor="#ff5246"/><Stop offset="1" stopColor="#e51228"/></LinearGradient></Defs>
          <Path stroke="#fff" strokeWidth="1.4" d="M16 27.9c-.83 0-1.72-.54-2.69-1.36C6.07 20.15 1.22 16.23 1.22 10.15A8.05 8.05 0 0 1 9.31 2C12.08 2 14.38 3.24 16 5.45 17.62 3.24 19.92 2 22.69 2a8.05 8.05 0 0 1 8.09 8.15c0 6.08-4.85 10-12.09 16.39-.97.82-1.86 1.36-2.69 1.36Z"/>
          {color !== 'lost' && <Path d="M5.5 10Q6 6 10 6" fill="none" stroke="white" strokeLinecap="round" strokeWidth="1.5"/>}
        </Svg>
      );
    case 'arrow':
      return (
        <Svg width={size} height={size} viewBox="0 0 20 20" fill={color}>
          <Path d="M4.4 5.6 16.8 2.3c1.2-.4 2.1.5 1.7 1.8L15 16.3c-.3 1-1.4 1.3-2.1.5L10 13.6l-4.6 4.5a1.8 1.8 0 0 1-2.6 0l-.9-.9a1.9 1.9 0 0 1 0-2.6l4.6-4.5-2.9-2.6c-.8-.7-.3-1.6.8-1.9Z"/>
        </Svg>
      );
    case 'bulb':
      return (
        <Svg width={size} height={size} viewBox="0 0 64 64">
          <Defs><LinearGradient id="metal"><Stop offset="0" stopColor="#6688ac"/><Stop offset={0.37} stopColor="#e3f2ff"/><Stop offset="1" stopColor="#647fb3"/></LinearGradient><RadialGradient id="gold" cx="32%" cy="22%" r="82%"><Stop offset="0" stopColor="#fffbab"/><Stop offset={0.48} stopColor="#ffdb3c"/><Stop offset={0.85} stopColor="#ffb509"/><Stop offset="1" stopColor="#fa9300"/></RadialGradient></Defs>
          <G transform="rotate(27 32 32)">
   <Path fill="none" stroke="white" strokeWidth="6.5" strokeLinejoin="round" d="M22.2 41.7C22.2 36 14 34.3 14 22a18 18 0 0 1 36 0c0 12.3-8.2 14-8.2 19.7l-1.5 10.6L35 58h-6l-5.3-5.7Z"/>
   <Rect x="27" y="50" width="10" height="9" rx="4" fill="#4863a3"/>
   <Path d="M22.2 42v-1C22.2 36 14 34.3 14 22a18 18 0 0 1 36 0c0 12.3-8.2 14-8.2 19v1Z" fill="url(#gold)" stroke="#d68c10" strokeWidth="1.3"/>
   <Path d="M17.8 24c-.6-15.6 16.8-20.8 25.5-11.6" stroke="#fffaca" fill="none" strokeWidth="2.1" strokeLinecap="round"/>
   <Path d="M29 41c-.3-8.1-6.4-15-2.6-16.1 2.9-.9 2.8 5.9 5.6 5.9s2.7-6.8 5.6-5.9C41.4 26 35.3 32.9 35 41" fill="none" stroke="#fff6a0" strokeWidth="2"/>
   <Path d="M22.1 41h19.8l-1.6 11.5-4 3.6h-8.6l-4-3.6Z" fill="url(#metal)" stroke="#5474ba" strokeWidth="1.5"/>
   <Path d="M23 45.7l18-2.8m-17.5 7 17-2.6m-15.6 7 14.2-2.5" fill="none" stroke="#5879b4" strokeLinecap="round" strokeWidth="2.4"/>
   <Path d="M23 44l18-2.8m-17.5 7 17-2.6m-15.6 7L39.1 50" fill="none" stroke="#f2faff" strokeLinecap="round" strokeWidth="1.3"/>
   </G>
        </Svg>
      );
    case 'ruler':
      return (
        <Svg width={size} height={size} viewBox="0 0 64 64">
          <Defs><LinearGradient id="violet"><Stop offset="0" stopColor="#a69bfc"/><Stop offset={0.44} stopColor="#8277f6"/><Stop offset="1" stopColor="#6559dc"/></LinearGradient></Defs>
          <G transform="rotate(32 32 32)">
   <Rect x="18.5" y="3" width="27" height="59" rx="5" fill="#fff"/>
   <Rect x="20.6" y="4.6" width="23" height="55.4" rx="3.4" fill="#5141c3"/>
   <Rect x="20.6" y="4.6" width="19.7" height="53.2" rx="3.2" fill="url(#violet)" stroke="#554fc6" strokeWidth="1.1"/>
   <Path d="M23.1 55V8q0-1.2 1.4-1.2h13.3" fill="none" stroke="#d0caff" strokeWidth="1.2"/>
   <Path d="M24 11h6m-6 4h3m-3 4h3m-3 4h6m-6 4h3m-3 4h3m-3 4h6m-6 4h3m-3 4h3m-3 4h6m-6 4h3" stroke="#4f43ad" strokeWidth="1.6" strokeLinecap="round"/>
   <Circle cx="34.7" cy="51.6" r="2.1" fill="#f4faff" stroke="#5646c3" strokeWidth="1.1"/>
  </G>
        </Svg>
      );
    default:
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"
          color={color} stroke={color} strokeLinecap="round" strokeLinejoin="round" strokeWidth={name === 'settings' ? 1.8 : 2.1}>
          {glyphs[name]}
        </Svg>
      );
  }
}

export const Icon = React.memo(Vector);

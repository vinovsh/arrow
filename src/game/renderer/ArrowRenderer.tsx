import React, {useMemo} from 'react';
import {Circle, G, Line, Path} from 'react-native-svg';
import type {ArrowPath, ArrowState} from '../models/types';
import {DIR_VECTORS} from '../models/types';
import {theme} from '../../theme/theme';
import {buildArrowGeometry} from './arrowGeometry';

export interface ArrowVisualState {
  state: ArrowState;
  shaking: boolean;
  highlighted: boolean;
  pulsing: boolean;
  escapeStartedAt?: number;
}

interface Props {
  arrow: ArrowPath;
  size: number;
  cellSize: number;
  highlighted: boolean;
  pulsing: boolean;
  guided: boolean;
  gold: boolean;
  link: boolean;
  night: boolean;
}

/** Static paths need no Reanimated worklet or opacity subscription per arrow. */
export const ArrowRenderer = React.memo(function ArrowRenderer({
  arrow, size, cellSize, highlighted, pulsing, guided, gold, link, night,
}: Props) {
  const g = useMemo(() => buildArrowGeometry(arrow, cellSize), [arrow, cellSize]);
  const {headCentre: head, strokeWidth: w} = g;
  const step = DIR_VECTORS[arrow.direction];
  const tail = arrow.cells[0];
  const goldInk = night ? '#FFCD45' : '#C06A00';
  const linkInk = night ? '#50F0BE' : '#008E72';
  const regular = night ? (step.x ? '#58E2FF' : '#C5A8FF') : theme.board.ink;
  const ink = highlighted ? (night ? '#FFA1A4' : theme.board.blocker)
    : guided ? theme.board.chrome
    : pulsing ? linkInk
    : gold ? goldInk
    : regular;
  const start = (n: number, d: number) => n + d * cellSize * 0.47;
  return (
    <G>
      {pulsing && (
        <Line
          x1={start(head.x, step.x)} y1={start(head.y, step.y)}
          x2={head.x + step.x * size} y2={head.y + step.y * size}
          stroke={linkInk} strokeWidth={w * 0.56}
          strokeDasharray={[w * 0.18, w * 1.55]} strokeLinecap="round"
        />
      )}
      <Path d={g.body} stroke={ink} strokeWidth={w} strokeLinecap="round"
        strokeLinejoin="round" fill="none" />
      <Path d={g.head} fill={ink} />
      {(link || gold) && (
        <Circle
          cx={(tail.x + 0.5) * cellSize} cy={(tail.y + 0.5) * cellSize}
          r={w * (gold ? 1.32 : 1.04)}
          stroke={gold ? goldInk : linkInk} strokeWidth={w * 0.55}
          fill={gold ? '#FFDF72' : linkInk}
        />
      )}
    </G>
  );
});
